import { readManuscriptFile } from './import-manuscript.js';
import { analyzeManuscript } from './manuscript.mjs';
import { buildIntakeRubric, intakeRubricVersion, intakeTasks, manuscriptOrigins, manuscriptScopes } from './intake-rubric.mjs';
import { addScreenedProject, addScreeningSupplement, getProject, getScreening, readScreenings, revisionConflict, updateScreening } from './project-store.js';
import { readZhihuCitation } from './zhihu-citation.mjs';

export const screeningDecisions = {
  pending:['待初筛','Pending'], shortlist:['入选复审','Shortlisted'],
  insufficient:['待补材料','Materials requested'], hold:['暂缓','On hold']
};
export const requestFieldLimit = 240;
export const scenePairJudgments = {
  confirmed:['确认同场回应','Confirmed response in the same scene'],
  ordinary:['同场普通问答','Ordinary exchange in the same scene'],
  unrelated:['跨场或无关','Different scene or unrelated'],
  missing:['仍缺回应','Response still missing'],
};
export const manualPassageLimit = 480;
export const manualPairLimit = 24;
const automaticPairKey = /^chapter-\d+:\d+:\d+\|chapter-\d+:\d+:\d+$/u;
const manualPairKey = /^manual:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;

export function screeningPairKey(pair) {
  if (pair.key) return pair.key;
  return pair.evidence.map(({chapterId,start,end})=>chapterId+':'+start+':'+end).join('|');
}

function currentPairReview(record) {
  return record.fingerprint && record.pairReview?.fingerprint===record.fingerprint ? record.pairReview : {};
}

export const savedPairJudgments = record => currentPairReview(record).judgments || {};
export const savedManualPairs = record => currentPairReview(record).manualPairs || {};

export function validPairJudgmentPatch(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return false;
  const entries=Object.entries(patch);
  return entries.length<=3 && entries.every(([key,judgment])=>
    automaticPairKey.test(key)
    && (judgment==='' || Object.hasOwn(scenePairJudgments,judgment)));
}

export function validManualPairPatch(patch) {
  if (!patch || typeof patch!=='object' || Array.isArray(patch)) return false;
  const entries=Object.entries(patch);
  return entries.length<=manualPairLimit*2 && entries.every(([key,pair])=>
    (automaticPairKey.test(key) || manualPairKey.test(key)) &&
    (pair===null || (Object.hasOwn(scenePairJudgments,pair?.judgment) && Array.isArray(pair.evidence) &&
      (pair.evidence.length===2 || (pair.evidence.length===1 && pair.judgment==='missing')) &&
      pair.evidence.every(passage=>passage && /^chapter-\d+$/u.test(passage.chapterId) &&
        /^[0-9a-f]{64}$/u.test(passage.chapterFingerprint) && Number.isSafeInteger(passage.start) &&
        Number.isSafeInteger(passage.end) && passage.start>=0 && passage.end>passage.start &&
        passage.end-passage.start<=manualPassageLimit))));
}

export function mergeManualPairs(saved,patch) {
  const result={...saved};
  for (const [key,pair] of Object.entries(patch || {})) {
    if (pair===null) delete result[key];
    else result[key]=pair;
  }
  return result;
}
const adaptationStatuses = new Set(['unknown','unadapted','adapted']);

// Keep the queue's citation short. Offsets refer to the exact normalized project manuscript.
function citation(text, start, end) {
  const raw = text.slice(start,end);
  start += raw.length - raw.trimStart().length;
  const excerpt = Array.from(raw.trim()).slice(0,96).join('');
  return {start,end:start + excerpt.length,excerpt};
}

