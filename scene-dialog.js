import { registerCopy, t } from './language.js';
import { siteFetch } from './site-runtime.js';

registerCopy({
  '请选择 12 至 6,000 字符的连续范围。': 'Select a continuous range of 12 to 6,000 characters.',
  '发送内容为当前选段和艺术方向。': 'Sends the selected excerpt and art direction.',
  '未读取到可用模型配置。': 'No model configuration was found.',
  '模型正在试写当前选段…': 'The model is drafting from the excerpt…',
  '正在核对证据…': 'Checking the evidence…',
  '本次处理失败。': 'The request could not be completed.',
  '待复核的试写稿': 'Draft to review',
  '可交给编剧的证据包': 'Evidence pack for the writer',
  '格式与逐字引文已核对。请编辑复核人物、动机和调度。': 'Format and verbatim quotations checked. Review characters, motivations, and staging.',
  '可在 Codex 中用 $develop-adaptation-scene 试写，再导入草稿。': 'Draft in Codex with $develop-adaptation-scene, then import the draft here.',
  '请导入小于 150 KB 的试写 JSON。': 'Import a draft JSON file under 150 KB.',
  '样例暂时无法读取，请收起后重试。': 'The sample could not be loaded. Reopen this section to retry.',
  '自定义字符区间': 'Custom character range',
});

const get = id => document.getElementById('scene-' + id);

