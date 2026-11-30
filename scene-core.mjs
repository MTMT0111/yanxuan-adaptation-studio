import { analyzeManuscript } from './manuscript.mjs';
import { suggestDirections } from './style-directions.mjs';

const bounded = (value, limit) => typeof value === 'string' && !!value.trim() && value.length <= limit;
const splitsPair = (text, at) => at > 0 && at < text.length && /[\uD800-\uDBFF]/u.test(text[at - 1]) && /[\uDC00-\uDFFF]/u.test(text[at]);
const hasKeys = (object, keys) => object && typeof object === 'object' && !Array.isArray(object)
  && Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));

export function prepareSceneParts({text, chapter, range, reference}) {
  if (typeof text !== 'string' || text.trim().length < 100 || text.length > 300_000) throw new Error('原稿需在 100 至 300,000 字符之间。');
  if (!Number.isSafeInteger(chapter) || chapter < 1) throw new Error('请明确指定从 1 开始的章序号。');
  const entry = analyzeManuscript(text).chapters[chapter - 1];
  if (!entry) throw new Error('章序号超出本稿目录。');
  const chapterLength = entry.end - entry.start;
  const [from, to] = range ?? [0, chapterLength];
  if (![from, to].every(Number.isSafeInteger) || from < 0 || to > chapterLength || to <= from) throw new Error('选段超出当前章节。');
  const start = entry.start + from;
  const end = entry.start + to;
  const part = text.slice(start, end);
  if (part.trim().length < 12 || part.length > 6000 || splitsPair(text,start) || splitsPair(text,end)) {
    throw new Error('请选择一场完整文字（12 至 6,000 个 UTF-16 字符）；长章请用 --range 起点:终点。');
  }
  const evidence = [];
  for (const match of part.matchAll(/[^\r\n]+/gu)) {
    const content = match[0].trim();
    if (!content) continue;
    const offset = start + match.index + match[0].indexOf(content);
    evidence.push({id:'E' + (evidence.length + 1), start:offset, end:offset + content.length, text:content});
  }
  const {label, tradeoff} = suggestDirections(part)[0];
  return {part, source:{chapter:entry.title, start, end}, evidence, style:{label, tradeoff}, reference};
}

export function makeSceneCard({evidence, style, reference}, source, selectionKey) {
  const card = {version:1, status:'待编剧试写', source, selectionKey, evidence, style};
  if (reference) card.reference = {id:reference.id, title:reference.title, evidence:reference.evidence, link:reference.screenSource.url};
  return card;
}

async function hashBrowser(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
}

export async function prepareBrowserScene(input) {
  const parts = prepareSceneParts(input);
  const [manuscriptSha256, selectionSha256] = await Promise.all([hashBrowser(input.text), hashBrowser(parts.part)]);
  const source = {...parts.source, manuscriptSha256, selectionSha256};
  return makeSceneCard(parts, source, await hashBrowser(JSON.stringify(source)));
}

function checkTest(plan) {
  return hasKeys(plan, ['setup','risk','test']) && Object.values(plan).every(field => bounded(field, 650));
}

export function validateScene(card, draft, origin = '外部草稿导入') {
  if (!hasKeys(draft, ['selectionKey','heading','cast','beats','live','aigc']) || draft.selectionKey !== card.selectionKey) {
    throw new Error('草稿格式或原稿选段指纹不符。');
  }
  if (!bounded(draft.heading, 150) || !Array.isArray(draft.cast) || !draft.cast.length || draft.cast.length > 12
    || draft.cast.some(name => !bounded(name, 60)) || !Array.isArray(draft.beats) || draft.beats.length < 2
    || draft.beats.length > 12 || !checkTest(draft.live) || !checkTest(draft.aigc)) throw new Error('场景、角色、节拍或试做验收字段不完整。');
  const anchors = new Map(card.evidence.map(e => [e.id,e]));
  for (const beat of draft.beats) {
    if (!hasKeys(beat,['type','by','text','origin','evidenceId']) || !['action','dialogue'].includes(beat.type)
      || !['quote','adaptation'].includes(beat.origin) || !bounded(beat.text, 700) || !bounded(beat.by, 60)
      || !anchors.has(beat.evidenceId) || (beat.type === 'dialogue' && !draft.cast.includes(beat.by))) throw new Error('节拍缺少有效原文位置、角色或改编标记。');
    if (beat.origin === 'quote' && !anchors.get(beat.evidenceId).text.includes(beat.text)) throw new Error('标为原文的文字无法逐字回指所给段落。');
  }
  return {...card, status:'待编辑复核', authoring:origin, draft};
}

export function sceneMarkdown(card) {
  const {source, draft} = card;
  const lines = ['# ' + (draft?.heading || '单场试改证据包'), '', source.chapter + ' · ' + card.status,
    '选段 [' + source.start + ', ' + source.end + ') · ' + card.selectionKey, '', '## 原文依据', ''];
  for (const e of card.evidence) lines.push(e.id + ' [' + e.start + ', ' + e.end + ')  ' + e.text, '');
  lines.push('艺术方向参考：' + card.style.label + '。' + card.style.tradeoff, '');
  if (card.reference) lines.push('案例参考：' + card.reference.title + '。' + card.reference.evidence + ' ' + card.reference.link, '');
  if (!draft) return lines.join('\n');
  lines.push('## 试改场', '', '编写来源：' + card.authoring, '出场：' + draft.cast.join('、'), '');
  for (const beat of draft.beats) {
    lines.push('[' + beat.evidenceId + ' · ' + (beat.origin === 'quote' ? '逐字原文' : '改编试写') + '] ' + beat.by
      + (beat.type === 'dialogue' ? '（对白）' : '（动作）') + beat.text, '');
  }
  for (const [label, plan] of [['真人排演',draft.live],['AIGC 预演',draft.aigc]]) {
    lines.push('## ' + label, '', '准备：' + plan.setup, '制作难点：' + plan.risk, '验收：' + plan.test, '');
  }
  return lines.join('\n');
}