export function summarizeScreening(text) {
  if (typeof text !== 'string' || text.trim().length < 100 || text.length > 300_000) {
    throw new Error('请输入 100 到 300,000 字符的故事正文。');
  }
  const {genre,metrics,chapters} = analyzeManuscript(text);
  // Prefer an actual plot element marked as a hook, then a locatable action, then the first passage.
  let chapterIndex = chapters.findIndex(chapter => chapter.plot.some(event => event.label.includes(' · ')));
  if (chapterIndex === -1) chapterIndex = chapters.findIndex(chapter => chapter.plot.length);
  if (chapterIndex === -1) chapterIndex = 0;
  const chapter = chapters[chapterIndex];
  const beat = chapter.plot.find(event => event.label.includes(' · ')) || chapter.plot[0];
  const evidence = beat || chapter;
  const finding = beat?.label.split(' · ')[1];
  let signal = '保留开篇原文，待编辑标出推动剧情的动作。';
  let signalEn = 'Opening excerpt for an editor to identify the action that changes the scene.';
  let risk = '现有规则未定位到明显情节线索，建议连读上下文。';
  let riskEn = 'Read the surrounding passage to check for a turning point missed by the rules.';
  if (beat) {
    signal = finding ? '选段命中' + finding + '。' : '选段中有可定位的动作或信息变化。';
    const hook = {'反转线索':'reversal','悬念线索':'suspense','冲突线索':'conflict'}[finding];
    signalEn = hook ? 'The passage contains a possible ' + hook + ' cue.' : 'The passage contains an action or a change in information.';
    risk = finding ? '复核人物是否因这件事作出选择，以及这个选择的后果。' : '核实这个动作是否改变了人物关系或下一场的发展。';
    riskEn = finding ? 'Check what choice this cue prompts and what the character stands to lose.' : 'Check whether the action changes a relationship or drives the next scene.';
  }
  if (chapter.score === null && chapter.characterCount < 300) {
    risk = '本段篇幅有限，建议合读相邻段落再判定改编价值。';
    riskEn = 'The passage is short. Read the adjacent material before making an adaptation decision.';
  }
  return {genre:genre.confidence ? genre.label : '待判定',characterCount:metrics.characterCount,chapterCount:chapters.length,hookCount:metrics.hookCount,
    chapterId:chapter.id,chapterTitle:chapter.title,chapterIndex,...citation(text,evidence.start,evidence.end),signal,signalEn,risk,riskEn,
    rubric:buildIntakeRubric(text,chapters)};
}

export async function fingerprintOf(text) {
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
}

const priorRubrics = new Map();
export async function getScreeningRubric(candidate) {
  const stored=candidate?.summary?.rubric;
  if (stored?.version === intakeRubricVersion && Number.isSafeInteger(stored.sourceLength) && stored.sourceLength>0) return stored;
  const project = await getProject(candidate.projectId);
  if (!project) throw new Error('source-unavailable');
  const key = project.id + ':' + project.revision + ':' + candidate.fingerprint;
  if (priorRubrics.has(key)) return priorRubrics.get(key);
  if (await fingerprintOf(project.text) !== candidate.fingerprint) throw new Error('source-unavailable');
  const rubric = buildIntakeRubric(project.text,analyzeManuscript(project.text).chapters);
  priorRubrics.set(key,rubric);
  if (priorRubrics.size>12) priorRubrics.delete(priorRubrics.keys().next().value);
  return rubric;
}

export async function importScreeningFile(file,options={}) {
  const packet = /\.json$/iu.test(file.name) ? await (await import('./author-intake.mjs')).readAuthorSubmission(file) : null;
  const text = packet ? packet.text : await readManuscriptFile(file);
  const title = (packet?.title || options.title || file.name.replace(/\.[^.]+$/u,'')).trim().slice(0,160) || '未命名稿件';
  const submission = packet?.submission || options.submission;
  if (submission && (typeof submission.id!=='string' || !submission.id.trim())) throw new Error('投稿标识无效。');
  const fingerprint = await fingerprintOf(text);
  return addScreenedProject({text,title,fingerprint,summary:summarizeScreening(text)},submission);
}

