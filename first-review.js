import {registerCopy, t} from './language.js';

registerCopy({
  '原创样稿练习': 'Original manuscript exercise',
  '从原创样稿《末场放映》选一场戏，用原文说明是否值得试改，下载给制片人的初审单。':
    'Choose a scene from The Last Screening, use the original text to explain your decision, and download a brief for a producer.',
  '用原创样稿练习并下载初审单': 'Try an original manuscript and download a practice brief',
  '开始改编初审': 'Start the adaptation review',
  '← 返回作品市场': '← Back to the catalogue',
  '《末场放映》改编初审': 'The Last Screening · Adaptation review',
  '选一场戏，读原文，写下决定与试改条件。完成后可下载给制片人看的练习初审单。':
    'Choose a scene, read the source, and record your decision and what needs checking. Download your practice brief for a producer.',
  '正在读取原创样稿…': 'Loading the original manuscript…',
  '重试读取样稿': 'Retry loading the manuscript',
  '选择场景并读原文': 'Choose a scene and read the source',
  '候选场景': 'Candidate scene',
  '连读本章，查看选段前后': 'Read the full chapter in Chinese',
  '记录编辑决定': 'Record the editorial decision',
  '编辑决定': 'Editorial decision',
  '请选择初审决定': 'Choose a decision',
  '建议进入试改': 'Recommend a pilot adaptation',
  '建议补强后复审': 'Revise and return for review',
  '建议暂缓开发': 'Hold development',
  '判断依据': 'Rationale',
  '这段可拍的动作、人物选择或证物如何支持你的决定？':
    'Which action, character choice or prop supports your decision, and how?',
  '下一步要核实的问题或制作条件': 'Question or production condition to verify',
  '看片时问什么，或试改前还缺哪项材料？': 'What should a viewing test ask, or what is missing before a pilot?',
  '下载练习初审单 TXT': 'Download practice brief (TXT)',
  '看第一章的英文采购简报示例 →': 'Read the sample English acquisition brief for chapter one →',
  '在工作台继续审阅本场 →': 'Continue reviewing this scene in the workbench →',
  '查看样稿的任务模板 →': 'Explore the sample’s task templates →',
  '继续审阅练习场景': 'Continue reviewing the practice scene',
  '在稿件中定位此段': 'Locate this passage in the manuscript',
  '返回改编初审练习': 'Return to the practice review',
  '重试打开样稿': 'Retry opening the sample',
  '初筛自己的稿件 →': 'Screen your own manuscript →',
});

export const practiceReviewRoute = '#workbench/sample-review';

const choices = [
  {
    chapter: 1,
    paragraphs: [1, 2],
    label: ['第一章 · 清场签字与多出的一张票', 'Chapter 1 · The clearance form and the extra ticket'],
    context: [
      '影院即将停业。经理让检票员林芮签字确认三号厅当晚无人进入，她手里却有三号厅的票根。',
      'The cinema is about to close. The manager asks usher Lin Rui to sign that no one entered Screen 3 that night, but she has a ticket stub for it.',
    ],
  },
  {
    chapter: 3,
    paragraphs: [2, 4],
    label: ['第三章 · 对齐两份记录', 'Chapter 3 · Aligning two records'],
    context: [
      '林芮追查母亲失踪前的行踪。放映日志和监控相差四分钟，她试着重新对齐两份记录。',
      'Lin Rui is tracing her mother’s movements before she disappeared. She realigns the projection log and the surveillance feed, which are four minutes apart.',
    ],
  },
  {
    chapter: 4,
    paragraphs: [2, 3],
    label: ['第四章 · 被遮住的验收表', 'Chapter 4 · The obscured inspection form'],
    context: [
      '经理抢走日志后，林芮把自己锁在放映间。旧影像投上白墙，她听见门外有人说片尾还有签收人。',
      'After the manager grabs the log, Lin Rui locks herself in the booth. As an old film plays, someone outside tells her the signatory appears at the end.',
    ],
  },
];

