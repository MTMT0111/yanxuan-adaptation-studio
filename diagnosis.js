import { createChapterReviewPanel } from './chapter-review-panel.js';
import { initTaskTemplates } from './task-templates.js';
import { createDirectionPanel } from './direction-panel.js';
import { t } from './language.js';
import { siteFetch } from './site-runtime.js';
import { createCooperation } from './cooperation.js';
import { createReviewTransfer } from './review-transfer.js';
import { assessmentLabels, readReviewFile } from './review-file.mjs';
import { setupProjects } from './project-library.js';
import { setupScreening } from './screening-panel.js';
import { setupBuyerDesk } from './buyer-desk.js';
import { assessBuyerFit, buyerMarkets, listBuyerBriefs } from './buyer-fit.mjs';
import { formats as internationalFormats, markets as internationalMarkets, proposalRequirements } from './international-review.mjs';
import { listScreeningCandidates, screeningDecisions } from './screening-intake.mjs';
import { createSceneDialog } from './scene-dialog.js';
import { setupSceneAdoption } from './scene-review.js';
import { setupDevelopment } from './development.js';
import { setupAdaptationSpec } from './adaptation-spec.js';
import { mountEvaluationPanel } from './evaluation-panel.js';
import { mountPracticeReview, practiceReviewRoute, readPracticeReview } from './first-review.js';
import { describeZhihuCitation, readZhihuCitation, zhihuCitationLabels } from './zhihu-citation.mjs';

const samples = document.querySelector('#samples');
const templateSample = document.querySelector('#template-open-sample');
const templateSampleId = 'final-screening';
const sampleStatus = document.querySelector('#sample-status');
const form = document.querySelector('#story-form');
const story = document.querySelector('#story');
const storyCount = document.querySelector('#story-count');
const storyStatus = document.querySelector('#story-status');
const analyze = document.querySelector('#analyze');
const editor = document.querySelector('#manuscript-editor');
const intakeState = document.querySelector('#intake-state');
const manuscriptTitle = document.querySelector('#manuscript-title');
const filePicker = document.querySelector('#manuscript-file');
const importAction = document.querySelector('#import-action');
const importStatus = document.querySelector('#import-status');
const scrollMirror = document.querySelector('#scroll-mirror');
const reportState = document.querySelector('#report-state');
const reportResearch = document.querySelector('#report-research');
const reportContent = document.querySelector('#report-content');
const reportEmpty = document.querySelector('#report-empty');
const evidence = document.querySelector('#evidence');
const evidenceText = document.querySelector('#evidence-text');
const chart = document.querySelector('#emotion-chart');
const heatStrip = document.querySelector('#heat-strip');
const hookLinks = document.querySelector('#hook-links');
const metrics = document.querySelector('#metrics');
const reviewTools = document.querySelector('#review-tools');
const overviewView = document.querySelector('#overview-view');
const chapterView = document.querySelector('#chapter-view');
const chapterContent = document.querySelector('#chapter-content');
const chapterDirectory = document.querySelector('#chapter-directory');
const chapterSearch = document.querySelector('#chapter-search');
const chapterTitle = document.querySelector('#chapter-title');
const chapterPrev = document.querySelector('#chapter-prev');
const chapterNext = document.querySelector('#chapter-next');
const chapterPagePrev = document.querySelector('#chapter-page-prev');
const chapterPageNext = document.querySelector('#chapter-page-next');
const chapterVerdict = document.querySelector('#chapter-verdict');
const chapterNote = document.querySelector('#chapter-note');
const reviewExport = document.querySelector('#review-export');
const editReviewedStory = document.querySelector('#edit-reviewed-story');
const directionSelection = document.querySelector('#direction-selection');
const directionOverview = document.querySelector('#direction-overview');
const directionChapter = document.querySelector('#direction-chapter');
const directionPanel = createDirectionPanel(saveDirection);
const numberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
const hookTypes = { conflict: '冲突', reversal: '反转', suspense: '悬念' };
const chapterKinds = { chapter: '章', episode: '集', scene: '场', section: '节', prologue: '序章', range: '无标题分段' };
const verdictLabels = { keep: '保留', rewrite: '建议试改', recheck: '待复核' };
const chapterNotes = new Map();
const assessmentDecision = document.querySelector('#assessment-decision');
const assessmentChapter = document.querySelector('#assessment-chapter');
const assessmentReason = document.querySelector('#assessment-reason');
const assessmentRisk = document.querySelector('#assessment-risk');
const assessmentDetails = document.querySelector('#assessment-details');
const assessmentInvite = document.querySelector('#assessment-invite');
const assessmentLocate = document.querySelector('#assessment-locate');
const evaluationRoot = document.querySelector('#evaluation-v02-root');
const chapterPageSize = 24;
const maxManuscriptLength = 300_000;
const localAnalysisStatus = '本机分析，手动保存才入库。';
const importHelp = 'DOCX、TXT、Markdown、Fountain';
const heatBinCount = 15;
let sampleText = new Map();
let currentReport;
let activeRequest;
let selectedSegment;
let importVersion = 0;
let importPending = false;
let chapterIndex = 0;
let chapterPage = 0;
let directoryIndices = [];
let activeSampleId = '';
let projectSampleText = '';
let evaluationPanel;
const isSample = () => story.value === projectSampleText || Boolean(activeSampleId) || [...sampleText.values()].some(sample => sample.text === story.value);

function insufficientEvaluationFixture() {
  return {
    version: 'v0.2-research', audience: 'buyer', evidenceStatus: 'insufficient', decision: null,
    title: { zh: manuscriptTitle.value.trim() || '当前稿件', en: manuscriptTitle.value.trim() || 'Current manuscript' },
    subtitle: {
      zh: '旧规则分析已完成，但尚无符合 v0.2 锚点要求的五维原文证据。',
      en: 'The legacy rule analysis is complete, but verified source evidence for the five v0.2 dimensions is not yet available.',
    },
    dimensions: [
      ['hook', '钩子', 'Hook'], ['conflict', '冲突推进', 'Conflict escalation'],
      ['emotion', '情绪兑现', 'Emotional payoff'], ['relation', '人物与关系', 'Character & relationships'],
      ['visual', '影像外化能力', 'Screen realisation'],
    ].map(([id, zh, en]) => ({ id, label: { zh, en }, score: null, evidence: [] })),
    feasibility: {}, formats: [],
    limitations: [{
      zh: '当前页面不会从旧规则线索指数反推 v0.2 分数；完成逐项原文取证后才能形成采购结论。',
      en: 'This page never derives v0.2 scores from the legacy clue index. A purchase conclusion requires source evidence for every dimension.',
    }],
  };
}

function renderEvaluationPanel() {
  if (!evaluationRoot || !currentReport) return;
  const fixture = insufficientEvaluationFixture();
  const options = { audience: 'buyer', lang: t('zh', 'en'), controls: false };
  if (evaluationPanel) evaluationPanel.update(fixture, options);
  else evaluationPanel = mountEvaluationPanel(evaluationRoot, fixture, options);
}
let projects;
const cooperation = createCooperation(() => ({ report: currentReport, text: story.value, title: manuscriptTitle.value.trim(), notes: chapterNotes, spec:adaptationSpec.snapshot() }), syncReviewProtection, () => projects?.sourceProjectId());
const adaptationSpec = setupAdaptationSpec(syncReviewProtection, spec => cooperation.recommendChapter(chapterIndex, spec.medium));
setupDevelopment(documentKind => ({
  report: currentReport, text: story.value, title: manuscriptTitle.value.trim() || '未命名稿件',
  sample: isSample(),
  chapter: document.querySelector('#coop-chapter').selectedIndex,
  medium: document.querySelector('#coop-format').value,
  brief:cooperation.submissionBrief(documentKind), hasSelection:cooperation.hasSelection(),
}));
const reviewTransfer = createReviewTransfer(
  () => ({ report: currentReport, text: story.value, title: manuscriptTitle.value.trim(), notes: chapterNotes }),
  records => {
    for (const [id, note] of records) chapterNotes.set(id, note);
    syncReviewProtection();
    showSavedDirection('direction-overview-saved', null);
    showAssessment(true);
    filterChapterDirectory();
    selectChapter(chapterIndex);
    showChapterProgress();
    cooperation.sync();
  },
);
projects = setupProjects({
  context: () => ({report:currentReport,text:story.value,title:manuscriptTitle.value.trim(),sample:isSample(),notes:chapterNotes,spec:adaptationSpec.snapshot()}),
  cooperation,
  async prepare(record) {
    const report = await fetchStoryReport(record.text);
    const notes = record.notes ? await readReviewFile(JSON.stringify(record.notes),record.text,report.chapters) : new Map();
    return () => {
      cancelImport();
      samples.value = activeSampleId = '';
      story.value = record.text;
      manuscriptTitle.value = record.title;
      projectSampleText = record.sample ? record.text : '';
      invalidateReport();
      for (const [id,note] of notes) chapterNotes.set(id,note);
      setImportStatus('ready', t('已从项目库打开稿件','Opened from Projects'));
      adaptationSpec.restore(record.spec);
      renderReport(report);
    };
  },
});

