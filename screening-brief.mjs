import { intakeTasks, manuscriptOrigins, manuscriptScopes, planIntakeReview } from './intake-rubric.mjs';

const decisionLabels = {shortlist:['入选复审','Shortlisted for review'], hold:['暂缓推进','On hold']};
const adaptationLabels = {unknown:['待核实','Unverified'], unadapted:['尚未改编','Unadapted'], adapted:['已有改编','Already adapted']};

// Editor citations are saved in the rationale. Only quote offsets that still match the source.
function citedMaterial(reason, source) {
  const evidence = [], cases = [];
  let unmatched = false;
  let prose = reason.replace(/^([^\r\n]+?) \[(\d+),\s*(\d+)\) «([\s\S]*?)»(?=\r?$)/gmu, (_, chapter, start, end, excerpt) => {
    start = Number(start);
    end = Number(end);
    if (excerpt && source.slice(start, end) === excerpt && end === start + excerpt.length) {
      evidence.push({chapter, start, end, excerpt});
    } else { unmatched = true; }
    return '';
  });
  prose = prose.replace(/^(?:案例参照|Case criterion) · (.+?) · (.+?)\s+https?:\/\/[^\s#]+(#editorial-library\/[a-z0-9_-]+)\s*$/gimu, (_, title, criterion, path) => {
    if (!cases.some(existing => existing.path === path)) cases.push({title, criterion, path});
    return '';
  });
  return {prose:prose.trim(), evidence, cases, unmatched};
}

export function buildScreeningBrief(record, source, language = 'zh', pageUrl = '') {
  if (!record || !Object.hasOwn(decisionLabels,record.decision) || !record.reason?.trim()) throw new Error('decision-required');
  if (!source?.trim()) throw new Error('source-unavailable');
  if (record.reason.replace(/\s/gu,'').includes(source.replace(/\s/gu,''))) throw new Error('rationale-contains-manuscript');
  const tr = (zh,en) => language === 'en' ? en : zh;
  const summary = record.summary;
  const material = citedMaterial(record.reason,source);
  const plan = planIntakeReview(summary.rubric,record.scope,summary.genre);
  const task = Object.hasOwn(intakeTasks,record.task) ? record.task : 'vertical-live';
  const taskCheck = summary.rubric?.tasks?.[task]?.[0];
  const selected = material.evidence[0];
  const lead = selected || {chapter:summary.chapterTitle,start:summary.start,end:summary.end,excerpt:summary.excerpt};
  let passage;
  if (lead.excerpt && Number.isSafeInteger(lead.start) && lead.start >= 0 && source.slice(lead.start,lead.end) === lead.excerpt) {
    const excerpt = Array.from(lead.excerpt).slice(0,48).join('');
    passage = {
      label:selected ? tr('编辑所引原句','Passage cited by editor') : tr('规则建议复读处','Passage suggested by cue rules'),
      excerpt, chapter:lead.chapter, start:lead.start, end:lead.start + excerpt.length
    };
  }
  const locator = p => p.chapter + ' [' + p.start + ', ' + p.end + ')';
  const facts = [
    [tr('作品来源','Manuscript source'),tr(...(manuscriptOrigins[record.origin] || manuscriptOrigins.unknown))],
    [tr('来稿范围','Material supplied'),tr(...(manuscriptScopes[record.scope] || manuscriptScopes.unknown))],
    [tr('初审方向','Review format'),tr(...intakeTasks[task])],
    [tr('编辑登记的改编情况','Adaptation history (editor record)'),tr(...(adaptationLabels[record.adaptationStatus] || adaptationLabels.unknown))]
  ];
  for (const item of material.cases) {
    // A local reviewer can always reopen the case. Only publish absolute links for hosted pages.
    try { const url = new URL(item.path,pageUrl); url.search=''; item.link = url.protocol === 'https:' ? url.href : item.path; }
    catch { item.link = item.path; }
  }
  const hold = record.decision === 'hold';
  return {
    title:record.title, decision:tr(...decisionLabels[record.decision]), hold, facts,
    edition:tr('编辑判断 v','Editorial decision v') + record.revision,
    rationale:material.prose || tr('已登记参照材料，尚需编辑补写对本稿的独立判断。','References were recorded. Ask the editor for a manuscript-specific rationale.'),
    passage, locator:passage ? locator(passage) : null,
    otherLocators:material.evidence.slice(1).map(locator), cases:material.cases,
    citationNotice:material.unmatched ? tr('一处或多处手录引文与当前原稿不符，交接前需编辑复核。','One or more manually entered citations do not match the source. Ask the editor to verify them.') : '',
    action:hold ? tr('补证后再议','Reconsider after follow-up') : tr(...plan.title),
    next:hold ? [
      tr('请责编与供稿方核对上面的暂缓理由，约定哪项补充材料足以重新评审。','Ask the editor and submitter which additional evidence would resolve the reason for holding this manuscript.'),
      tr(...plan.reason)
    ] : [tr(...plan.reason),taskCheck && tr(taskCheck.text,taskCheck.en)].filter(Boolean),
    openItems:[
      tr('改编及发行授权待权利人确认，需核对媒介、地区与期限。','Confirm adaptation and distribution rights with the rights holder, including media, territory and term.'),
      tr('授权费与制作预算待询价。安排试拍前请制片核对场景、演员和特效需求。','Licence fee and production budget are unquoted. Have production review locations, cast and effects before scheduling a pilot.')
    ],
    labels:{
      heading:tr('单稿初筛简报','Manuscript screening brief'),rationale:tr('编辑判断依据','Editorial rationale'),
      evidence:tr('回查原稿','Source evidence'),missing:tr('未定位到可核对的原句，请编辑回原稿标注。','No verified passage. Ask the editor to mark the source.'),
      cases:tr('编辑引用的案例','Cases cited by the editor'),next:tr('下一步','Next step'), open:tr('待核事项','Open questions'),
      internal:tr('内部选稿参考','Internal editorial review')
    }
  };
}

export function screeningBriefText(brief) {
  const {labels,passage} = brief;
  const sections = [
    [labels.heading + ' · ' + brief.title,brief.decision + ' · ' + brief.edition + ' · ' + labels.internal],
    brief.facts.map(([label,value])=>label + ' · ' + value),
    [labels.rationale,brief.rationale],
    [labels.evidence,passage ? passage.label + ' · ' + brief.locator : labels.missing,passage && '«' + passage.excerpt + '»',...brief.otherLocators,brief.citationNotice],
    brief.cases.length && [labels.cases,...brief.cases.map(c=>c.title + ' · ' + c.criterion + '\n' + c.link)],
    [labels.next + ' · ' + brief.action,...brief.next],
    [labels.open,...brief.openItems]
  ];
  return sections.filter(Boolean).map(section=>section.filter(Boolean).join('\n')).join('\n\n');
}