export function createSceneDialog() {
  const dialog = get('dialog');
  let context, output, job, services = [];
  let selections = [];
  let evidenceOptions = [];
  let version = 0;
  const labels = {'原稿中已选文字':'Current manuscript selection','本章全文':'Whole chapter','本章开头':'Chapter opening'};
  function showOptions() {
    const previous = get('choice').value;
    get('choice').replaceChildren(...evidenceOptions.map((item,index) => {
      const quote = Array.from(context.text.slice(item.start,item.end).trim()).slice(0,26).join('');
      return new Option(t(item.label, labels[item.label] ?? item.label) + ' · ' + quote, String(index));
    }), new Option('自定义字符区间','custom'));
    if (previous) get('choice').value = previous;
  }
  function showProviders() {
    const previous = get('provider').value;
    get('provider').replaceChildren(...services.map(s => new Option(s.label + (s.configured ? '' : t(' · 未配置',' · Not configured')),s.id)));
    get('provider').value = services.some(s => s.id === previous) ? previous : (services.find(s=>s.configured) || services[0])?.id || '';
  }
  function range() { return [get('start').valueAsNumber,get('end').valueAsNumber]; }
  function update() {
    const [start,end] = range();
    const valid = context && Number.isInteger(start) && Number.isInteger(end)
      && start >= 0 && end <= context.chapter.end - context.chapter.start && end - start >= 12 && end - start <= 6000;
    get('excerpt').textContent = valid ? context.text.slice(context.chapter.start + start, context.chapter.start + end) : '请选择 12 至 6,000 字符的连续范围。';
    for (const id of ['prepare','draft-import']) get(id).disabled = !valid || !!job;
    const service = services.find(item => item.id === get('provider').value);
    get('generate').disabled = !valid || !service?.configured || !!job;
    get('provider-note').textContent = service?.configured ? '发送内容为当前选段和艺术方向。'
      : service?.hint ? t(service.hint, 'Configure ' + service.label + ' on the server.') : '未读取到可用模型配置。';
  }
  function invalidate() {
    version++;
    job?.abort(); job = null; output = null; get('result').hidden = true; get('body').textContent = ''; get('status').textContent = '';
  }
  async function execute(action, draft) {
    if (job || !context) return;
    const guard = version;
    const controller = new AbortController();
    job = controller; update();
    get('status').textContent = action === 'generate' ? '模型正在试写当前选段…' : '正在核对证据…';
    try {
      const r = await siteFetch('/api/scene/develop', {method:'POST', signal:controller.signal, headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action, text:context.text, chapter:context.number, range:range(), provider:get('provider').value, draft})});
      const data = await r.json();
      if (guard !== version) return;
      if (!r.ok) throw new Error(data.error?.message || '本次处理失败。');
      output = data;
      get('attach').hidden = !data.report.draft;
      get('result-title').textContent = data.report.draft ? '待复核的试写稿' : '可交给编剧的证据包';
      get('body').textContent = data.report.draft ? data.markdown.split('\n## 试改场\n').at(-1).trim()
        : data.report.evidence.map(e => e.id + ' · ' + e.text).join('\n\n');
      get('result').hidden = false;
      get('status').textContent = data.report.draft ? '格式与逐字引文已核对。请编辑复核人物、动机和调度。' : '可在 Codex 中用 $develop-adaptation-scene 试写，再导入草稿。';
    } catch (err) { if (guard === version) get('status').textContent = err.message; }
    finally { if (guard === version) {job = null; update();} }
  }
  for (const id of ['start','end']) get(id).oninput = () => { invalidate(); update(); };
  get('choice').onchange = () => {
    const custom = get('choice').value === 'custom';
    get('custom').hidden = !custom;
    if (custom) { get('start').focus(); return; }
    const [start,end] = selections[Number(get('choice').value)];
    get('start').value = start; get('end').value = end;
    invalidate(); update();
  };
  get('provider').onchange = update;
  get('prepare').onclick = () => execute('prepare');
  get('generate').onclick = () => execute('generate');
  get('draft-import').onclick = () => get('file').click();
  get('file').onchange = async () => {
    const file = get('file').files[0], guard = version;
    get('file').value = '';
    if (!file) return;
    try {
      if (file.size > 150_000) throw new Error('草稿超过导入上限。');
      const data = JSON.parse(await file.text());
      if (guard === version) await execute('import', data.draft ?? data);
    } catch { if (guard === version) get('status').textContent = '请导入小于 150 KB 的试写 JSON。'; }
  };
  function download(json) {
    if (!output) return;
    const blob = new Blob([json ? JSON.stringify(output.report,null,2) : output.markdown], {type:json?'application/json':'text/markdown;charset=utf-8'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = '单场试改-' + output.report.selectionKey.slice(0,10) + (json?'.json':'.md');
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  get('json').onclick = () => download(true);
  get('md').onclick = () => download(false);
  get('attach').onclick = () => {
    const report = output?.report;
    if (!report?.draft || !context) return;
    document.dispatchEvent(new CustomEvent('scene:attach', { detail: { report, index:context.number - 1, text:context.text } }));
    dialog.close();
  };
  get('print').onclick = () => {
    if (!output) return;
    const sheet = get('print-sheet');
    sheet.replaceChildren();
    for (const line of output.markdown.split('\n').filter(Boolean)) {
      const tag = line.startsWith('# ') ? 'h1' : line.startsWith('## ') ? 'h2' : 'p';
      const node = document.createElement(tag);
      node.textContent = line.replace(/^#{1,2} /u,'');
      sheet.append(node);
    }
    document.body.dataset.scenePrint = 'true';
    window.print();
  };
  function clearPrint() { delete document.body.dataset.scenePrint; get('print-sheet').replaceChildren(); }
  window.addEventListener('afterprint', clearPrint);
  document.addEventListener('desk:language', () => {
    if (!dialog.open || !context) return;
    showOptions();
    showProviders();
    update();
  });
  get('demo').ontoggle = async () => {
    if (!get('demo').open || get('demo-text').dataset.ready) return;
    try {
      const r = await siteFetch('/api/scene/example');
      if (!r.ok) throw new Error();
      const {report, markdown} = await r.json();
      get('demo-text').textContent = report.draft.heading + '\n\n' + markdown.split('\n## 试改场\n').at(-1).trim();
      get('demo-text').dataset.ready = 'true';
    } catch { get('demo-text').textContent = '样例暂时无法读取，请收起后重试。'; }
  };
  dialog.addEventListener('close', () => { invalidate(); clearPrint(); context = null; get('excerpt').textContent = ''; });
  return async value => {
    context = value; invalidate();
    const length = value.chapter.end - value.chapter.start;
    const { start, end } = value.chapter;
    const current = value.selection;
    evidenceOptions = [
      current && current[0] >= start && current[1] <= end && {start:current[0], end:current[1], label:'原稿中已选文字'},
      ...(value.chapter.plot || []),
    ].filter(item => item && item.start >= start && item.end <= end && item.end - item.start >= 12 && item.end - item.start <= 6000);
    evidenceOptions.push({start,end:Math.min(start + 2500,end),label:length <= 2500 ? '本章全文' : '本章开头'});
    selections = evidenceOptions.map(item => [item.start - start,item.end - start]);
    get('choice').replaceChildren();
    showOptions();
    const first = selections[0];
    get('chapter').textContent = value.chapter.title;
    get('start').max = length - 1; get('end').max = length;
    get('start').value = first[0]; get('end').value = first[1]; get('custom').hidden = true;
    get('demo').open = false; update(); dialog.showModal();
    try {
      const r = await siteFetch('/api/prompt/providers');
      if (!r.ok) throw new Error();
      services = (await r.json()).providers;
      showProviders();
    } catch { services = []; get('provider').replaceChildren(); }
    update();
  };
}