const byId = suffix => document.getElementById('first-review-' + suffix);
const pane = document.getElementById('first-review');
const title = byId('title');
const picker = byId('passage');
const form = byId('form');
const decision = byId('decision');
const reason = byId('reason');
const check = byId('check');
const loadStatus = byId('load');
const retry = byId('retry');
let loaded = false;
let loading;
let source;
let passages = [];
const drafts = new Map();
const draftKey = 'story-diagnosis.first-review.v1:' + new URL('.', import.meta.url).pathname;
const notices = {
  saved: ['草稿已保存，可在这个标签页继续。', 'Draft saved for this tab.'],
  memory: ['此浏览器无法在刷新后保留草稿。你可以先下载初审单。', 'This browser could not save the draft across reloads. You can download the brief first.'],
  downloaded: ['已生成练习初审单，正在下载。', 'The practice brief is ready and downloading.'],
};
let notice = '';
let status = '';

function showNotice(next) {
  notice = next;
  const message = next ? t(...notices[next]) : '';
  if (byId('status').textContent !== message) byId('status').textContent = message;
}

function displayDraft() {
  const draft = drafts.get(passages[picker.selectedIndex].quote);
  decision.value = draft?.decision ?? '';
  reason.value = draft?.reason ?? '';
  check.value = draft?.check ?? '';
  reason.setCustomValidity('');
  check.setCustomValidity('');
  showNotice(draft ? 'saved' : '');
}

function restoreDrafts() {
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(draftKey)); } catch { return; }
  if (!saved) return;
  for (const passage of passages) {
    const draft = saved.drafts?.[passage.quote];
    if (draft && Array.from(decision.options).some(option => option.value === draft.decision)
        && typeof draft.reason === 'string' && draft.reason.length <= reason.maxLength
        && typeof draft.check === 'string' && draft.check.length <= check.maxLength) {
      drafts.set(passage.quote, draft);
    }
  }
  const index = passages.findIndex(passage => passage.quote === saved.active);
  if (index >= 0) picker.selectedIndex = index;
  displayDraft();
}

function persistDraft() {
  const passage = passages[picker.selectedIndex];
  if (!passage) return;
  const draft = {decision:decision.value, reason:reason.value, check:check.value};
  if (Object.values(draft).some(Boolean)) drafts.set(passage.quote, draft);
  else drafts.delete(passage.quote);
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({active:passage.quote, drafts:Object.fromEntries(drafts)}));
    showNotice(drafts.has(passage.quote) ? 'saved' : '');
  } catch {
    showNotice(drafts.size ? 'memory' : '');
  }
}

function sourceReference(passage) {
  const [first, last] = passage.paragraphs;
  return t(
    passage.chapterTitle + ' · 第 ' + first + '–' + last + ' 段',
    passage.chapterTitle + ' · paragraphs ' + first + '–' + last,
  );
}

function readPassages(text, chapters) {
  return choices.map(choice => {
    const chapter = chapters[choice.chapter - 1];
    if (!chapter) throw new Error('Missing sample chapter');
    const body = text.slice(chapter.bodyStart, chapter.end);
    const paragraphs = [...body.matchAll(/[^\r\n]+/gu)];
    const first = paragraphs[choice.paragraphs[0] - 1];
    const last = paragraphs[choice.paragraphs[1] - 1];
    if (!first || !last) throw new Error('Missing sample passage');
    const start = chapter.bodyStart + first.index;
    const end = chapter.bodyStart + last.index + last[0].length;
    return {
      ...choice, start, end,
      chapterTitle: chapter.title,
      chapterStart: chapter.bodyStart,
      chapterEnd: chapter.end,
      quote: text.slice(start, end),
    };
  });
}

function renderPassage() {
  const passage = passages[picker.selectedIndex];
  if (!passage) return;
  byId('source').textContent = sourceReference(passage);
  byId('context').textContent = t(...passage.context);
  byId('quote').textContent = passage.quote;
  byId('workbench-passage').textContent = t(...passage.label);
  byId('workbench-source').textContent = sourceReference(passage);
  byId('workbench-quote').textContent = passage.quote;
  const mark = document.createElement('mark');
  mark.textContent = passage.quote;
  byId('chapter').replaceChildren(
    source.text.slice(passage.chapterStart, passage.start).trimStart(),
    mark,
    source.text.slice(passage.end, passage.chapterEnd).trimEnd(),
  );
}