const intakeHandoff = document.getElementById('screening-handoff');
let intakeCandidate;
let intakeMandate;
const practicePanel = document.getElementById('first-review-workbench-review');
const practiceHeading = document.getElementById('first-review-workbench-heading');
const practiceLoad = document.getElementById('first-review-workbench-load');
const practiceStatus = document.getElementById('first-review-workbench-status');
const practiceRetry = document.getElementById('first-review-workbench-retry');
let practiceSelection;
let practiceRun = 0;

function showPracticeChapter() {
  practicePanel.hidden = practiceSelection?.index !== chapterIndex;
}

function clearPracticeSelection() {
  practiceSelection = undefined;
  showPracticeChapter();
  mountPracticeReview(false);
}

function showPracticeStatus(state) {
  practiceLoad.hidden = !state;
  practiceRetry.hidden = state !== 'error';
  practiceLoad.dataset.state = state;
  practiceStatus.textContent = state === 'error'
    ? t('暂时无法打开这段样稿。可重试或返回初审练习。', 'This sample passage could not open. Try again or return to the practice review.')
    : state ? t('正在打开原稿和所选场景…', 'Opening the manuscript and selected scene…') : '';
}

async function openPracticeReview() {
  if (location.hash !== practiceReviewRoute) return;
  const run = ++practiceRun;
  const isCurrent = () => run === practiceRun && location.hash === practiceReviewRoute;
  showPracticeStatus('loading');
  try {
    const review = await readPracticeReview();
    if (!isCurrent()) return;
    if (!review) throw new Error('Missing practice scene');
    const {sample, passage} = review;
    if (activeSampleId !== sample.id || story.value !== sample.text) {
      if (!confirmSampleReplacement()) {
        location.replace('#first-review');
        return;
      }
      setSample(sample);
    }
    if (!currentReport) await requestDiagnosis(false);
    if (!isCurrent()) return;
    const index = currentReport?.chapters.findIndex(chapter => passage.start >= chapter.start && passage.end <= chapter.end);
    if (index == null || index < 0 || story.value.slice(passage.start, passage.end) !== passage.quote) {
      throw new Error('The practice scene does not match the current report');
    }
    practiceSelection = {index, passage};
    mountPracticeReview(true);
    chapterIndex = index;
    switchReviewView(true);
    story.setSelectionRange(passage.start, passage.end);
    showPracticeStatus('');
    practiceHeading.focus({preventScroll:true});
    practiceHeading.scrollIntoView({block:'start'});
  } catch {
    if (!isCurrent()) return;
    showPracticeStatus('error');
    practiceRetry.focus();
  }
}

function syncPracticeRoute() {
  if (location.hash === practiceReviewRoute) void openPracticeReview();
  else {
    practiceRun++;
    clearPracticeSelection();
    showPracticeStatus('');
  }
}

practiceRetry.addEventListener('click', openPracticeReview);
document.getElementById('first-review-workbench-locate').addEventListener('click', () => {
  if (practiceSelection) locate(practiceSelection.passage);
});
document.addEventListener('desk:view', syncPracticeRoute);
document.addEventListener('desk:language', () => showPracticeStatus(practiceLoad.dataset.state));

function proposalNextStep(brief) {
  if (brief.market==='any') return t('请先明确目标市场，再按具体市场准备简报。','Specify the target market before preparing its brief.');
  if (!Object.hasOwn(internationalMarkets,brief.market)) return t('本需求面向国内平台。请在采购提案中填写发行市场与制作条件。','This request targets a domestic platform. Record its market and production requirements in the acquisition proposal.');
  if (!Object.hasOwn(internationalFormats,brief.format)) return t('请先在需求中确定一种制作形态，再按该形态准备英文简报。','Choose one production format in the request before preparing the English brief.');
  return t('请在采购选稿中核对需求后重试。','Review the request again on the buyer desk.');
}

function showIntakeHandoff() {
  intakeHandoff.hidden = !intakeCandidate;
  if (!intakeCandidate) return;
  document.getElementById('screening-handoff-state').textContent = t(...screeningDecisions[intakeCandidate.decision]);
  document.getElementById('screening-handoff-reason').textContent = intakeCandidate.reason ? ' · ' + intakeCandidate.reason : '';
  const citation = readZhihuCitation(intakeCandidate.zhihuCitation);
  document.getElementById('screening-handoff-citation').hidden = !citation;
  if (citation) {
    const labels = zhihuCitationLabels(t);
    const link = document.getElementById('screening-handoff-citation-link');
    link.href = citation.url;
    link.textContent = citation.title;
    document.getElementById('screening-handoff-citation-label').textContent = labels.heading;
    document.getElementById('screening-handoff-citation-origin').textContent = describeZhihuCitation(citation,t);
    document.getElementById('screening-handoff-citation-supports').textContent = labels.supports + ' · ' + citation.supports;
    document.getElementById('screening-handoff-citation-verify').textContent = labels.verify + ' · ' + citation.verify;
  }
  const mandatePanel = document.getElementById('mandate-handoff');
  mandatePanel.hidden = !intakeMandate;
  if (!intakeMandate) return;
  const canPrepare = assessBuyerFit(intakeMandate,intakeCandidate).status === 'review';
  const chapterApproved = canInvite() && assessmentChapter.value === intakeCandidate.summary.chapterId;
  const canBind = Boolean(proposalRequirements(intakeMandate));
  document.getElementById('mandate-summary').textContent = [intakeMandate.buyer,t(...buyerMarkets[intakeMandate.market]),intakeMandate.audience,intakeMandate.constraints].filter(Boolean).join(' · ');
  const prepare = document.getElementById('mandate-prepare');
  prepare.textContent = canBind ? t('按本次需求准备英文简报','Prepare an English brief for this request') : t('前往采购提案','Open acquisition proposal');
  prepare.disabled = !canPrepare || !chapterApproved;
  document.getElementById('mandate-next').textContent = !canPrepare
    ? t('请先在采购选稿页复核未满足的要求。','Review the outstanding conditions on the buyer desk.')
    : !chapterApproved ? t('本章获编辑推荐试改后可准备内部简报。','Complete a pilot recommendation for this chapter to prepare the internal brief.')
      : canBind ? '' : proposalNextStep(intakeMandate);
}
async function openIntakeReview(id, chapterId, range, candidate, {selection,mandate} = {}) {
  const project = await projects.openForReview(id);
  if (!project) return false;
  const index = currentReport.chapters.findIndex(chapter => chapter.id === chapterId);
  const chapter = currentReport.chapters[index];
  if (selection) {
    if (!chapter || story.value.slice(range.start,range.end) !== range.excerpt || project.text !== story.value) return false;
    return cooperation.openSelection(index,selection);
  }
  location.hash = 'workbench';
  await new Promise(resolve => requestAnimationFrame(resolve));
  if (!chapter || !sourceSpan(range) || range.start < chapter.start || range.end > chapter.end) {
    switchReviewView(false);
    return true;
  }
  intakeCandidate = candidate;
  intakeMandate = mandate;
  showIntakeHandoff();
  switchReviewView(true);
  selectChapter(index);
  locate(range);
  return true;
}
setupScreening((id,chapterId,range,candidate,selection) => openIntakeReview(id,chapterId,range,candidate,{selection}));
setupSceneAdoption(async (id,source,vote,verify) => {
  if (!await verify()) return false;
  const project = await projects.openForReview(id);
  if (!project || project.text !== source.text || !await verify()) return false;
  if (story.value !== source.text || projects.sourceProjectId() !== id) return false;
  const index = currentReport?.chapters.findIndex(chapter => chapter.id === vote.chapterId);
  return cooperation.openBallot(index,{projectId:id,...vote});
});
setupBuyerDesk((candidate,brief) => openIntakeReview(candidate.projectId,candidate.summary.chapterId,candidate.summary,candidate,{mandate:brief}));
document.getElementById('mandate-prepare').onclick = async () => {
  const brief = intakeMandate;
  const candidate = intakeCandidate;
  if (!brief || !candidate) return;
  const state = document.getElementById('mandate-next');
  try {
    const savedBrief = (await listBuyerBriefs()).find(row => row.id === brief.id);
    const savedCandidate = (await listScreeningCandidates()).find(row => row.projectId === candidate.projectId);
    if (intakeCandidate !== candidate || intakeMandate !== brief || location.hash !== '#workbench') return;
    if (savedBrief?.revision !== brief.revision || savedCandidate?.revision !== candidate.revision) {
      state.textContent = t('采购需求或稿源已变更，请从海外采购选稿页重新核对。','The request or supply record changed. Reopen the selection on the buyer desk.');
      return;
    }
    if (!canInvite() || assessmentChapter.value !== candidate.summary.chapterId || assessBuyerFit(savedBrief,savedCandidate).status !== 'review') return;
    const index = currentReport.chapters.findIndex(c => c.id === candidate.summary.chapterId);
    if (!proposalRequirements(savedBrief)) {
      cooperation.recommendChapter(index,Object.hasOwn(internationalFormats,savedBrief.format) ? savedBrief.format : undefined);
      return;
    }
    const ok = cooperation.prepareBuyerBrief(index,savedBrief,{start:candidate.summary.start,end:candidate.summary.end});
    if (!ok) state.textContent = t('当前原文与选段无法对应，请重新选稿。','Reopen the selection to verify the source passage.');
  } catch {
    state.textContent = t('暂时无法核对已存需求，请重试。','Could not verify the saved request. Please retry.');
  }
};
document.getElementById('screening-assess').onclick = () => {
  if (!intakeCandidate || !currentReport) return;
  switchReviewView(false);
  assessmentDetails.open = true;
  if (!assessmentChapter.value) {
    assessmentChapter.value = currentReport.chapters[chapterIndex]?.id || '';
    updateAssessment();
  }
  assessmentDecision.focus();
};
document.addEventListener('desk:language', showIntakeHandoff);

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function formatValue(value, unit = '') {
  return Number.isFinite(value) ? `${numberFormat.format(value)}${unit}` : '—';
}

