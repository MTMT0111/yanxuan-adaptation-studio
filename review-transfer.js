import { MAX_REVIEW_FILE_BYTES, makeReviewFile, readReviewFile } from './review-file.mjs';

export function createReviewTransfer(context, applyNotes) {
  const files = document.getElementById('review-files');
  const get = key => document.getElementById('resume-' + key);
  const save = get('save');
  const load = get('load');
  const input = get('file');
  const dialog = get('preview');
  const status = get('status');
  let sequence = 0;
  let preview;

  const emptyStatus = '当前稿件还没有可保存的审阅记录。';
  function update(count) {
    save.disabled = !count;
    if (count && status.textContent === emptyStatus) status.textContent = '';
  }
  files.addEventListener('toggle', () => {
    if (files.open && !status.textContent && save.disabled) status.textContent = emptyStatus;
  });
  function reset() {
    sequence++;
    preview = null;
    if (dialog.open) dialog.close();
    files.open = false;
    files.hidden = true;
    status.textContent = '';
    input.value = '';
  }
  save.onclick = async () => {
    const {report, text, title, notes} = context();
    if (!report || !notes.size) return;
    try {
      const archive = await makeReviewFile(text, report.chapters, new Map(notes));
      if (context().report !== report) return;
      const blob = new Blob([JSON.stringify(archive)], {type:'application/json'});
      if (blob.size > MAX_REVIEW_FILE_BYTES) throw new Error('审阅记录超过 8 MiB，请精简批注后保存。');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = (title || '稿件').replace(/[\\/:*?"<>|]/gu,'_').slice(0, 100) + '-续审.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = '续审文件已导出。下次可在同一版本的原稿中恢复。';
    } catch (error) { status.textContent = error.message || '续审文件未能导出。'; }
  };
  load.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const version = ++sequence;
    const {report, text} = context();
    if (!report) return;
    preview = null;
    status.textContent = '正在核对稿件版本…';
    try {
      if (file.size > MAX_REVIEW_FILE_BYTES) throw new Error('文件超过本地续审文件大小上限。');
      const records = await readReviewFile(await file.text(), text, report.chapters);
      if (sequence !== version || context().report !== report) return;
      const {title, notes} = context();
      const overlap = Array.from(records.keys()).filter(id => notes.has(id)).length;
      get('summary').textContent = '已核对《' + (title || '未命名稿件') + '》的原文与章节。将恢复 ' + records.size + ' 项，其中 ' + overlap + ' 项会替换已有记录；其他记录保留。';
      const titles = new Map(report.chapters.map(c => [c.id, c.title]));
      const list = document.createDocumentFragment();
      for (const [id, note] of records) {
        const row = document.createElement('li');
        const verdict = {keep:'保留',rewrite:'建议试改',recheck:'待复核'}[note.verdict];
        row.textContent = [id === null ? '全稿' : titles.get(id), note.assessment && '改编初评', verdict, note.text && '批注', note.direction?.label].filter(Boolean).join(' · ');
        list.append(row);
      }
      get('rows').replaceChildren(list);
      preview = {records, report};
      status.textContent = '版本核对通过，等待确认。';
      dialog.showModal();
    } catch (error) {
      if (sequence === version && context().report === report) status.textContent = error.message || '无法读取此续审文件。';
    }
  };
  get('cancel').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (preview) status.textContent = '已取消，本次记录保留。';
    preview = null;
  });
  get('apply').onclick = () => {
    const process = preview;
    preview = null;
    dialog.close();
    if (!process || context().report !== process.report) return;
    applyNotes(process.records);
    status.textContent = '已恢复 ' + process.records.size + ' 项审阅记录。';
  };
  return {update, reset};
}
