const maxLength = 300_000;
const maxXmlBytes = 16 * 1024 * 1024;
const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const strictNamespace = 'http://purl.oclc.org/ooxml/wordprocessingml/main';

function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gb18030', { fatal: true }).decode(bytes);
  }
}

async function readWordParts(bytes) {
  const { Unzip, UnzipInflate } = await import('./vendor/fflate-0.8.3.js');
  const parts = new Map();
  let expanded = 0;
  const archive = new Unzip(entry => {
    if (!['word/document.xml', 'word/styles.xml'].includes(entry.name)) return;
    if (entry.originalSize > maxXmlBytes) throw new Error('Word 正文数据过大，请另存为 TXT 后导入。');
    const pieces = [];
    entry.ondata = (error, chunk, final) => {
      if (error) throw error;
      expanded += chunk.byteLength;
      if (expanded > maxXmlBytes) throw new Error('Word 正文数据过大，请另存为 TXT 后导入。');
      pieces.push(chunk);
      if (final) parts.set(entry.name, new Blob(pieces));
    };
    entry.start();
  });
  archive.register(UnzipInflate);
  for (let i = 0; i < bytes.length; i += 8192) {
    archive.push(bytes.subarray(i, i + 8192), i + 8192 >= bytes.length);
  }
  if (!parts.has('word/document.xml')) throw new Error('未找到 Word 正文，请检查文件是否为未加密的 DOCX。');
  return parts;
}

async function parseXml(part) {
  const xml = decodeText(new Uint8Array(await part.arrayBuffer()));
  if (/<!DOCTYPE/i.test(xml)) throw new Error('Word 文档 XML 格式不受支持。');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Word 文档结构损坏，请重新另存后导入。');
  return doc;
}

async function wordText(bytes) {
  const parts = await readWordParts(bytes);
  const doc = await parseXml(parts.get('word/document.xml'));
  const ns = doc.documentElement.namespaceURI;
  if (![wordNamespace, strictNamespace].includes(ns)) throw new Error('未识别 Word 正文格式。');
  const child = (el, name) => el?.getElementsByTagNameNS(ns, name)[0];
  const val = node => node?.getAttributeNS(ns, 'val');
  const styles = new Map();
  if (parts.has('word/styles.xml')) {
    const styleDoc = await parseXml(parts.get('word/styles.xml'));
    for (const style of styleDoc.getElementsByTagNameNS(ns, 'style')) {
      const level = val(child(style, 'outlineLvl'));
      const name = val(child(style, 'name')) || '';
      const heading = name.match(/^(?:heading|标题)\s*([1-9])$/i);
      styles.set(style.getAttributeNS(ns, 'styleId'), {
        level: level != null ? Number(level) + 1 : Number(heading?.[1]) || null,
        parent: val(child(style, 'basedOn')),
      });
    }
  }

  function outline(p) {
    const props = child(p, 'pPr');
    const level = val(child(props, 'outlineLvl'));
    if (level != null) return Number(level) + 1;
    let id = val(child(props, 'pStyle'));
    const seen = new Set();
    while (id && styles.has(id) && !seen.has(id)) {
      seen.add(id);
      const style = styles.get(id);
      if (style.level != null) return style.level;
      id = style.parent;
    }
    return 0;
  }

  const body = child(doc, 'body');
  if (!body) throw new Error('未找到 Word 正文。');
  const paragraphs = [];
  const tokens = new Set(['t', 'tab', 'br', 'cr']);
  for (const p of body.getElementsByTagNameNS(ns, 'p')) {
    if (p.closest('del, moveFrom, txbxContent')) continue;
    const runs = [];
    const walker = doc.createTreeWalker(p, NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        if (node.namespaceURI !== ns) return NodeFilter.FILTER_SKIP;
        if (['p', 'del', 'moveFrom', 'txbxContent'].includes(node.localName)) return NodeFilter.FILTER_REJECT;
        return tokens.has(node.localName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      runs.push(node.localName === 't' ? node.textContent : node.localName === 'tab' ? '\t' : '\n');
    }
    const line = runs.join('').trimEnd();
    const level = outline(p);
    const prefix = level >= 1 && level <= 9 && line.trim() ? '#'.repeat(Math.min(6, level)) + ' ' : '';
    paragraphs.push(prefix + line);
  }
  return paragraphs.join('\n');
}

export async function readManuscriptFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['docx', 'txt', 'md', 'markdown', 'fountain'].includes(ext)) {
    throw new Error('支持 DOCX、TXT、Markdown 和 Fountain。旧版 Word 请另存为 DOCX。');
  }
  if (file.size > (ext === 'docx' ? 32 * 1024 * 1024 : 1_800_000)) throw new Error('文件过大，请按卷拆分或另存为纯文本。');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text;
  try {
    text = ext === 'docx' ? await wordText(bytes) : decodeText(bytes);
  } catch (error) {
    if (/[\u3400-\u9fff]/u.test(error.message)) throw error;
    throw new Error(ext === 'docx' ? '无法读取 Word 内容，请检查文件或另存为 TXT。' : '无法识别文本编码，请以 UTF-8 保存。');
  }
  if (text.includes('\0')) throw new Error('文件含非文本数据，请检查格式或以 UTF-8 保存。');
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.trim()) throw new Error('文件中没有可供审阅的正文。');
  if (text.length > maxLength) throw new Error('每次支持 30 万字符，请按卷拆分后导入。');
  return text;
}
