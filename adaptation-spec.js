import { interfaceCopy } from './interface-copy.js';
import { registerCopy, t } from './language.js';

registerCopy({
  '稿件':'Manuscript', '稿件标题':'Manuscript title', '待导入':'No manuscript',
  '稿件就绪':'Manuscript ready', '导入稿件':'Import manuscript',
  'DOCX、TXT、Markdown、Fountain':'DOCX, TXT, Markdown, Fountain',
  '用原创示例体验':'Try an original example', '原创示例':'Original examples', '打开一个示例':'Open an example',
  '导入稿件或粘贴正文，开始分析。':'Import a manuscript or paste text to start analysis.',
  '改编规格':'Adaptation format', '试做方案':'Pilot plan', '暂未确定 · 查看建议':'Undecided · see suggestion',
  '试播场':'Pilot scene', '自定义规格':'Custom format', '采用建议':'Use suggestion',
  '制作形式':'Production format', '单集分钟数':'Minutes per episode', '计划集数':'Planned episodes',
  '从本稿准备提案':'Prepare a pitch',
});

const presets = {
  vertical: { medium:'真人竖屏短剧', minutes:1.5, episodes:24 },
  aigc: { medium:'AIGC 竖屏短剧', minutes:1, episodes:20 },
  animation: { medium:'二维动画短剧', minutes:2, episodes:12 },
  pilot: { medium:'剧集试播场', minutes:3, episodes:1 },
};
const formats = new Set(Object.values(presets).map(plan => plan.medium).concat('电影或短片概念场'));
const longFormats = new Set(['剧集试播场','电影或短片概念场']);
const minuteLimit = medium => longFormats.has(medium) ? 120 : 19.5;

export function validateAdaptationSpec(value) {
  if (!value || typeof value !== 'object') return null;
  const { preset, medium, minutes, episodes } = value;
  if (preset !== 'custom' && !Object.hasOwn(presets, preset)) return null;
  if (!formats.has(medium) || !Number.isFinite(minutes) || minutes < .5 || minutes > minuteLimit(medium)
    || !Number.isInteger(minutes * 2) || !Number.isInteger(episodes) || episodes < 1 || episodes > 200) return null;
  if (preset !== 'custom' && (presets[preset].medium !== medium || presets[preset].minutes !== minutes
    || presets[preset].episodes !== episodes)) return null;
  return { preset, medium, minutes, episodes };
}

const suggestedPreset = {
  mystery: 'vertical', suspense: 'vertical', romance: 'vertical', revenge: 'aigc',
  underdog: 'aigc', reality: 'pilot',
};

export function setupAdaptationSpec(onChange, onPropose) {
  const get = suffix => document.getElementById('spec-' + suffix);
  const preset = get('preset'), medium = get('medium'), minutes = get('minutes'), episodes = get('episodes');
  const output = get('output'), recommendation = get('recommendation');
  let report;

  function snapshot() {
    return validateAdaptationSpec({preset:preset.value, medium:medium.value, minutes:minutes.valueAsNumber, episodes:episodes.valueAsNumber});
  }
  function recommendationKey() {
    if (!report) return 'pilot';
    if (report.metrics?.characterCount < 4000 || report.chapters?.length < 2) return 'pilot';
    return suggestedPreset[report.genre?.id] || 'vertical';
  }
  function runtimeText(plan) {
    const total = new Intl.NumberFormat(t('zh-CN','en')).format(plan.minutes * plan.episodes);
    return t(plan.minutes + ' 分钟 × ' + plan.episodes + ' 集 · 约 ' + total + ' 分钟',
      plan.minutes + ' min × ' + plan.episodes + ' episodes · about ' + total + ' min');
  }
  function render() {
    minutes.max = minuteLimit(medium.value);
    const value = snapshot();
    const choice = presets[recommendationKey()];
    const undecided = !preset.value;
    get('options').hidden = undecided;
    get('advice').hidden = !undecided;
    get('propose').disabled = !value;
    output.textContent = value ? runtimeText(value) : undecided ? '' : t('请填写有效时长和集数。','Check the runtime and episode count.');
    recommendation.textContent = t('试做起点（估算）：' + choice.medium + ' · ', 'Suggested starting point (estimate): ' + interfaceCopy[choice.medium] + ' · ') + runtimeText(choice);
  }
  function apply(key, data) {
    preset.value = key;
    if (data) {
      medium.value = data.medium;
      minutes.value = data.minutes;
      episodes.value = data.episodes;
    } else {
      medium.selectedIndex = 0;
      minutes.value = episodes.value = '';
    }
    render();
  }
  preset.addEventListener('change', () => {
    const choice = preset.value;
    apply(choice, choice === 'custom' ? presets[recommendationKey()] : presets[choice]);
    onChange();
  });
  for (const field of [medium, minutes, episodes]) {
    field.addEventListener('input', () => { preset.value = 'custom'; render(); onChange(); });
  }
  get('apply').addEventListener('click', () => {
    const key = recommendationKey();
    apply(key, presets[key]);
    onChange();
    preset.focus();
  });
  get('propose').addEventListener('click', () => {
    const plan = snapshot();
    if (plan) onPropose(plan);
  });
  document.addEventListener('desk:language', render);
  return {
    update(analysis) { report = analysis; render(); },
    restore(data) { const plan = validateAdaptationSpec(data); apply(plan?.preset || '', plan); },
    reset() { report = undefined; apply('', null); },
    snapshot,
  };
}