function showCount() {
  storyCount.textContent = formatValue(story.value.length) + t(' / 300,000 字符', ' / 300,000 characters');
}

function updateIntake() {
  const ready = story.value.trim().length > 0;
  editor.dataset.intake = ready ? 'ready' : 'empty';
  intakeState.textContent = ready ? '稿件就绪' : '待导入';
}

function assessmentChapterEntry() {
  return currentReport?.chapters.find(chapter => chapter.id === assessmentChapter.value);
}

function canInvite() {
  return assessmentDecision.value === 'pilot' && assessmentReason.value.trim() && assessmentChapterEntry();
}

function showAssessment(loadFields = false) {
  const draft = chapterNotes.get(null)?.assessment;
  if (loadFields) {
    assessmentDecision.value = draft?.decision || '';
    assessmentChapter.value = draft?.chapterId || '';
    assessmentReason.value = draft?.reason || '';
    assessmentRisk.value = draft?.uncertainty || '';
  }
  const chapter = assessmentChapterEntry();
  const item = chapter?.plot?.[0];
  const preview = document.querySelector('#assessment-excerpt');
  preview.textContent = item?.text || '';
  preview.hidden = !item?.text;
  assessmentLocate.disabled = !chapter;
  const complete = !!(draft?.decision && draft.reason.trim() && chapter);
  document.querySelector('#assessment-state').textContent = complete ? assessmentLabels[draft.decision] : draft ? '初评草稿' : '待人工审阅';
  const service = {
    pilot: '先和作者确认保留的情节及试改范围，再做单场剧本和小样验证。取得分享许可后，可整理平台或制作方送审材料。',
    revise: '先补齐原文依据或验证条件，再复审。',
    hold: '记录暂缓依据，留待复审。',
  }[draft?.decision] || '';
  document.querySelector('#assessment-next').hidden = !service;
  document.querySelector('#assessment-service').textContent = service;
  assessmentInvite.hidden = !canInvite();
  showIntakeHandoff();
}

function updateAssessment() {
  const assessment = {decision:assessmentDecision.value,chapterId:assessmentChapter.value,
    reason:assessmentReason.value.trim(),uncertainty:assessmentRisk.value.trim()};
  const overall = { ...chapterNotes.get(null) };
  if (Object.values(assessment).some(Boolean)) overall.assessment = assessment;
  else delete overall.assessment;
  if (overall.assessment || overall.direction) chapterNotes.set(null, overall);
  else chapterNotes.delete(null);
  syncReviewProtection();
  showAssessment();
  cooperation.sync();
}

function setReportState(state, label) {
  reportState.dataset.state = state;
  reportState.textContent = label;
}

function warnBeforeLeaving(event) {
  event.preventDefault();
  event.returnValue = '';
}

function syncReviewProtection() {
  const hasNotes = chapterNotes.size > 0 || cooperation.isDirty() || Boolean(adaptationSpec.snapshot());
  reviewTransfer.update(chapterNotes.size);
  story.readOnly = hasNotes;
  editReviewedStory.hidden = !hasNotes;
  if (hasNotes) {
    window.addEventListener('beforeunload', warnBeforeLeaving);
    storyStatus.textContent = '原文已锁定，保留当前审阅记录。';
  } else {
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    storyStatus.textContent = localAnalysisStatus;
  }
}

function confirmReviewReset(action) {
  return (!chapterNotes.size && !cooperation.isDirty() && !adaptationSpec.snapshot()) || window.confirm(`${action}后会清除当前稿件的审阅记录和合作草稿。可先取消并导出材料。继续吗？`);
}

function invalidateReport() {
  intakeCandidate = undefined;
  intakeMandate = undefined;
  showIntakeHandoff();
  clearPracticeSelection();
  reviewTransfer.reset();
  adaptationSpec.reset();
  assessmentDetails.open = false;
  document.getElementById('structure-details').open = false;
  cooperation.clear();
  document.querySelector('#report-cooperate').hidden = true;
  activeRequest?.abort();
  activeRequest = undefined;
  analyze.disabled = false;
  story.setCustomValidity('');
  storyStatus.dataset.state = '';
  showCount();
  updateIntake();
  storyCount.dataset.state = story.value.length > maxManuscriptLength ? 'error' : '';
  evidence.hidden = true;
  reportResearch.hidden = true;
  reviewExport.hidden = true;
  chapterNotes.clear();
  chapterDeepReview?.refresh();
  updateDirectionSelection();
  syncReviewProtection();
  reviewTools.hidden = true;
  chapterContent.hidden = true;
  reportContent.hidden = true;
  reportEmpty.hidden = false;
  evaluationPanel?.destroy();
  evaluationPanel = undefined;

  if (currentReport || reportState.dataset.state === 'stale') {
    currentReport = undefined;
    reportEmpty.textContent = '原文已修改，重新诊断可生成当前版本的报告。';
    setReportState('stale', '原文已修改');
  } else {
    reportEmpty.textContent = '导入稿件或粘贴正文，开始分析。';
    setReportState('idle', '等待分析');
  }
  projects.sourceChanged();
}

function sourceSpan(source) {
  const start = source?.start;
  const end = source?.end ?? (start + (source?.text?.length ?? 0));
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > story.value.length) return null;
  return { start, end };
}

