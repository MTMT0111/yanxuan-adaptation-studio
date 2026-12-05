import { buildIntakeRubric, intakeRubricVersion, intakeTasks, manuscriptOrigins, manuscriptScopes, planIntakeReview } from './intake-rubric.mjs';
import { analyzeManuscript } from './manuscript.mjs';
import { describeZhihuCitation, readZhihuCitation, zhihuCitationLabels, zhihuCitationLines } from './zhihu-citation.mjs';
import { resolveScreeningPairHandoff, scenePairJudgments } from './screening-intake.mjs';

const decisionLabels = {shortlist:['入选复审','Shortlisted for review'], insufficient:['待补材料','Materials requested'], hold:['暂缓推进','On hold']};
const adaptationLabels = {unknown:['待核实','Unverified'], unadapted:['尚未改编','Unadapted'], adapted:['已有改编','Already adapted']};

export function screeningObservationGoal(scope) {
  const goals={
    opening:['找出开篇改变局面的第一个动作，判断是否值得索取后续章节。','Locate the first action that changes the situation and decide whether to request later chapters.'],
    excerpt:['找到选段中具体发生的动作，判断需要前后哪一章才能核对起因或后果。','Identify an action in the excerpt and the adjoining chapter needed to verify its cause or consequence.'],
    complete:['从全稿选一场，核对谁采取行动、谁受影响，以及后果能否在镜头里看见。','Choose a scene from the full manuscript and verify who acts, who is affected and whether the consequence is visible.'],
    installment:['从已交的连载中找一个有结果的行动，标出仍需后续章节回答的问题。','Find an action with a consequence in the supplied instalments and identify what a later chapter must answer.'],
    unknown:['确认这份材料在原作中的位置，再判断该补读哪一段。','Locate this material in the original work before deciding what to read next.']
  };
  return goals[scope] || goals.unknown;
}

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

function sourceRubric(record,source) {
  const rubric=record.summary.rubric;
  return rubric?.version===intakeRubricVersion && rubric.sourceLength===source.length
    ? rubric : buildIntakeRubric(source,analyzeManuscript(source).chapters);
}

export async function buildVerifiedScreeningBrief(record,source,language='zh',pageUrl='') {
  const rubric=sourceRubric(record,source);
  const pairs=await resolveScreeningPairHandoff(record,source,rubric);
  return buildScreeningBrief(record,source,language,pageUrl,rubric,pairs);
}