export async function importScreeningSupplement(parentProjectId,expectedRevision,file,mode='append') {
  if (!['append','full'].includes(mode)) throw new Error('请指定追加章段或完整新稿。');
  const parent=await getScreening(parentProjectId);
  if (!parent || parent.revision!==expectedRevision || parent.nextVersionId) throw revisionConflict();
  if (parent.decision!=='insufficient' || !parent.requestPassage || !parent.verifyQuestion) throw new Error('请先保存本稿的索章请求。');
  const [previous,incoming]=await Promise.all([verifiedScreeningSource(parent),readManuscriptFile(file)]);
  if (mode==='append' && (previous.includes(incoming.trim()) || incoming.includes(previous.trim()))) {
    throw new Error('追加文件包含已导入的正文，请只选择新章段或改用完整新稿。');
  }
  const text=mode==='append' ? previous+'\n\n'+incoming : incoming;
  const fingerprint=await fingerprintOf(text);
  return addScreeningSupplement(parentProjectId,expectedRevision,parent.fingerprint,{text,fingerprint,summary:summarizeScreening(text)});
}

export async function listScreeningCandidates({includeSuperseded=false}={}) {
  const all=await readScreenings();
  const rows=includeSuperseded ? all : all.filter(row=>!row.nextVersionId);
  return rows.sort((a,b) => b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title));
}

export async function verifiedScreeningSource(candidate) {
  const [saved,project]=await Promise.all([getScreening(candidate.projectId),getProject(candidate.projectId)]);
  if(!saved || saved.revision!==candidate.revision || saved.fingerprint!==candidate.fingerprint)throw revisionConflict();
  if(!project?.text || await fingerprintOf(project.text)!==saved.fingerprint)throw new Error('source-unavailable');
  return project.text;
}

export async function screeningPairChapters(text) {
  return Promise.all(analyzeManuscript(text).chapters.map(async ({id,title,start,end})=>{
    const excerpt=text.slice(start,end);
    return {id,title,start,end,text:excerpt,fingerprint:await fingerprintOf(excerpt)};
  }));
}

export function resolveManualScreeningPair(key,pair,chapters) {
  if (!pair || !validManualPairPatch({[key]:pair})) throw new Error('paired-evidence-invalid');
  const passages=pair.evidence.map(({chapterId,chapterFingerprint,start,end})=>{
    const chapter=chapters.find(item=>item.id===chapterId);
    if (!chapter || chapter.fingerprint!==chapterFingerprint || start<chapter.start || end>chapter.end) {
      throw new Error('paired-evidence-invalid');
    }
    const excerpt=chapter.text.slice(start-chapter.start,end-chapter.start);
    if (!excerpt.trim() || !excerpt.isWellFormed()) throw new Error('paired-evidence-invalid');
    return {chapterId,chapterTitle:chapter.title,start,end,excerpt};
  });
  if (passages.length===2 && passages[0].start<passages[1].end && passages[1].start<passages[0].end) {
    throw new Error('paired-evidence-invalid');
  }
  return {key,passages,judgment:pair.judgment,manual:true};
}

export function resolveScreeningPairs(text,rubric,judgments={}) {
  return (rubric.sceneCandidates || []).map(pair=>{
    if (pair.evidence.length!==2) throw new Error('paired-evidence-invalid');
    const passages=pair.evidence.map(passage=>{
      const {start,end}=passage;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start<0 || end<=start || end>text.length
          || text.slice(start,end)!==passage.excerpt) throw new Error('paired-evidence-invalid');
      return passage;
    });
    const key=screeningPairKey(pair),judgment=judgments[key];
    return {key,passages,judgment:Object.hasOwn(scenePairJudgments,judgment)?judgment:''};
  });
}

export async function getScreeningPairHandoff(record,rubric) {
  const manual=savedManualPairs(record);
  if (!rubric.sceneCandidates?.length && !Object.keys(manual).length) return [];
  const source=await verifiedScreeningSource(record);
  return resolveScreeningPairHandoff(record,source,rubric);
}

export async function resolveScreeningPairHandoff(record,source,rubric) {
  const manual=savedManualPairs(record);
  const automatic=resolveScreeningPairs(source,rubric,savedPairJudgments(record));
  if ((automatic.length || Object.keys(manual).length) && record.fingerprint &&
      await fingerprintOf(source)!==record.fingerprint) throw new Error('source-unavailable');
  if (!Object.keys(manual).length) return automatic;
  const chapters=await screeningPairChapters(source);
  const pairs=new Map(automatic.map(pair=>[pair.key,pair]));
  for (const [key,pair] of Object.entries(manual)) pairs.set(key,resolveManualScreeningPair(key,pair,chapters));
  return [...pairs.values()];
}

