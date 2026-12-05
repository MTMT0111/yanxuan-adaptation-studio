import {registerCopy, t} from './language.js';

registerCopy({
  '原创样稿练习': 'Original manuscript exercise',
  '用原创样稿《末场放映》完成一份改编初审单。': 'Write an adaptation brief for the original story The Last Screening.',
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
  '在工作台继续审阅样稿 →': 'Continue reviewing the sample in the workbench →',
  '初筛自己的稿件 →': 'Screen your own manuscript →',
});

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
let loading = false;
let source;
let passages = [];
let activePassage = '0';
const drafts = new Map();
let status = '';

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
  if (byId('status').textContent) byId('status').textContent = t('已生成练习初审单，正在下载。', 'The practice brief is ready and downloading.');
  const blankMessage = t('请填写具体内容。', 'Enter a substantive response.');
  for (const field of [reason, check]) {
    if (field.validity.customError) field.setCustomValidity(blankMessage);
  }
  renderPassage();
}

async function load() {
  if (loaded || loading) return;
  loading = true;
  status = '';
  retry.hidden = true;
  translate();
  try {
    const [{samples}, {analyzeManuscript}] = await Promise.all([
      import('./samples.mjs'), import('./manuscript.mjs'),
    ]);
    source = samples.find(sample => sample.id === 'final-screening');
    passages = readPassages(source.text, analyzeManuscript(source.text).chapters);
    loaded = true;
    loadStatus.hidden = true;
    byId('content').hidden = false;
  } catch {
    status = 'error';
    retry.hidden = false;
  } finally {
    loading = false;
    translate();
  }
}

function openView() {
  if (pane.hidden) return;
  title.focus({preventScroll:true});
  void load();
}

retry.addEventListener('click', () => {
  title.focus({preventScroll:true});
  void load();
});
picker.addEventListener('change', () => {
  drafts.set(activePassage, {decision:decision.value, reason:reason.value, check:check.value});
  activePassage = picker.value;
  const draft = drafts.get(activePassage);
  decision.value = draft?.decision ?? '';
  reason.value = draft?.reason ?? '';
  check.value = draft?.check ?? '';
  reason.setCustomValidity('');
  check.setCustomValidity('');
  byId('status').textContent = '';
  renderPassage();
});
form.addEventListener('input', event => {
  if (event.target === reason || event.target === check) event.target.setCustomValidity('');
  byId('status').textContent = '';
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
  byId('status').textContent = t('已生成练习初审单，正在下载。', 'The practice brief is ready and downloading.');
});