function scrollSourceTo(start, context = 0) {
  // Measure wrapped lines so an offset can be shown without moving the page or focus.
  const marker = element('span', '\u200b');
  scrollMirror.style.width = `${story.clientWidth}px`;
  scrollMirror.replaceChildren(story.value.slice(0, start), marker);
  story.scrollTop = Math.max(0, marker.offsetTop - context);
  scrollMirror.replaceChildren();
}

function locate(source) {
  const span = sourceSpan(source);
  if (!currentReport || !span) return;
  const { start, end } = span;
  selectedSegment = Number.isFinite(source.progress) ? source : undefined;
  const excerptEnd = Math.min(start + 420, end);
  evidenceText.textContent = story.value.slice(start, excerptEnd) + (excerptEnd < end ? '…' : '');
  evidence.hidden = false;
  story.focus({ preventScroll: true });
  story.setSelectionRange(start, end);
  updateDirectionSelection();
  story.scrollIntoView({ block: 'nearest' });
  scrollSourceTo(start, story.clientHeight / 3);
  for (const button of document.querySelectorAll('#report [data-segment]')) {
    button.setAttribute('aria-pressed', String(button.dataset.segment === `${start}:${end}`));
  }
  drawChart();
}

function sourceButton(label, source) {
  const button = element('button', label);
  button.type = 'button';
  button.className = 'source-button';
  const span = sourceSpan(source);
  if (span) button.dataset.segment = `${span.start}:${span.end}`;
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => locate(source));
  return button;
}

function updateDirectionSelection() {
  directionSelection.disabled = !story.value.slice(story.selectionStart, story.selectionEnd).trim();
}

function openDirection(origin, { text, label, start = 0, chapterId = null }) {
  directionPanel.open({ origin, text, label, chapterId, sourceStart: start, sourceEnd: start + text.length, adopted: chapterNotes.get(chapterId)?.direction });
}

function showSavedDirection(nodeId, chapterId) {
  const saved = document.querySelector(`#${nodeId}`);
  const direction = chapterNotes.get(chapterId)?.direction;
  saved.hidden = !direction;
  saved.textContent = direction ? `已采用 · ${direction.label}` : '';
}

function saveDirection(chapterId, direction) {
  const note = { ...chapterNotes.get(chapterId), direction };
  if (direction || note.assessment || note.verdict || note.text?.trim() || note.annotations?.length || note.modelReview) chapterNotes.set(chapterId, note);
  else chapterNotes.delete(chapterId);
  syncReviewProtection();
  showSavedDirection('direction-overview-saved', null);
  const chapter = currentReport?.chapters[chapterIndex];
  if (chapter) showSavedDirection('direction-chapter-saved', chapter.id);
}

function updateDocumentTitle() {
  document.querySelector('#review-document').textContent = manuscriptTitle.value.trim() || '未命名稿件';
}

function filterChapterDirectory() {
  const query = chapterSearch.value.trim().toLocaleLowerCase();
  directoryIndices = currentReport.chapters.flatMap((c, i) =>
    !query || String(i + 1) === query || c.title.toLocaleLowerCase().includes(query) ? [i] : []);
  const active = directoryIndices.indexOf(chapterIndex);
  chapterPage = !query && active >= 0 ? Math.floor(active / chapterPageSize) : 0;
  const status = document.querySelector('#chapter-search-status');
  status.hidden = !query;
  status.textContent = directoryIndices.length ? `匹配 ${directoryIndices.length} 项` : '未找到匹配章节';
  renderChapterDirectory();
}

function showChapterProgress() {
  const count = [...chapterNotes.values()].filter(note => note.verdict).length;
  document.querySelector('#chapter-progress').textContent = t('已定结论 ', 'Decided ') + count + ' / ' + currentReport.chapters.length;
}

function renderChapterDirectory() {
  const chapters = currentReport.chapters;
  const pageCount = Math.ceil(directoryIndices.length / chapterPageSize);
  const firstIndex = chapterPage * chapterPageSize;
  const rows = directoryIndices.slice(firstIndex, firstIndex + chapterPageSize).map(index => {
    const chapter = chapters[index];
    const item = element('li', '');
    const button = element('button', '');
    const score = element('span', formatValue(chapter.score));
    const caption = element('span', chapter.title);
    const marker = element('small', verdictLabels[chapterNotes.get(chapter.id)?.verdict] || '');
    button.type = 'button';
    button.dataset.chapter = String(index);
    button.setAttribute('aria-current', String(index === chapterIndex));
    score.className = 'chapter-directory-score';
    marker.className = 'chapter-verdict-marker';
    marker.hidden = !marker.textContent;
    caption.append(marker);
    button.append(caption, score);
    button.addEventListener('click', () => {
      selectChapter(index, true);
      if (window.matchMedia('(max-width: 680px)').matches) {
        chapterDirectory.closest('details').open = false;
        chapterTitle.focus({ preventScroll: true });
        chapterTitle.scrollIntoView({ block: 'start' });
      }
    });
    item.append(button);
    return item;
  });
  chapterDirectory.replaceChildren(...rows);
  chapterDirectory.scrollTop = 0;
  chapterPagePrev.disabled = chapterPage === 0;
  chapterPageNext.disabled = chapterPage >= pageCount - 1;
  document.querySelector('#chapter-page-count').textContent = `${chapterPage + 1} / ${pageCount}`;
  document.querySelector('#chapter-pager').hidden = pageCount <= 1;
}


let chapterDeepReview;
const findingStatusLabels = {accepted:'接受', revised:'修改', rejected:'驳回'};
function addFindingReview(row, entry, span, chapter, key) {
  const title = entry.label || entry.title || '';
  const judgment = entry.text || entry.detail || '';
  const saved = chapterNotes.get(chapter.id)?.annotations?.find(a => a.key === key && a.start === span.start && a.end === span.end && a.title === title && a.judgment === judgment);
  const excerpt = element('blockquote', story.value.slice(span.start, Math.min(span.end, span.start + 240)) + (span.end - span.start > 240 ? '…' : ''));
  excerpt.className = 'finding-source'; excerpt.setAttribute('translate', 'no');
  row.append(excerpt);
  const meta = element('small', (entry.modelSource ? t('模型建议 · 原文字符 ', 'Model suggestion · source characters ') : t('规则初筛 · 原文字符 ', 'Rule-based finding · source characters ')) + `${span.start + 1}–${span.end}`);
  row.append(meta);
  const details = element('details',''); details.className='finding-review'; details.open=Boolean(saved);
  const summary = element('summary', '');
  const statusLabels = {accepted:t('接受','Accept'),revised:t('修改','Revise'),rejected:t('驳回','Reject')};
  const status = element('select',''); status.setAttribute('aria-label',t('处理这条分析','Review this finding'));
  for(const [value,label] of [['',t('待复核','Unreviewed')],...Object.entries(statusLabels)]) {const option=element('option',label);option.value=value;status.append(option);}
  status.value=saved?.status || '';
  const comment=element('textarea','');comment.maxLength=800;comment.rows=3;comment.value=saved?.comment || '';comment.setAttribute('aria-label',t('修订意见与理由','Revision and reasoning'));comment.placeholder=t('写下你的判断、具体改法或驳回原因。','Record your reasoning, specific revision or reason for rejection.');
  const feedback=element('p','');feedback.className='field-status';feedback.setAttribute('role','status');
  const caption=()=>{summary.textContent=t('编辑复核 · ','Editorial review · ')+(statusLabels[status.value] || t('待复核','Unreviewed'));};
  const save=()=>{
    const note={...chapterNotes.get(chapter.id)};
    const annotations=(note.annotations || []).filter(a=>a.key!==key);
    if(status.value || comment.value.trim()) annotations.push({key,start:span.start,end:span.end,title,judgment,status:status.value,comment:comment.value});
    note.annotations=annotations;
    if(annotations.length || note.direction || note.verdict || note.text?.trim() || note.modelReview)chapterNotes.set(chapter.id,note);else chapterNotes.delete(chapter.id);
    syncReviewProtection(); caption(); feedback.textContent=t('已记入当前审阅；保存项目或导出续审文件后可恢复。','Recorded in this review. Save the project or export a review file to retain it.');
  };
  status.addEventListener('change',save);comment.addEventListener('input',save);caption();
  details.append(summary,status,comment,feedback);row.append(details);
}