async function savePairReview(projectId,revision,changes,patch,manualPatch,manualFingerprint) {
  const record=await getScreening(projectId);
  if (!record || record.revision!==revision) throw revisionConflict();
  const rubric=await getScreeningRubric(record);
  const source=await verifiedScreeningSource(record);
  const pairs=resolveScreeningPairs(source,rubric);
  const judgments={...savedPairJudgments(record)};
  for (const [key,value] of Object.entries(patch || {})) {
    if (!pairs.some(pair=>pair.key===key)) throw new Error('成对证据已变更，请重新打开来稿复核。');
    if (value) judgments[key]=value;
    else delete judgments[key];
  }
  const manualPairs=mergeManualPairs(savedManualPairs(record),manualPatch);
  if (Object.keys(manualPatch || {}).length) {
    if (manualFingerprint!==record.fingerprint || Object.keys(manualPairs).length>manualPairLimit) {
      throw new Error('成对证据已变更或超过数量上限，请重新打开来稿复核。');
    }
    const chapters=await screeningPairChapters(source);
    for (const [key,pair] of Object.entries(manualPairs)) resolveManualScreeningPair(key,pair,chapters);
  }
  return updateScreening(projectId,revision,{...changes,pairReview:{fingerprint:record.fingerprint,judgments,manualPairs}});
}

export function setScreeningDecision(projectId, revision, decision, reason, adaptationStatus, profile) {
  if (!Object.hasOwn(screeningDecisions,decision) || !adaptationStatuses.has(adaptationStatus)
      || typeof reason !== 'string' || reason.length > 500) throw new Error('请核对初筛意见及改编状态，理由最多 500 字。');
  if (decision !== 'pending' && !reason.trim()) throw new Error('请填写这项初筛结论的依据。');
  const changes={decision,reason:reason.trim(),adaptationStatus,requestPassage:'',verifyQuestion:''};
  if(decision==='insufficient') {
    for(const key of ['requestPassage','verifyQuestion']) {
      if(typeof profile?.[key]!=='string' || !profile[key].trim() || profile[key].length>requestFieldLimit) {
        throw new Error('请填写要补读的章段及待核实的因果，每项最多 240 字符。');
      }
      changes[key]=profile[key].trim();
    }
  }
  if(profile) {
    if(!Object.hasOwn(manuscriptOrigins,profile.origin) || !Object.hasOwn(manuscriptScopes,profile.scope))throw new Error('Unknown manuscript origin or scope.');
    changes.origin=profile.origin;
    changes.scope=profile.scope;
    if(profile.task!==undefined){
      if(!Object.hasOwn(intakeTasks,profile.task))throw new Error('Unknown screening task.');
      changes.task=profile.task;
    }
  }
  if (profile?.zhihuCitation!==undefined) {
    const citation = readZhihuCitation(profile.zhihuCitation);
    if (profile.zhihuCitation!==null && (!citation?.supports.trim() || !citation.verify.trim())) {
      throw new Error('请填写知乎来源支持的判断和待核事项。');
    }
    changes.zhihuCitation = citation && {...citation,supports:citation.supports.trim(),verify:citation.verify.trim()};
  }
  if (profile?.pairJudgmentPatch!==undefined) {
    if (!validPairJudgmentPatch(profile.pairJudgmentPatch)) throw new Error('Invalid paired evidence judgment.');
  }
  if (profile?.manualPairPatch!==undefined && !validManualPairPatch(profile.manualPairPatch)) throw new Error('paired-evidence-invalid');
  if (Object.keys(profile?.pairJudgmentPatch || {}).length || Object.keys(profile?.manualPairPatch || {}).length) {
    return savePairReview(projectId,revision,changes,profile.pairJudgmentPatch,profile.manualPairPatch,profile.manualPairFingerprint);
  }
  return updateScreening(projectId,revision,changes);
}
