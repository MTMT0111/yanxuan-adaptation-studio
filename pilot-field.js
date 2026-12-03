import {registerCopy,t} from './language.js';

registerCopy({'公开样本试评':'Public sample review','返回初筛校准':'Back to screening calibration','查看公开样本试评记录':'Read the public sample review'});
const pane=document.getElementById('pilot-field');
const root=document.getElementById('field-results');
const rounds=[
  {file:'2026-12-04-second.json',label:['第二轮 · 六篇新试读','Round 2 · Six new previews']},
  {file:'2026-12-04.json',label:['第一轮 · 试读与公版','Round 1 · Previews and full texts']}
];
const sourceFor=round=>new URL('./research/field-reads/'+round.file,import.meta.url);
const labels={
  advance:['建议推进','Advance'],hold:['暂缓','Hold'],insufficient:['待补材料','Request evidence'],
  opening:['起始异常','Opening disruption'],visual:['可拍动作','Visible action'],relation:['人物关系','Relationships'],conflict:['冲突选择','Conflict']
};
const groups={preview:['盐言试读','Salt Story previews'],full:['公版全文对照','Full-text controls']};
let batch,batches,loading=false,selected='all',roundIndex=0;
const expanded=new Set();
function el(tag,copy,cls) {
  const node=document.createElement(tag);
  if (copy) node.textContent=copy;
  if (cls) node.className=cls;
  return node;
}
function publicLink(label,url) {
  const link=el('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';return link;
}
function readBlock(title,read) {
  const box=el('section');
  box.append(el('h4',title+' · '+t(...labels[read.decision])),el('small',read.paragraphs.join(' · ')));
  for(const [key,part] of [['reason',t('依据','Evidence')],['missing',t('缺口','Missing evidence')],['next',t('下一步','Next read')]]) {
    const p=el('p',read[key]);p.lang='zh-CN';p.translate=false;box.append(el('strong',part),p);
  }
  return box;
}
function caseCard(row){
  const followup=roundIndex===1?batches[0].previousRoundReplay?.find(r=>r.id===row.id):undefined;
  const diagnosis=row.diagnosis || followup?.diagnosis;
  const card=el('details','','field-case');card.open=expanded.has(row.id);
  const summary=el('summary'),name=el('span'),meta=el('small',[row.author,t(...groups[row.scope]),t(row.chars+' 字符',row.chars+' characters')].join(' · '));
  const title=el('strong',row.title);title.lang='zh-CN';title.translate=false;name.append(meta,title);
  const badge=el('span',row.recommendation==='advance' ? row.scope==='preview'?t('建议索章','Request chapter'):t('复审一场','Review one scene') : t(...labels[row.recommendation]),'field-outcome');
  badge.dataset.state=row.recommendation;summary.append(name,badge);card.append(summary);
  card.addEventListener('toggle',()=>{if(card.isConnected){if(card.open)expanded.add(row.id);else expanded.delete(row.id);}});
  const body=el('div','','field-body');body.append(el('p',t(...row.editorNote),'field-verdict'));
  const columns=el('div','','field-readers');columns.append(readBlock(t('A 初筛','A · First read'),row.first),readBlock(t('B 独立意见','B · Independent read'),row.second));body.append(columns);
  const foot=el('footer');
  foot.append(publicLink(row.scope==='preview'?t('打开盐言官方试读 ↗','Official preview ↗'):t('核对公版底本 ↗','Source edition ↗'),row.url));
  const cues=ids=>ids.length?ids.map(id=>t(...labels[id])).join(' / '):t('未标出','None located');
  const stats=el('small',batch.baselineVersion+' · '+cues(row.baselineCues));
  foot.append(stats);
  if(row.replayedCues){
    const positions=row.replayedEvidence.map(e=>e.paragraph).join(', ');
    foot.append(el('small',batch.replayVersion+' · '+[cues(row.replayedCues),positions].filter(Boolean).join(' · ')));
  }
  if(diagnosis)body.append(el('h4',t('为什么漏标或误标','Why the cues missed or overreached')),el('p',t(...diagnosis),'field-verdict'));
  if(followup)foot.append(el('small',batches[0].replayVersion+' · '+t('连读提示 '+followup.reviewPairs.length+' 组','Paired-reading prompts: '+followup.reviewPairs.length)));
  for(const pair of row.reviewPairs || [])body.append(el('p',t('修订后连读提示','Revised paired-reading prompt')+' · '+pair.paragraphs.join(' → ')+' · '+t(...pair.question)));
  body.append(foot);card.append(body);return card;
}
function render() {
  if(!batch||pane.hidden)return;
  const rows=batch.cases;
  const previews=rows.filter(row=>row.scope==='preview');
  const counts=[previews.length,previews.filter(row=>row.first.decision==='advance' && row.second.decision==='advance').length,previews.filter(row=>row.first.decision!==row.second.decision).length];
  const intro=el('section','','field-intro');
  intro.append(el('small',batch.date+' · '+t('两次独立 AI 读稿','Two independent AI reads')),el('h2',t('哪一篇值得再读一章？','Which stories deserve another chapter?')),el('p',t('只读盐言官网展示的选段，判断是否值得索章。公版全文另看能否选出一场开发。两次意见先封存，再核对分歧。','For excerpts the decision is whether to request a chapter. For complete stories it is whether to develop one scene. Both AI reads were sealed before comparison.')));
  const nums=el('dl','','field-counts');[groups.preview,['试读两评均推进','Previews · Both advance'],['试读两评有分歧','Previews · Disagreements']].forEach((name,i)=>{const cell=el('div');cell.append(el('dt',t(...name)),el('dd',String(counts[i])));nums.append(cell);});intro.append(nums);
  const note=el('details','','field-method'),method=el('summary',t('样本怎么读，数字怎么理解','Reading protocol and interpretation'));note.append(method,
    el('p',t('A 看原文和旧版四项规则线索，B 只看同文，次序相反。读稿时隐藏书名、作者、宣传简介和市场成绩；熟悉的作品仍可能被认出。段号按公开页展示顺序编号，全文以底本段落为准。','A saw the text and original cues. B saw the same text in reverse sample order. Titles, authors, descriptions and market results were withheld. Familiar works may still be recognizable. Passage numbers follow the source text.')),
    el('p',t('这批作品用于检查审稿流程。表中列出 A 推进而 B 暂缓、A 暂缓而 B 推进的分歧，材料不足单列。两路意见来自同类 AI；B 也可能错，尚不能认定真正的误选、漏选或爆款。','This is a workflow pilot. A-advance/B-hold and A-hold/B-advance disagreements are reported, with inconclusive pairs separate. Both reads share a model family. B can also be wrong; these are not established errors or hit predictions.')));
  const table=el('table','','field-matrix');
  table.append(el('caption',t('两路意见对照 · B 不作为正确答案','Comparing two reads · B is not ground truth')));
  const head=table.createTHead().insertRow();
  for(const label of [t('材料','Material'),t('均明确','Definite pairs'),t('A 推进 / B 缓','A advance / B hold'),t('A 缓 / B 推进','A hold / B advance'),t('任一 AI 待补','Any AI inconclusive')]){
    const th=el('th',label);th.scope='col';head.append(th);
  }
  const tbody=table.createTBody();
  for(const [key,names] of Object.entries(groups)){
    const subset=rows.filter(row=>row.scope===key);
    if(!subset.length)continue;
    const paired=subset.filter(row=>row.first.decision!=='insufficient' && row.second.decision!=='insufficient');
    const r=tbody.insertRow(),th=el('th',t(...names));th.scope='row';r.append(th);
    for(const n of [paired.length,paired.filter(row=>row.first.decision==='advance'&&row.second.decision==='hold').length,
      paired.filter(row=>row.first.decision==='hold'&&row.second.decision==='advance').length,subset.length-paired.length])r.insertCell().textContent=String(n);
  }
  note.append(table);
  note.append(el('p',t('第二轮按家庭责任、言语施压与关系变化定向找新作品。它检查第一轮暴露的盲点，题材构成与第一轮不同。','Round 2 deliberately samples family obligations, verbal pressure and relationship changes. Its genre mix differs from round 1.')));
  const comparison=el('table','','field-matrix');
  comparison.append(el('caption',t('两轮盐言试读，统一回看 v4','Both preview rounds under v4')));
  const compareHead=comparison.createTHead().insertRow();
  for(const label of [t('轮次','Round'),t('作品','Works'),t('规则有定位','Rule located a cue'),t('两评推进且未定位','Both advance, rule found none')]){
    const th=el('th',label);th.scope='col';compareHead.append(th);
  }
  const compareBody=comparison.createTBody();
  for(const [index,data] of batches.entries()){
    const samples=data.cases.filter(r=>r.scope==='preview');
    const cues=row=>data.baselineVersion==='intake-evidence-v4'?row.baselineCues:row.replayedCues;
    const r=compareBody.insertRow(),title=el('th',t(...rounds[index].label));title.scope='row';r.append(title);
    for(const n of [samples.length,samples.filter(s=>cues(s)?.length).length,samples.filter(s=>s.first.decision==='advance'&&s.second.decision==='advance'&&!cues(s)?.length).length])r.insertCell().textContent=String(n);
  }
  note.append(comparison,el('p',t('定位数只表示规则找到了文字，不代表判断正确。《归宜》的 v4 问句误标仍计入有定位；请打开个案看诊断。卡片“待补材料”也可能是统筹对分歧的处理，与表内任一 AI 待补分开理解。','A located passage is not a validated finding. The v4 question error in Guiyi still counts as a location; inspect its diagnosis. A card may request evidence to resolve disagreement, separately from an AI’s inconclusive decision.')));
  const withCue=prop=>rows.filter(row=>row[prop]?.length).length;
  note.append(el('p',t('本轮同批回放：四维有原句 '+withCue('baselineCues')+' → '+withCue('replayedCues')+' 篇，新增连读提示 '+rows.filter(r=>r.reviewPairs?.length).length+' 篇。封存的 AI 意见保留，新提示需编辑确认。','Same-sample replay: works with a four-dimension cue '+withCue('baselineCues')+' → '+withCue('replayedCues')+'. Paired-reading prompts in '+rows.filter(r=>r.reviewPairs?.length).length+' works await editorial confirmation. Original AI opinions remain sealed.')));
  const nav=el('div','','field-tools'),filter=el('label',t('查看样本','Show samples')),select=el('select');
  for(const [id,pair] of Object.entries({all:['全部样本','All samples'],...groups,disputed:['只看分歧','Disagreements only'],missed:['两评推进但 v4 未标','Both advance, no v4 cue']}))select.add(new Option(t(...pair),id));
  select.value=selected;filter.append(select);nav.append(filter);
  const list=el('div','','field-cases');
  const v4Cues=row=>batch.baselineVersion==='intake-evidence-v4'?row.baselineCues:row.replayedCues;
  function show(){selected=select.value;const visible=rows.filter(r=>selected==='all'||r.scope===selected||(selected==='disputed'&&r.first.decision!==r.second.decision)||(selected==='missed'&&r.first.decision==='advance'&&r.second.decision==='advance'&&!v4Cues(r)?.length));list.replaceChildren(...visible.map(caseCard));}
  select.onchange=show;show();
  const json=el('a',t('下载本轮评审记录 JSON','Download review records (JSON)'));json.href=sourceFor(rounds[roundIndex]).href;json.download=rounds[roundIndex].file;nav.append(json);
  const roundTools=el('div','','field-tools'),roundLabel=el('label',t('试评轮次','Review round')),roundSelect=el('select');
  roundSelect.id='field-round';
  rounds.forEach((r,i)=>roundSelect.add(new Option(t(...r.label),String(i))));
  roundSelect.value=String(roundIndex);roundLabel.append(roundSelect);roundTools.append(roundLabel);
  roundSelect.onchange=()=>{roundIndex=Number(roundSelect.value);batch=batches[roundIndex];selected='all';render();document.getElementById('field-round').focus({preventScroll:true});};
  root.replaceChildren(roundTools,intro,note,nav,list);
}
async function open(){
  if(pane.hidden)return;
  if(batch){render();return;}
  if(loading)return;
  loading=true;root.replaceChildren(el('p',t('正在加载试评记录…','Loading review records…')));
  try{
    batches=await Promise.all(rounds.map(async r=>{const res=await fetch(sourceFor(r));if(!res.ok)throw Error();return res.json();}));
    batch=batches[roundIndex];render();
  }
  catch{const retry=el('button',t('重新加载试评记录','Retry loading review records'));retry.type='button';retry.onclick=open;root.replaceChildren(retry);}
  finally{loading=false;}
}
document.addEventListener('desk:view',open);document.addEventListener('desk:language',render);open();