function renderFindings(listId, emptyId, entries, directionContext = null) {
  const items = entries.map((entry, entryIndex) => {
    const row = element('li', '');
    row.append(element('strong', entry.label || entry.title), element('p', entry.text || entry.detail));
    const span = sourceSpan(entry);
    if (span) {
      const actions = element('div', '');
      actions.className = 'direction-actions';
      actions.append(sourceButton('定位原文', entry));
      if (directionContext) {
        const button = element('button', '此段艺术指导');
        button.type = 'button';
        button.className = 'direction-trigger';
        button.addEventListener('click', () => openDirection(button, {
          text: story.value.slice(span.start, span.end), start: span.start, chapterId: directionContext.id,
          label: `${directionContext.title} · ${entry.label || entry.title}`,
        }));
        actions.append(button);
      }
      row.append(actions);
      if (directionContext) addFindingReview(row, entry, span, directionContext, `${listId}:${entryIndex}`);
    }
    return row;
  });
  document.querySelector(`#${listId}`).replaceChildren(...items);
  document.querySelector(`#${emptyId}`).hidden = items.length > 0;
}

function selectChapter(index, scrollSource = false) {
  const chapter = currentReport?.chapters[index];
  if (!chapter) return;
  chapterIndex = index;
  showPracticeChapter();
  let matchIndex = directoryIndices.indexOf(index);
  if (matchIndex < 0) {
    chapterSearch.value = '';
    filterChapterDirectory();
    matchIndex = index;
  }
  const page = Math.floor(matchIndex / chapterPageSize);
  if (page !== chapterPage || !chapterDirectory.childElementCount) {
    chapterPage = page;
    renderChapterDirectory();
  } else {
    for (const button of chapterDirectory.querySelectorAll('button')) {
      button.setAttribute('aria-current', String(Number(button.dataset.chapter) === index));
    }
  }

  chapterTitle.textContent = chapter.title;
  showChapterMeta(chapter, index);
  document.querySelector('#chapter-score').textContent = Number.isFinite(chapter.score)
    ? `${formatValue(chapter.score)} / 100` : '暂不可评分';
  document.querySelector('#chapter-source').hidden = !sourceSpan(chapter);
  chapterPrev.disabled = index === 0;
  chapterNext.disabled = index + 1 >= currentReport.chapters.length;

  const dimensions = (chapter.dimensions ?? []).map(dimension => {
    const row = element('div', '');
    const value = element('dd', '');
    value.append(element('strong', formatValue(dimension.score)), element('p', dimension.detail));
    row.append(element('dt', dimension.label), value);
    return row;
  });
  document.querySelector('#chapter-dimensions').replaceChildren(...dimensions);
  document.querySelector('#chapter-breakdown').hidden = dimensions.length === 0 || !Number.isFinite(chapter.score);
  renderFindings('chapter-plot', 'chapter-plot-empty', chapter.plot ?? [], chapter);
  const plotNotice = document.querySelector('#chapter-plot-notice');
  plotNotice.textContent = chapter.plotNotice || '';
  plotNotice.hidden = !chapter.plotNotice;
  if (chapter.plotNotice) document.querySelector('#chapter-plot-empty').hidden = true;
  renderFindings('chapter-recommendations', 'chapter-advice-empty', chapter.recommendations ?? [], chapter);
  const note = chapterNotes.get(chapter.id);
  chapterVerdict.value = note?.verdict || '';
  chapterNote.value = note?.text || '';
  showSavedDirection('direction-chapter-saved', chapter.id);
  chapterDeepReview?.refresh();
  if (scrollSource && sourceSpan(chapter)) scrollSourceTo(chapter.start, 14);
}

function updateChapterNote() {
  const chapter = currentReport?.chapters[chapterIndex];
  if (!chapter) return;
  const verdict = chapterVerdict.value;
  const text = chapterNote.value;
  const previous = chapterNotes.get(chapter.id) || {};
  const direction = previous.direction;
  if (direction || verdict || text.trim() || previous.annotations?.length || previous.modelReview) chapterNotes.set(chapter.id, { ...previous, verdict, text, direction });
  else chapterNotes.delete(chapter.id);
  syncReviewProtection();
  const marker = chapterDirectory.querySelector(`[data-chapter='${chapterIndex}'] .chapter-verdict-marker`);
  showChapterProgress();
  if (marker) {
    marker.textContent = verdictLabels[verdict] || '';
    marker.hidden = !marker.textContent;
  }
}

