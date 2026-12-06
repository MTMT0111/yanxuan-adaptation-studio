import {registerCopy, t} from './language.js';

const decisions = {
  pilot: {
    label: ['建议进入试改', 'Recommend a pilot adaptation'],
    field: ['围读要验证什么？', 'What should the table read test?'],
    action: ['安排一次英语围读，先记录读者的回答，再说明原文的关键信息。',
      'Run one English-language table read. Record the reader’s answer before explaining the source.'],
  },
  revise: {
    label: ['建议补强后复审', 'Revise and return for review'],
    field: ['要补哪段原文或哪项材料？它要解决什么问题？',
      'Which passage or material should be added, and what should it clarify?'],
    action: ['先索取或补齐所需材料，收到后对照所选原文复审。',
      'Request or prepare the missing material, then review it alongside the selected source.'],
  },
  hold: {
    label: ['建议暂缓开发', 'Hold development'],
    field: ['什么变化会让你重新评估？', 'What would make you review the scene again?'],
    action: ['暂缓安排试改。记录重审条件，条件满足后再评估。',
      'Pause the pilot. Record what would warrant a new review and reassess when that condition is met.'],
  },
};

registerCopy({
  '原创样稿练习': 'Original manuscript exercise',
  '《末场放映》里，三个人、一处内景、60 秒内能拍清林芮为什么拒签吗？':
    'Can The Last Screening show why Lin Rui refuses to sign in 60 seconds, with three performers and one interior?',
  '用原创样稿练习并下载中英简报': 'Try an original manuscript and download a bilingual brief',
  '评一场戏，出中英简报': 'Review a scene and make a bilingual brief',
  '← 返回作品市场': '← Back to the catalogue',
  '《末场放映》改编初审': 'The Last Screening · Adaptation review',
  '按最多三位演员、一处内景、60 秒内拍清选择与后果的条件选一场戏。读原文，留下决定，再给制片人出一份中英简报。':
    'Choose a scene that can show a choice and its consequence in 60 seconds, with up to three performers and one interior. Read the source, make a decision, and prepare a bilingual brief.',
  '正在读取原创样稿…': 'Loading the original manuscript…',
  '重试读取样稿': 'Retry loading the manuscript',
  '选择场景并读原文': 'Choose a scene and read the source',
  '候选场景': 'Candidate scene',
  '连读本章，查看选段前后': 'Read the full chapter in Chinese',
  '记录编辑决定': 'Record the editorial decision',
  '编辑决定': 'Editorial decision',
  '请选择初审决定': 'Choose a decision',
  ...Object.fromEntries(Object.values(decisions).map(({label}) => label)),
  '判断依据': 'Rationale',
  '这段可拍的动作、人物选择或证物如何支持你的决定？':
    'Which action, character choice or prop supports your decision, and how?',
  '下一步要核实的问题或制作条件': 'Question or production condition to verify',
  '看片时问什么，或试改前还缺哪项材料？': 'What should a viewing test ask, or what is missing before a pilot?',
  '补写英文笔记（可选）': 'Add English notes (optional)',
  '简报会保留你的原话。英文笔记由你填写，留空时简报会注明待补。':
    'The brief preserves your original wording. Add English notes here or the brief will mark them as pending.',
  '英文判断依据': 'Rationale in English',
  '英文下一步': 'Next step in English',
  '预览中英简报': 'Preview bilingual brief',
  '下载中英简报 TXT': 'Download bilingual brief (TXT)',
  '下载此简报 TXT': 'Download this brief (TXT)',
  '制片交接简报': 'Producer handoff brief',
  '看第一章的英文采购简报示例 →': 'Read the sample English acquisition brief for chapter one →',
  '查看样稿的任务模板 →': 'Explore task templates for the sample →',
  '在工作台继续审阅本场 →': 'Continue reviewing this scene in the workbench →',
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
      '经理要检票员林芮签字确认三号厅当晚无人进入。她刚撕过一张三号厅的票，数出 27 张票根，售票机只记了 26 张。她没接笔。',
      'The manager asks usher Lin Rui to certify that no one entered Screen Three that night. She has just torn a ticket for that screen. She counts 27 stubs, while the machine records 26. She does not take the pen.',
    ],
    test: ['如果林芮签了字，她等于确认了什么？',
      'What would she be agreeing to if she signed?'],
    material: ['可先核对清场单的措辞、经理的台词和两处票数怎样入镜。',
      'Start by checking the wording of the clearance form, the manager’s line, and how both ticket counts appear on screen.'],
  },
  {
    chapter: 3,
    paragraphs: [2, 4],
    label: ['第三章 · 对齐两份记录', 'Chapter 3 · Aligning two records'],
    context: [
      '林芮发现放映日志和监控相差四分钟。对齐后，她看见母亲把胶片递给一个戴白色护腕的人。',
      'Lin Rui finds a four-minute gap between the projection log and the security footage. Once she aligns them, she sees her mother hand the film to someone wearing a white wrist brace.',
    ],
    test: ['记录对齐后，林芮看见了什么？',
      'What does Lin Rui see once the records line up?'],
    material: ['可先补放映日志、监控时间与值班簿的道具设计，说明这四分钟在哪里出现。',
      'Prepare the projection log, surveillance timestamps, and duty log, and show where the four-minute discrepancy appears.'],
  },
  {
    chapter: 4,
    paragraphs: [2, 3],
    label: ['第四章 · 被遮住的验收表', 'Chapter 4 · The obscured inspection form'],
    context: [
      '旧影像里的验收表被掀开，露出林芮小时候留下的身高刻痕。她认出所谓整改后的新墙仍是当年的安全门。',
      'In the old footage, an inspection form is lifted to reveal Lin Rui’s childhood height mark. She recognizes the supposedly new wall as the original fire exit.',
    ],
    test: ['验收表后露出的身高刻痕证明了什么？',
      'What does the height mark behind the inspection form reveal?'],
    material: ['可先补拍摄示意，让验收表、刻痕与旧安全门的位置关系可见。',
      'Prepare a shot plan that shows how the inspection form, the mark, and the old fire exit relate.'],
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
const reasonEn = byId('reason-en');
const checkEn = byId('check-en');
const noteFields = {reason, check, reasonEn, checkEn};
const nextHint = byId('next-hint');
const handoff = byId('handoff');
const handoffText = byId('handoff-text');
const loadStatus = byId('load');
const retry = byId('retry');
let loaded = false;
let loading;
let source;
let passages = [];
const drafts = new Map();
const draftKey = 'story-diagnosis.first-review.v1:' + new URL('.', import.meta.url).pathname;
const notices = {
  saved: ['练习草稿已暂存在此标签页。', 'Practice draft saved for this tab.'],
  memory: ['浏览器无法暂存草稿。请在刷新前下载简报。', 'The browser could not retain the draft. Download the brief before refreshing.'],
  downloaded: ['已生成中英简报，正在下载。', 'The bilingual brief is ready and downloading.'],
};
let notice = '';
let status = '';

function showNotice(next) {
  notice = next;
  const message = notices[next] ? t(...notices[next]) : '';
  if (byId('status').textContent !== message) byId('status').textContent = message;
}

function restoreDrafts() {
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(draftKey)); } catch { return; }
  if (!saved) return;
  for (const passage of passages) {
    const draft = saved.drafts?.[passage.quote];
    if (draft && Array.from(decision.options).some(option => option.value === draft.decision)
        && Object.entries(noteFields).every(([key, field]) => {
          const value = key === 'reasonEn' || key === 'checkEn' ? draft[key] ?? '' : draft[key];
          return typeof value === 'string' && value.length <= field.maxLength;
        })) {
      drafts.set(passage.quote, draft);
    }
  }
  const index = passages.findIndex(passage => passage.quote === saved.active);
  if (index >= 0) {
    picker.selectedIndex = index;
    renderPassage();
  }
  displayDraft();
}

