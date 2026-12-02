import {registerCopy,t} from './language.js';
import {analyzeManuscript} from './manuscript.mjs';
import {buildIntakeRubric} from './intake-rubric.mjs';
import {getProject} from './project-store.js';
import {fingerprintOf,importScreeningFile,listScreeningCandidates} from './screening-intake.mjs';
import {compareBallots,readBallot} from './scene-ballot.mjs';
import {getSceneBallots,saveSceneBallot} from './scene-review-store.mjs';
import {mountSceneReview} from './scene-review-panel.js';

registerCopy({'双人独立选场':'Independent scene review','返回来稿初筛':'Back to intake','本次来稿':'Manuscript',
  '试读《孔乙己》':'Read Kong Yiji','导入本机稿件':'Import a manuscript'});
const by=id=>document.getElementById('scene-'+id);
const panel=by('review-app'), picker=by('source');
const sampleVotes={};
let sourceKey='', candidates=[], generation=0, listRequest=0, unmount, listFailed=false;
const choiceKey='scene-review.choice:'+new URL('.',import.meta.url).pathname;
try { sourceKey=sessionStorage.getItem(choiceKey) || ''; } catch {}

function options() {
  picker.replaceChildren(new Option(t('选择来稿','Choose a manuscript'),''),
    new Option(t('公版样稿 · 孔乙己','Public-domain sample · Kong Yiji'),'sample'),
    ...candidates.map(row=>new Option(row.title,row.projectId)));
  picker.value=sourceKey;
}
function sourceStatus() {
  if (sourceKey==='sample') return t('鲁迅《孔乙己》 · 样稿选场仅在本页保留','Lu Xun · Sample selections last until reload');
  if (sourceKey) return t('正式来稿 · 已提交的选场记录保存在此浏览器','Imported manuscript · Submitted selections are saved in this browser');
  return listFailed?t('本机来稿库暂不可用，可试读公版样稿。','Local intake is unavailable. The public sample is available.')
    :t('尚未选择来稿','No manuscript selected');
}
async function sourceFor(key) {
  if (key==='sample') {
    const response=await fetch(new URL('./reference-texts/kong-yiji.txt',import.meta.url));
    if (!response.ok) throw Error('sample-unavailable');
    const text=(await response.text()).replace(/\r\n?/g,'\n');
    return {text,title:'孔乙己',fingerprint:await fingerprintOf(text),sample:true};
  }
  const row=candidates.find(item=>item.projectId===key);
  const project=row && await getProject(key);
  if (!project || await fingerprintOf(project.text)!==row.fingerprint) throw Error('source-changed');
  return {text:project.text,title:project.title,fingerprint:row.fingerprint,sample:false};
}
async function show(key) {
  const ticket=++generation;
  sourceKey=key; picker.value=key;
  try { sessionStorage.setItem(choiceKey,key); } catch {}
  unmount?.(); unmount=undefined; panel.replaceChildren();
  by('source-status').textContent=key?t('正在打开原稿…','Opening manuscript…'):sourceStatus();
  if (!key) return;
  try {
    const source=await sourceFor(key);
    const chapters=analyzeManuscript(source.text).chapters;
    source.chapters=chapters.map(({id,title,start,bodyStart,end})=>({id,title,start,bodyStart,end}));
    const records=source.sample?sampleVotes:await getSceneBallots(key,source.fingerprint);
    if (ticket!==generation) return;
    const ballots={};
    for (const slot of ['A','B']) if (records[slot]) ballots[slot]=readBallot(records[slot],source);
    let rubric;
    unmount=mountSceneReview(panel,{source,ballots,
      async save(raw,expected=null) {
        if (ticket!==generation) throw Error('source-changed');
        const vote=readBallot(raw,source);
        if (source.sample) sampleVotes[vote.slot]=vote;
        else await saveSceneBallot(key,vote,expected);
      },
      compare(first,second) {
        rubric ??= buildIntakeRubric(source.text,chapters);
        const result=compareBallots(readBallot(first,source),readBallot(second,source),rubric);
        return {...result,citations:rubric.dimensions.map(({id,evidence})=>{
          const firstCue=evidence[0];
          return firstCue ? {id,chapterId:firstCue.chapterId,start:firstCue.start,end:firstCue.end} : {id};
        })};
      }});
    by('source-status').textContent=sourceStatus();
  } catch {
    if (ticket!==generation) return;
    by('source-status').textContent=t('无法打开这版稿件及选场记录，请重新选择。','Could not open this manuscript version and its ballots. Select it again.');
  }
}
async function enter() {
  const request=++listRequest;
  try {
    const result=await listScreeningCandidates();
    if (request!==listRequest) return;
    candidates=result;listFailed=false;
  } catch { if(request!==listRequest)return;listFailed=true; }
  if (by('review').hidden) return;
  if (sourceKey && sourceKey!=='sample' && !candidates.some(row=>row.projectId===sourceKey)) sourceKey='';
  options();
  if (!unmount || picker.value!==panel.dataset.sourceKey) {
    panel.dataset.sourceKey=sourceKey;
    await show(sourceKey);
  }
}
picker.onchange=()=>{panel.dataset.sourceKey=picker.value;void show(picker.value);};
by('sample').onclick=()=>{if(sourceKey!=='sample'||!unmount){panel.dataset.sourceKey='sample';void show('sample');}};
by('import').onclick=()=>by('files').click();
by('files').onchange=async()=>{
  const file=by('files').files[0];by('files').value='';
  if (!file) return;
  by('import').disabled=true;
  try {
    const result=await importScreeningFile(file);
    ++listRequest;
    candidates=await listScreeningCandidates();
    options();panel.dataset.sourceKey=result.projectId;await show(result.projectId);
    document.dispatchEvent(new Event('screening:projects-changed'));
  } catch(error) {by('source-status').textContent=t('导入失败，请核对文件。','Import failed. Check the manuscript file.')+' '+(error.message || '');}
  finally {by('import').disabled=false;}
};
document.addEventListener('desk:view',e=>{if(e.detail==='scene-review') void enter();});
document.addEventListener('desk:language',()=>{options();if(unmount||!sourceKey)by('source-status').textContent=sourceStatus();});
if (!by('review').hidden) void enter();