function markdownText(value) {
  return String(value ?? '').replace(/\s+/gu, ' ').trim().replace(/[\\`*_{}\[\]()<>#+.!|]/gu, '\\$&');
}

function appendSavedDirection(lines, direction) {
  if (!direction) return;
  lines.push('### 采用的艺术方向', '',
    `- 方向：${markdownText(direction.label)}`,
    `- 影像参考：${markdownText(direction.reference)}`,
    `- 色板：${markdownText(direction.palette.join('、'))}`,
    `- 取舍：${markdownText(direction.tradeoff)}`, '',
    '镜头提案', '', ...direction.shots.map(shot => `- ${markdownText(shot)}`), '');
}

function showChapterMeta(chapter, index) {
  const kind = {chapter:'Chapter',episode:'Episode',scene:'Scene',section:'Section',prologue:'Prologue',range:'Passage'}[chapter.kind] || 'Chapter';
  document.querySelector('#chapter-meta').textContent = t(chapterKinds[chapter.kind] || '章节', kind) + ' ' + (index + 1) + ' / ' + currentReport.chapters.length
    + ' · ' + formatValue(chapter.characterCount, t(' 字符', ' characters'));
}

function exportReview() {
  if (!currentReport) return;
  const documentTitle = manuscriptTitle.value.trim() || '未命名稿件';
  const { score, genre, summary, modelVersion, chapters } = currentReport;
  const lines = [
    `# ${markdownText(documentTitle)} 审阅单`, '',
    '## 全稿摘要', '',
    `- 题材：${markdownText(genre.label)}`,
    `- 旧规则线索指数（非 v0.2 评估）：${formatValue(score)} / 100`,
    `- 规则版本：${markdownText(modelVersion)}`, '',
    markdownText(summary), '',
  ];
  const assessment = chapterNotes.get(null)?.assessment;
  if (assessment) {
    const basis = chapters.find(chapter => chapter.id === assessment.chapterId);
    const complete = assessment.decision && assessment.reason && basis;
    lines.push('## 全稿改编初评（人工）', '',
      '- 结论：' + (complete ? assessmentLabels[assessment.decision] : '初评草稿'),
      '- 支撑章节：' + (basis ? markdownText(basis.title) : '待选'),
      '- 改编依据：' + (markdownText(assessment.reason) || '待补'),
      '- 仍需验证：' + (markdownText(assessment.uncertainty) || '待补'), '');
  }
  appendSavedDirection(lines, chapterNotes.get(null)?.direction);

  for (const chapter of chapters) {
    const note = chapterNotes.get(chapter.id);
    lines.push(`## ${markdownText(chapter.title)}`, '',
      `- 章节适配分：${Number.isFinite(chapter.score) ? `${formatValue(chapter.score)} / 100` : '暂不可评分'}`,
      `- 人工结论：${verdictLabels[note?.verdict] || '未标记'}`, '',
      '### 评分分项', '');
    if (chapter.dimensions?.length) {
      for (const dimension of chapter.dimensions) {
        lines.push(`- ${markdownText(dimension.label)}：${formatValue(dimension.score)}，${markdownText(dimension.detail)}`);
      }
    } else lines.push('暂无评分分项。');
    lines.push('', '### 情节', '');
    if (chapter.plot?.length) {
      for (const item of chapter.plot) lines.push(`- ${markdownText(item.label)}：${markdownText(item.text)}`);
    } else if (!chapter.plotNotice) lines.push('未识别到可定位的情节线索。');
    if (chapter.plotNotice) lines.push('', markdownText(chapter.plotNotice));
    lines.push('', '### 本章改编建议', '');
    if (chapter.recommendations?.length) {
      for (const suggestion of chapter.recommendations) {
        lines.push(`- ${markdownText(suggestion.title)}：${markdownText(suggestion.detail)}`);
      }
    } else lines.push('本章暂无具体建议。');
    lines.push('', '### 编辑批注', '', markdownText(note?.text) || '未填写。', '');
    if (note?.modelReview) {
      lines.push('### 模型深度审阅（待人工核实）', '', markdownText(note.modelReview.provider), '');
      for (const item of note.modelReview.findings) lines.push(
        `- 原文 ${item.start + 1}–${item.end}：${markdownText(item.quote)}`,
        `- 判断：${markdownText(item.reason)}`,
        `- 改编建议：${markdownText(item.suggestion)}`,
        `- 待核实：${markdownText(item.uncertainty)}`, '');
    }
    if (note?.annotations?.length) {
      lines.push('### 逐条分析复核（人工）', '');
      for (const item of note.annotations) lines.push(
        `- 原分析：${markdownText(item.title)} — ${markdownText(item.judgment)}`,
        `- 原文位置：${item.start + 1}–${item.end}`,
        `- 原文摘录：${markdownText(story.value.slice(item.start, Math.min(item.end, item.start + 240)))}`,
        `- 编辑处理：${findingStatusLabels[item.status] || '待复核'}`,
        `- 编辑意见：${markdownText(item.comment) || '未填写'}`, '');
    }
    appendSavedDirection(lines, note?.direction);
  }

  const fileName = documentTitle.replace(/[<>:"/\\|?*\x00-\x1f]/gu, '_').replace(/[. ]+$/u, '');
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName || '未命名稿件'}-审阅单.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function switchReviewView(chapters) {
  if (!currentReport || (chapters && !currentReport.chapters.length)) return;
  overviewView.setAttribute('aria-pressed', String(!chapters));
  chapterView.setAttribute('aria-pressed', String(chapters));
  chapterContent.hidden = !chapters;
  reportContent.hidden = chapters;
  if (chapters) selectChapter(chapterIndex);
  else drawChart();
}

function setImportStatus(state, label) {
  importStatus.dataset.state = state;
  importStatus.textContent = label;
}

function cancelImport() {
  if (!importPending) return;
  importVersion++;
  importPending = false;
  importAction.disabled = false;
  setImportStatus('', importHelp);
}

async function importManuscript(file) {
  if (!file) return;
  const version = ++importVersion;
  importPending = true;
  importAction.disabled = true;
  setImportStatus('loading', `正在读取 ${file.name}…`);
  try {
    const { readManuscriptFile } = await import('/import-manuscript.js');
    const text = await readManuscriptFile(file);
    if (version !== importVersion) return;
    if (typeof text !== 'string' || !text.trim()) throw new Error('文件没有可读取的正文。');
    if (text.trim().length < story.minLength) throw new Error(t('正文不足 100 字，无法分析。','At least 100 characters are required.'));
    if (text.length > maxManuscriptLength) throw new Error('稿件超过 300,000 字符，请拆分后导入。');
    if (!confirmReviewReset('导入新稿')) {
      setImportStatus('', importHelp);
      return;
    }
    story.value = text;
    manuscriptTitle.value = file.name.replace(/\.[^.]+$/u, '').slice(0, 160);
    samples.value = '';
    activeSampleId = '';
    invalidateReport();
    setImportStatus('ready', `已导入 ${file.name}`);
    await requestDiagnosis(true);
  } catch (error) {
    if (version !== importVersion) return;
    setImportStatus('error', error.message || '暂时无法读取该文件。');
  } finally {
    if (version === importVersion) {
      importPending = false;
      importAction.disabled = false;
    }
  }
}

function renderMetrics({ metrics: values, benchmarks }) {
  const rows = [
    ['每千字钩子', 'hooksPerThousand', ''],
    ['对话占比', 'dialoguePercent', '%'],
    ['首个冲突位置', 'firstConflictPosition', '%'],
    ['最大情绪峰间隔', 'peakGap', '%'],
  ];
  metrics.replaceChildren(...rows.map(([label, key, unit]) => {
    const card = element('div', '');
    card.className = 'metric';
    const description = element('dd', '');
    description.append(element('strong', formatValue(values[key], unit)));
    const reference = formatValue(benchmarks[key], unit);
    if (reference !== '—') description.append(element('small', `类型参照 ${reference}`));
    card.append(element('dt', label), description);
    return card;
  }));
}

function renderHooks(report) {
  const { segments, metrics: { hookCount } } = report;
  const bins = Array.from({ length: heatBinCount }, () => []);
  const links = document.createDocumentFragment();

  for (const segment of segments) {
    if (!segment.hooks.length) continue;
    const index = Math.min(heatBinCount - 1, Math.floor(segment.progress * heatBinCount));
    bins[index].push(segment);
    const labels = segment.hooks.map(hook => hook.label || hookTypes[hook.type]);
    links.append(sourceButton(`${formatValue(segment.progress * 100, '%')} · ${labels.join('、')}`, segment));
  }

  heatStrip.replaceChildren(...bins.map(group => {
    if (!group.length) return element('span', '');
    const count = group.reduce((total, segment) => total + segment.hooks.length, 0);
    const position = Math.round(group[0].progress * 100);
    const button = sourceButton('', group[0]);
    const label = `正文 ${position}% 附近 · ${count} 处钩子`;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.level = String(Math.min(3, count));
    return button;
  }));
  hookLinks.replaceChildren(links);
  document.querySelector('#hook-count').textContent = hookCount + t(' 处钩子',' hooks');
  document.querySelector('#hook-empty').hidden = hookLinks.childElementCount > 0;
}

function renderRecommendations(report) {
  const examples = {
    '写清开篇阻力': '执笔',
    '考虑前移冲突': '一梦如初',
    '保留开篇冲突': '执笔',
    '把高情绪段落变成动作': '千金谋',
    '把只有读者知道的动机拍出来': '千金谋',
    '检查对白的推进作用': '借宁安',
  };
  const segments = new Map(report.segments.map(segment => [segment.id, segment]));
  const items = report.recommendations.map(recommendation => {
    const item = element('li', '');
    const original = segments.get(recommendation.segmentId);
    item.append(element('strong', recommendation.title), element('p', recommendation.detail));
    if (original) item.append(sourceButton('定位原文', original));
    const title = examples[recommendation.title];
    if (title) {
      const link = element('a', '参考《' + title + '》');
      link.className = 'study-jump';
      link.href = '#case-' + title;
      link.addEventListener('click', () => {
        const entry = document.getElementById('case-' + title);
        if (entry) entry.open = true;
      });
      item.append(link);
    }
    return item;
  });
  document.querySelector('#recommendation-list').replaceChildren(...items);
}

function drawChart() {
  if (!currentReport || chart.clientWidth === 0) return;
  const { segments } = currentReport;
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  const scale = window.devicePixelRatio || 1;
  chart.width = Math.round(width * scale);
  chart.height = Math.round(height * scale);
  const context = chart.getContext('2d');
  context.scale(scale, scale);
  const left = 28;
  const right = width - 16;
  const top = 10;
  const bottom = height - 23;
  const x = (fraction) => left + fraction * (right - left);
  const y = (value) => top + (1 - value) * (bottom - top) / 2;
  const theme = getComputedStyle(chart);
  const color = (property) => theme.getPropertyValue(property).trim();
  context.fillStyle = color('--muted');
  context.font = '11px Inter, sans-serif';
  context.textAlign = 'right';
  context.textBaseline = 'middle';

  for (const value of [1, .5, 0, -.5, -1]) {
    context.strokeStyle = color(value === 0 ? '--chart-midline' : '--chart-line');
    context.beginPath();
    context.moveTo(left, y(value));
    context.lineTo(right, y(value));
    context.stroke();
    if (Number.isInteger(value)) context.fillText(String(value), left - 6, y(value));
  }

  context.textAlign = 'center';
  for (const progress of [0, .25, .5, .75, 1]) {
    context.fillText(`${progress * 100}%`, x(progress), bottom + 13);
  }

  if (selectedSegment) {
    const selectedX = x(selectedSegment.progress);
    context.strokeStyle = color('--ink');
    context.beginPath();
    context.moveTo(selectedX, top);
    context.lineTo(selectedX, bottom);
    context.stroke();
  }

  for (const [key, property, dash] of [['emotion', '--ink', []], ['intensity', '--chart-intensity', [5, 4]]]) {
    context.strokeStyle = color(property);
    context.fillStyle = color(property);
    context.lineWidth = 2;
    context.setLineDash(dash);
    context.beginPath();
    for (const [index, segment] of segments.entries()) {
      const plot = index === 0 ? 'moveTo' : 'lineTo';
      context[plot](x(segment.progress), y(segment[key]));
    }
    context.stroke();
    for (const segment of segments) {
      context.beginPath();
      context.arc(x(segment.progress), y(segment[key]), 2, 0, Math.PI * 2);
      context.fill();
    }
  }
}

function renderReport(report) {
  const characterCount = report.metrics.characterCount;
  let characterOffset = 0;
  const segments = report.segments.map(segment => {
    const progress = characterOffset / characterCount;
    characterOffset += [...segment.text.replace(/\s/gu, '')].length;
    return { ...segment, progress };
  });
  const chapters = report.chapters ?? [];
  currentReport = { ...report, segments, chapters };
  adaptationSpec.update(currentReport);
  selectedSegment = undefined;
  chapterIndex = 0;
  chapterPage = 0;
  chapterDirectory.replaceChildren();
  chapterSearch.value = '';
  filterChapterDirectory();
  showChapterProgress();
  const { score, genre } = report;
  document.querySelector('#score').textContent = formatValue(score);
  document.querySelector('#score-meter').value = score;
  const band = document.querySelector('#score-band');
  if (score >= 75) {
    band.dataset.band = 'high';
    band.textContent = '结构线索较强';
  } else if (score >= 55) {
    band.dataset.band = 'middle';
    band.textContent = '可复核结构线索';
  } else {
    band.dataset.band = 'low';
    band.textContent = '结构线索较弱';
  }

  showReportCaption(report);
  const researchTopic = new URLSearchParams({ topic: `${genre.label}题材短剧改编` });
  reportResearch.href = `/agent?${researchTopic}`;
  reportResearch.hidden = false;
  renderMetrics(report);
  renderHooks(currentReport);
  renderRecommendations(currentReport);
  reportEmpty.hidden = true;
  chapterView.disabled = chapters.length === 0;
  document.querySelector('#chapter-count').textContent = formatValue(chapters.length);
  updateDocumentTitle();
  assessmentChapter.replaceChildren(new Option('选择章节', ''), ...chapters.map(chapter => new Option(chapter.title,chapter.id)));
  showAssessment(true);
  renderEvaluationPanel();
  showSavedDirection('direction-overview-saved', null);
  reviewTools.hidden = false;
  const picks = document.getElementById('scene-picks');
  picks.replaceChildren();
  for (const [index, chapter] of chapters.slice(0, 3).entries()) {
    const button = element('button', '');
    button.type = 'button';
    const clue = chapter.plot?.find(item => Number.isInteger(item.start) && item.end > item.start);
    const label = element('strong', chapter.title);
    const sample = clue && story.value.slice(clue.start, clue.end).trim();
    const description = element('small', sample || (chapter.characterCount + ' 字符'));
    const arrow = element('span', '›');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(label, description, arrow);
    button.onclick = () => {
      chapterIndex = index;
      switchReviewView(true);
      chapterTitle.focus();
    };
    picks.append(button);
  }
  if (chapters.length > 3) {
    const all = element('button', t('查看全部 ' + chapters.length + ' 章','All ' + chapters.length + ' chapters'));
    all.type = 'button';
    all.className = 'all-chapters';
    all.onclick = () => { switchReviewView(true); chapterSearch.focus(); };
    picks.append(all);
  }
  reviewExport.hidden = false;
  syncReviewProtection();
  setReportState('success', '分析完成');
  document.getElementById('review-files').hidden = false;
  switchReviewView(false);
  cooperation.sync();
  projects.update();
  document.querySelector('#report-cooperate').hidden = !chapters.length;
  document.dispatchEvent(new Event('development:report'));
}

function showReportCaption(report) {
  const {genre, modelVersion, summary, chapters, metrics} = report;
  const genreName = {悬疑:'Suspense',逆袭:'Comeback',甜宠:'Romance',现实:'Realism'}[genre.label] || genre.label;
  document.querySelector('#genre').textContent = t('题材 · ' + genre.label, 'Genre · ' + genreName);
  document.querySelector('#confidence').textContent = t('规则匹配 ', 'Rule match ') + formatValue(genre.confidence * 100, '%');
  const conflict = metrics.firstConflictPosition === null ? 'No clear conflict was flagged.' : 'First conflict at about ' + metrics.firstConflictPosition + '% of the manuscript.';
  document.querySelector('#summary-text').textContent = t(summary, metrics.hookCount + ' pacing clues. ' + conflict + ' Use this score for editorial triage.');
  document.querySelector('#calibration').textContent = t(
    '规则初筛 ' + modelVersion + ' · 分档尚未用播出表现校准。', 'Rule-based screen ' + modelVersion + ' · No release-performance calibration yet.');
  document.querySelector('#chapter-directory-count').textContent = formatValue(chapters.length) + t(' 段', ' chapters');
}

async function fetchStoryReport(text, signal) {
  const response = await siteFetch('/api/story/analyze', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text}), signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || '分析暂时无法完成。');
  return data;
}

async function requestDiagnosis(navigate) {
  const text = story.value;
  if (text.trim().length < story.minLength || text.length > maxManuscriptLength) {
    story.setCustomValidity('请输入 100 到 300,000 字符的故事正文。');
    story.reportValidity();
    return;
  }

  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  analyze.disabled = true;
  storyStatus.dataset.state = '';
  storyStatus.textContent = localAnalysisStatus;
  reportEmpty.textContent = '正在分析原文…';
  setReportState('loading', '正在分析');
  try {
    const data = await fetchStoryReport(text, request.signal);
    if (activeRequest !== request) return;
    renderReport(data);
    if (navigate && window.matchMedia('(max-width: 680px)').matches) {
      document.querySelector('#report-title').focus();
    }
  } catch (error) {
    if (activeRequest !== request) return;
    storyStatus.dataset.state = 'error';
    storyStatus.textContent = error.message || '分析暂时无法完成。';
    reportEmpty.textContent = '重新诊断可再次尝试。';
    setReportState('error', '分析失败');
  } finally {
    if (activeRequest === request) {
      activeRequest = undefined;
      analyze.disabled = false;
    }
  }
}

async function loadSamples() {
  try {
    const response = await siteFetch('/api/story/samples');
    if (!response.ok) throw new Error();
    const data = await response.json();
    sampleText = new Map(data.samples.map(sample => [sample.id, sample]));
    if (sampleText.has(templateSampleId)) templateSample.disabled = false;
    else document.querySelector('#template-sample-status').textContent = '原创样稿暂时无法加载。';
    for (const sample of data.samples) {
      const option = element('option', sample.title);
      option.value = sample.id;
      samples.append(option);
    }
    samples.value = activeSampleId;
  } catch {
    samples.disabled = true;
    sampleStatus.hidden = false;
    sampleStatus.textContent = '原创样稿暂时无法加载。';
    document.querySelector('#template-sample-status').textContent = '原创样稿暂时无法加载。';
  }
}

function setSample(sample) {
  cancelImport();
  setImportStatus('', importHelp);
  activeSampleId = samples.value = sample.id;
  projectSampleText = '';
  story.value = sample.text;
  manuscriptTitle.value = sample.title;
  invalidateReport();
  samples.closest('details').open = false;
}

function loadSample(id) {
  const sample = sampleText.get(id);
  if (!sample || !confirmReviewReset('切换样稿')) return false;
  setSample(sample);
  requestDiagnosis(true);
  return true;
}

function confirmSampleReplacement() {
  if (story.value.trim() && !chapterNotes.size && !cooperation.isDirty() && !adaptationSpec.snapshot()) {
    return window.confirm(t('当前编辑区已有稿件。要换成示例稿件吗？','Replace the current manuscript with the example?'));
  }
  return confirmReviewReset('切换样稿');
}

samples.addEventListener('change', () => {
  if (!loadSample(samples.value)) samples.value = activeSampleId;
});
templateSample.onclick = () => {
  if (activeSampleId !== templateSampleId) {
    if (story.value.trim() && !chapterNotes.size && !cooperation.isDirty() && !adaptationSpec.snapshot()
      && !window.confirm(t('当前编辑区已有稿件。要换成示例稿件吗？','Replace the current manuscript with the example?'))) return;
    if (!loadSample(templateSampleId)) return;
  } else if (!currentReport) requestDiagnosis(true);
  location.hash = 'workbench';
};

story.addEventListener('input', () => {
  cancelImport();
  samples.value = '';
  activeSampleId = '';
  invalidateReport();
});
story.addEventListener('select', updateDirectionSelection);

editReviewedStory.addEventListener('click', () => {
  if (!confirmReviewReset('修改原文')) return;
  story.readOnly = false;
  editReviewedStory.hidden = true;
  storyStatus.textContent = '修改正文后将清除当前审阅记录。';
  story.focus();
});

manuscriptTitle.addEventListener('input', updateDocumentTitle);
importAction.addEventListener('click', () => filePicker.click());
filePicker.addEventListener('change', () => {
  const file = filePicker.files[0];
  filePicker.value = '';
  importManuscript(file);
});

editor.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  editor.dataset.drop = 'active';
  event.dataTransfer.dropEffect = 'copy';
});