function displayDraft() {
  const draft = drafts.get(passages[picker.selectedIndex].quote);
  decision.value = draft?.decision ?? '';
  for (const [key, field] of Object.entries(noteFields)) field.value = draft?.[key] ?? '';
  reason.setCustomValidity('');
  check.setCustomValidity('');
  renderNextHint();
  showNotice(draft ? 'saved' : '');
}

function persistDraft() {
  const passage = passages[picker.selectedIndex];
  if (!passage) return;
  const notes = Object.fromEntries(Object.entries(noteFields).map(([key, field]) => [key, field.value]));
  if (decision.value || Object.values(notes).some(Boolean)) {
    drafts.set(passage.quote, {decision:decision.value, ...notes});
  } else {
    drafts.delete(passage.quote);
  }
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

function renderNextHint() {
  const selected = decisions[decision.value];
  nextHint.hidden = !selected;
  nextHint.textContent = selected ? t(...selected.field) : '';
}

function clearHandoff() {
  handoff.hidden = true;
  handoffText.textContent = '';
}

function formatHandoff(passage) {
  const selected = decisions[decision.value];
  const pending = '待补 / Pending';
  const [first, last] = passage.paragraphs;
  const followUp = [
    '系统建议 / Suggested next step',
    ...selected.action,
  ];
  if (decision.value === 'pilot') followUp.push(...passage.test);
  if (decision.value === 'revise') followUp.push(...passage.material);
  return [
    '制片交接简报 · 原创样稿演练 / Producer handoff brief · Original sample exercise',
    '《' + source.title + '》 / The Last Screening',
    passage.label.join(' / '),
    '制片条件 / Production brief · 最多三位演员、一处内景、60 秒内拍清选择与后果 / Up to three performers, one interior, and 60 seconds to show a choice and its consequence',
    '编辑决定 / Editorial decision · ' + selected.label.join(' / '),
    '',
    '原文 / Source excerpt · 《' + passage.chapterTitle + '》 · 第 ' + first + '–' + last + ' 段 / paragraphs ' + first + '–' + last,
    '全文起算位置 / Source offsets (UTF-16): [' + passage.start + ', ' + passage.end + ')',
    passage.quote,
    '',
    '场景提要 / Scene summary',
    ...passage.context,
    '',
    '判断依据（编辑原话） / Rationale (reviewer’s original wording)',
    reason.value.trim(),
    '英文判断依据 / Reviewer’s English rationale · ' + (reasonEn.value.trim() || pending),
    '',
    '需核实的问题或所需材料（编辑原话） / Question or missing material (reviewer’s original wording)',
    check.value.trim(),
    '英文下一步 / Reviewer’s next step in English · ' + (checkEn.value.trim() || pending),
    '',
    ...followUp,
    '',
  ].join('\n');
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
  renderNextHint();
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
  if (form.parentElement !== host) {
    host.append(form);
    if (workbench) host.append(handoff);
    else host.after(handoff);
  }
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
  clearHandoff();
  displayDraft();
  persistDraft();
  renderPassage();
});
form.addEventListener('input', event => {
  if (event.target === reason || event.target === check) event.target.setCustomValidity('');
  clearHandoff();
  renderNextHint();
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

  const text = formatHandoff(passage);
  handoffText.textContent = text;
  handoff.hidden = false;
  if (event.submitter === byId('preview')) {
    byId('handoff-title').focus({preventScroll:true});
    handoff.scrollIntoView({block:'start'});
    return;
  }

  const blob = new Blob(['\uFEFF', text], {type:'text/plain;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = t('末场放映-中英制片简报.txt', 'the-last-screening-bilingual-handoff.txt');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotice('downloaded');
});