function translate() {
  loadStatus.textContent = status === 'error'
    ? t('样稿暂时无法读取。可以重试。', 'The manuscript could not load. Please try again.')
    : t('正在读取原创样稿…', 'Loading the original manuscript…');
  const selected = picker.value;
  picker.replaceChildren(...passages.map((passage, index) => new Option(t(...passage.label), String(index))));
  if (selected) picker.value = selected;
  showNotice(notice);
  const blankMessage = t('请填写具体内容。', 'Enter a substantive response.');
  for (const field of [reason, check]) {
    if (field.validity.customError) field.setCustomValidity(blankMessage);
  }
  renderPassage();
}

function load() {
  if (loaded || loading) return loading;
  status = '';
  retry.hidden = true;
  translate();
  loading = Promise.all([import('./samples.mjs'), import('./manuscript.mjs')]).then(([{samples}, {analyzeManuscript}]) => {
    source = samples.find(sample => sample.id === 'final-screening');
    passages = readPassages(source.text, analyzeManuscript(source.text).chapters);
    translate();
    restoreDrafts();
    renderPassage();
    loaded = true;
    loadStatus.hidden = true;
    byId('content').hidden = false;
  }).catch(() => {
    status = 'error';
    retry.hidden = false;
    translate();
  }).finally(() => { loading = undefined; });
  return loading;
}

export async function readPracticeReview() {
  await load();
  return loaded ? {sample:source, passage:passages[picker.selectedIndex]} : null;
}

export function mountPracticeReview(workbench) {
  const host = byId(workbench ? 'workbench-editor' : 'content');
  if (form.parentElement !== host) host.append(form);
  byId('continue').hidden = workbench;
}

function openView() {
  if (pane.hidden) return;
  mountPracticeReview(false);
  title.focus({preventScroll:true});
  void load();
}

retry.addEventListener('click', () => {
  title.focus({preventScroll:true});
  void load();
});
picker.addEventListener('change', () => {
  displayDraft();
  persistDraft();
  renderPassage();
});
form.addEventListener('input', event => {
  if (event.target === reason || event.target === check) event.target.setCustomValidity('');
  persistDraft();
});
document.addEventListener('desk:language', translate);
document.addEventListener('desk:view', event => {
  if (event.detail === 'first-review') openView();
});
openView();

form.addEventListener('submit', event => {
  event.preventDefault();
  const passage = passages[picker.selectedIndex];
  if (!passage) return;
  for (const field of [reason, check]) {
    field.setCustomValidity(field.value.trim() ? '' : t('请填写具体内容。', 'Enter a substantive response.'));
  }
  if (!form.reportValidity()) return;

  const text = [
    t('改编初审单 · 练习', 'Adaptation brief · Practice'),
    t('稿件：', 'Manuscript: ') + source.title,
    t('稿件来源：工作台原创演示样稿《末场放映》。', 'Source: The Last Screening, the studio’s original demonstration manuscript.'),
    t('初审范围：本次所选场景。', 'Review scope: the selected scene.'),
    '',
    t('候选场景：', 'Candidate scene: ') + t(...passage.label),
    t('原文位置：', 'Source location: ') + sourceReference(passage),
    t('全文起算位置（UTF-16）：', 'Offsets from manuscript start (UTF-16): ') + '[' + passage.start + ', ' + passage.end + ')',
    t('场景上下文：', 'Scene context: ') + t(...passage.context),
    '',
    t('原文证据', 'Source excerpt (Chinese)'),
    passage.quote,
    '',
    t('编辑决定：', 'Editorial decision: ') + decision.selectedOptions[0].textContent,
    t('判断依据：', 'Rationale: ') + reason.value.trim(),
    t('下一步要核实的问题或制作条件：', 'Question or production condition to verify: ') + check.value.trim(),
    '',
  ].join('\n');

  const blob = new Blob(['\uFEFF', text], {type:'text/plain;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = t('末场放映-改编初审练习.txt', 'the-last-screening-practice-brief.txt');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotice('downloaded');
});