editor.addEventListener('dragleave', event => {
  if (!editor.contains(event.relatedTarget)) editor.dataset.drop = '';
});

editor.addEventListener('drop', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  editor.dataset.drop = '';
  const files = event.dataTransfer.files;
  if (files.length !== 1) {
    cancelImport();
    setImportStatus('error', '每次导入一份稿件。');
    return;
  }
  importManuscript(files[0]);
});

form.addEventListener('submit', event => {
  event.preventDefault();
  requestDiagnosis(true);
});

document.getElementById('structure-details').addEventListener('toggle', event => {
  if (event.target.open) drawChart();
});
document.getElementById('chapter-propose').onclick = () => cooperation.recommendChapter(chapterIndex, adaptationSpec.snapshot()?.medium);
document.getElementById('report-cooperate').onclick = event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  cooperation.recommendChapter(chapterIndex, adaptationSpec.snapshot()?.medium);
};
for (const field of [assessmentDecision, assessmentChapter, assessmentReason, assessmentRisk]) field.addEventListener('input', updateAssessment);
assessmentLocate.onclick = () => {
  const chapter = assessmentChapterEntry();
  if (chapter) locate(chapter.plot?.[0] || chapter);
};
assessmentInvite.onclick = () => {
  const chapter = canInvite();
  if (chapter) cooperation.inviteAuthor(currentReport.chapters.indexOf(chapter));
};
const openSceneDialog = createSceneDialog();
document.getElementById('chapter-develop').onclick = () => {
  const chapter = currentReport?.chapters[chapterIndex];
  if (chapter) openSceneDialog({text:story.value, chapter, number:chapterIndex + 1, selection:[story.selectionStart,story.selectionEnd]});
};
document.addEventListener('reference:open', event => {
  const {title, text} = event.detail || {};
  if (typeof title !== 'string' || typeof text !== 'string' || text.trim().length < 100 || text.length > maxManuscriptLength) return;
  if (!confirmReviewReset('从书架打开新稿')) return;
  cancelImport();
  samples.value = activeSampleId = '';
  story.value = text;
  manuscriptTitle.value = title.slice(0, 160);
  invalidateReport();
  setImportStatus('ready', '已从原著书架导入');
  location.hash = 'workbench';
  requestDiagnosis(false);
});