export function buildScreeningBrief(record, source, language = 'zh', pageUrl = '', verifiedRubric, pairs=[]) {
  if (!record || !Object.hasOwn(decisionLabels,record.decision) || !record.reason?.trim()) throw new Error('decision-required');
  if (!source?.trim()) throw new Error('source-unavailable');
  const requested = record.decision==='insufficient';
  const requestFields=requested ? [record.requestPassage,record.verifyQuestion] : [];
  if(requestFields.some(value=>typeof value!=='string' || !value.trim()))throw new Error('request-required');
  const citation = readZhihuCitation(record.zhihuCitation);
  const citationNotes = citation ? [citation.supports,citation.verify] : [];
  if ([record.reason,...requestFields,...citationNotes].some(value=>value.replace(/\s/gu,'').includes(source.replace(/\s/gu,'')))) throw new Error('rationale-contains-manuscript');
  const tr = (zh,en) => language === 'en' ? en : zh;
  const summary = record.summary;
  const material = citedMaterial(record.reason,source);
  const rubric = verifiedRubric || sourceRubric(record,source);
  const plan = planIntakeReview(rubric,record.scope,summary.genre);
  const task = Object.hasOwn(intakeTasks,record.task) ? record.task : 'vertical-live';
  const taskCheck = rubric.tasks?.[task]?.[0];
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
  if (record.submission?.id) facts.unshift([tr('投稿编号','Submission ID'),record.submission.id]);
  for (const item of material.cases) {
    // A local reviewer can always reopen the case. Only publish absolute links for hosted pages.
    try { const url = new URL(item.path,pageUrl); url.search=''; item.link = url.protocol === 'https:' ? url.href : item.path; }
    catch { item.link = item.path; }
  }
  const hold = record.decision === 'hold';
  const pairedEvidence=pairs.filter(pair=>pair.judgment).map(pair=>({
    judgment:tr(...scenePairJudgments[pair.judgment]),
    passages:pair.passages.map(({chapterTitle,start,end,excerpt},index)=>({
      label:tr(index===0?'先读原文':'再核对原文',index===0?'Read first':'Then verify'),
      locator:locator({chapter:chapterTitle,start,end}),
      excerpt
    }))
  }));
  const request = requested ? [
    [tr('需补读的章段或材料','Passage or material requested'),record.requestPassage.trim()],
    [tr('希望核实的因果','Causal question to verify'),record.verifyQuestion.trim()]
  ] : null;
  const submissionId = record.submission?.id;
  const authorRequestHeading = tr('作者补章请求','Request for additional material');
  return {
    title:record.title, decision:tr(...decisionLabels[record.decision]), hold, facts,
    observation:tr(...screeningObservationGoal(record.scope)),
    edition:tr('编辑判断 v','Editorial decision v') + record.revision,
    rationale:material.prose || tr('已登记参照材料，尚需编辑补写对本稿的独立判断。','References were recorded. Ask the editor for a manuscript-specific rationale.'),
    passage, locator:passage ? locator(passage) : null,
    otherLocators:material.evidence.slice(1).map(locator), cases:material.cases,
    pairedEvidence, pairedFingerprint:record.fingerprint,
    citationNotice:material.unmatched ? tr('一处或多处手录引文与当前原稿不符，交接前需编辑复核。','One or more manually entered citations do not match the source. Ask the editor to verify them.') : '',
    zhihu:citation ? {citation,labels:zhihuCitationLabels(tr),provenance:describeZhihuCitation(citation,tr),lines:zhihuCitationLines(citation,tr)} : null,
    request,
    authorRequest:requested ? {
      heading:authorRequestHeading,
      text:[
        authorRequestHeading + ' · ' + record.title,
        submissionId && tr('投稿编号','Submission ID') + ' · ' + submissionId,
        ...request.map(([label,value]) => label + '\n' + value),
        submissionId ? tr('请将补充材料私下交回编辑，并注明上述投稿编号。','Please return the additional material privately to the editor and include the submission ID above.')
          : tr('请将补充材料私下交回编辑，并注明上述书名。','Please return the additional material privately to the editor and include the manuscript title above.')
      ].filter(Boolean).join('\n\n'),
    } : null,
    action:requested ? tr('收到材料后复核','Review when material arrives') : hold ? tr('补证后再议','Reconsider after follow-up') : tr(...plan.title),
    next:requested ? [tr('责编收到所列材料后，按上述问题回查原文，更新初筛结论。','On receipt, check the requested material against the question above and update the decision.')] : hold ? [
      tr('请责编与供稿方核对上面的暂缓理由，约定哪项补充材料足以重新评审。','Ask the editor and submitter which additional evidence would resolve the reason for holding this manuscript.'),
      tr(...plan.reason)
    ] : [tr(...plan.reason),taskCheck && tr(taskCheck.text,taskCheck.en)].filter(Boolean),
    openItems:requested ? [] : [
      tr('改编及发行授权待权利人确认，需核对媒介、地区与期限。','Confirm adaptation and distribution rights with the rights holder, including media, territory and term.'),
      tr('授权费与制作预算待询价。安排试拍前请制片核对场景、演员和特效需求。','Licence fee and production budget are unquoted. Have production review locations, cast and effects before scheduling a pilot.')
    ],
    labels:{
      heading:requested ? tr('索章简报','Material request brief') : tr('单稿初筛简报','Manuscript screening brief'),
      rationale:tr('编辑判断依据','Editorial rationale'),observation:tr('本次观察目标','Reading objective'),
      evidence:tr('回查原稿','Source evidence'),missing:tr('未定位到可核对的原句，请编辑回原稿标注。','No verified passage. Ask the editor to mark the source.'),
      paired:tr('成对原文与编辑判断','Paired passages and editorial judgments'),
      pairedMissing:tr('第二处原文待补','Second passage still missing'),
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
    [labels.observation,brief.observation],
    [labels.rationale,brief.rationale],
    ...(brief.request || []).map(([label,value])=>[label,value]),
    [labels.evidence,passage ? passage.label + ' · ' + brief.locator : labels.missing,passage && '«' + passage.excerpt + '»',...brief.otherLocators,brief.citationNotice],
    brief.pairedEvidence.length && [labels.paired,'SHA-256 '+brief.pairedFingerprint,
      ...brief.pairedEvidence.flatMap(({judgment,passages})=>[
        judgment,...passages.flatMap(item=>[item.label+' · '+item.locator,'«'+item.excerpt+'»']),
        passages.length===1 && labels.pairedMissing
      ])],
    brief.cases.length && [labels.cases,...brief.cases.map(c=>c.title + ' · ' + c.criterion + '\n' + c.link)],
    brief.zhihu?.lines,
    [labels.next + ' · ' + brief.action,...brief.next],
    brief.openItems.length && [labels.open,...brief.openItems]
  ];
  return sections.filter(Boolean).map(section=>section.filter(Boolean).join('\n')).join('\n\n');
}