overviewView.addEventListener('click', () => switchReviewView(false));
chapterView.addEventListener('click', () => switchReviewView(true));
reviewExport.addEventListener('click', exportReview);
chapterVerdict.addEventListener('change', updateChapterNote);
chapterNote.addEventListener('input', updateChapterNote);
chapterPrev.addEventListener('click', () => selectChapter(chapterIndex - 1, true));
chapterNext.addEventListener('click', () => selectChapter(chapterIndex + 1, true));
chapterPagePrev.addEventListener('click', () => {
  chapterPage--;
  renderChapterDirectory();
});
chapterSearch.addEventListener('input', () => { if (currentReport) filterChapterDirectory(); });
chapterPageNext.addEventListener('click', () => {
  chapterPage++;
  renderChapterDirectory();
});
document.querySelector('#chapter-source').addEventListener('click', () => locate(currentReport?.chapters[chapterIndex]));

directionSelection.addEventListener('click', () => {
  const start = story.selectionStart;
  const end = story.selectionEnd;
  const chapter = currentReport?.chapters.find(part => start >= part.start && end <= part.end);
  openDirection(directionSelection, {
    text: story.value.slice(start, end), start, label: chapter ? `${chapter.title} · 原文选段` : '原文选段',
    chapterId: chapter?.id,
  });
});

directionOverview.addEventListener('click', () => openDirection(directionOverview, {
  text: story.value, label: `${manuscriptTitle.value.trim() || '未命名稿件'} · 全稿`,
}));

directionChapter.addEventListener('click', () => {
  const chapter = currentReport?.chapters[chapterIndex];
  if (!chapter) return;
  openDirection(directionChapter, {
    text: story.value.slice(chapter.start, chapter.end), start: chapter.start, chapterId: chapter.id, label: chapter.title,
  });
});

new ResizeObserver(drawChart).observe(chart);
document.addEventListener('desk:appearance', drawChart);
document.addEventListener('desk:language', () => {
  showCount();
  if (!currentReport) return;
  renderEvaluationPanel();
  showReportCaption(currentReport);
  showChapterProgress();
  const chapter = currentReport.chapters[chapterIndex];
  if (chapter) showChapterMeta(chapter, chapterIndex);
  const all = document.querySelector('.all-chapters');
  if (all) all.textContent = t('查看全部 ' + currentReport.chapters.length + ' 章', 'All ' + currentReport.chapters.length + ' chapters');
  document.querySelector('#hook-count').textContent = currentReport.metrics.hookCount + t(' 处钩子',' hooks');
});
loadSamples();
updateIntake();
syncPracticeRoute();

initTaskTemplates({
  openInternational: () => {
    if (!currentReport?.chapters[chapterIndex]) return;
    cooperation.recommendChapter(chapterIndex, adaptationSpec.snapshot()?.medium);
    const panel = document.getElementById('overseas-desk');
    panel.open = true;
    requestAnimationFrame(() => { panel.querySelector('summary')?.focus(); panel.scrollIntoView({block:'start'}); });
  },
  example: () => { templateSample.click(); return location.hash === '#workbench'; },
  ready: () => Boolean(currentReport),
  review: () => { switchReviewView(true); chapterTitle.focus(); },
  analyze: () => requestDiagnosis(true),
});

chapterDeepReview = createChapterReviewPanel({
  context: () => { const chapter=currentReport?.chapters[chapterIndex]; return {text:story.value,chapter,review:chapter && chapterNotes.get(chapter.id)?.modelReview}; },
  save(review) { const chapter=currentReport?.chapters[chapterIndex];if(!chapter)return;chapterNotes.set(chapter.id,{...chapterNotes.get(chapter.id),modelReview:review});syncReviewProtection();selectChapter(chapterIndex); },
  renderFindings(list,review) {
    const labels={strength:t('值得保留','Strength'),risk:t('需要处理','Risk'),adaptation:t('建议试改','Adaptation proposal')};
    review.findings.forEach((finding,index)=>{
      const row=element('li','');row.append(element('strong',labels[finding.kind]),element('p',finding.reason));
      row.append(element('p',t('改编建议：','Suggestion: ')+finding.suggestion),element('p',t('待核实：','To verify: ')+finding.uncertainty));
      row.append(sourceButton('定位原文',finding));
      addFindingReview(row,{title:{strength:'值得保留',risk:'需要处理',adaptation:'建议试改'}[finding.kind],detail:finding.reason+'\n'+finding.suggestion+'\n'+finding.uncertainty,modelSource:true},finding,currentReport.chapters[chapterIndex],`model:${review.selectionKey.slice(0,16)}:${index}`);
      list.append(row);
    });
  },
});
