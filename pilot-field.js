import {registerCopy,t} from './language.js';

registerCopy({'公开样本试评':'Public sample review','返回初筛校准':'Back to screening calibration','查看公开样本试评记录':'Read the public sample review'});
const pane=document.getElementById('pilot-field');
const root=document.getElementById('field-results');
const source=new URL('./research/field-reads/2026-12-04.json',import.meta.url);
const labels={
  advance:['建议推进','Advance'],hold:['暂缓','Hold'],insufficient:['待补材料','Request evidence'],
  opening:['起始异常','Opening disruption'],visual:['可拍动作','Visible action'],relation:['人物关系','Relationships'],conflict:['冲突选择','Conflict']
};
const groups={preview:['盐言试读','Salt Story previews'],full:['公版全文对照','Full-text controls']};
let batch,loading=false,selected='all';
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
  const card=el('details','','field-case');card.open=expanded.has(row.id);
  const summary=el('summary'),name=el('span'),meta=el('small',[row.author,t(...groups[row.scope]),t(row.chars+' 字符',row.chars+' characters')].join(' · '));
  const title=el('strong',row.title);title.lang='zh-CN';title.translate=false;name.append(meta,title);
  const badge=el('span',row.recommendation==='advance' ? row.scope==='preview'?t('建议索章','Request chapter'):t('复审一场','Review one scene') : t(...labels[row.recommendation]),'field-outcome');
  badge.dataset.state=row.recommendation;summary.append(name,badge);card.append(summary);
  card.addEventListener('toggle',()=>{if(card.isConnected){if(card.open)expanded.add(row.id);else expanded.delete(row.id);}});
  const body=el('div','','field-body');body.append(el('p',t(...row.editorNote),'field-verdict'));
  const columns=el('div','','field-readers');columns.append(readBlock(t('A 初筛','A · First read'),row.first),readBlock(t('B 独立复核','B · Independent read'),row.second));body.append(columns);
  const foot=el('footer');
  foot.append(publicLink(row.scope==='preview'?t('打开盐言官方试读 ↗','Official preview ↗'):t('核对公版底本 ↗','Source edition ↗'),row.url));
  const cues=ids=>ids.length?ids.map(id=>t(...labels[id])).join(' / '):t('未标出','None located');
  const stats=el('small',t('原规则线索','Original cues')+' · '+cues(row.baselineCues));
  foot.append(stats);
  if(row.replayedCues){
    const positions=row.replayedEvidence.map(e=>e.paragraph).join(', ');
    foot.append(el('small',t('修订后线索','Revised cues')+' · '+[cues(row.replayedCues),positions].filter(Boolean).join(' · ')));
  }
  body.append(foot);card.append(body);return card;
}
function render() {
  if(!batch||pane.hidden)return;
  const rows=batch.cases;
  const counts=[rows.filter(row=>row.scope==='preview').length,rows.filter(row=>row.scope==='full').length,rows.filter(row=>row.first.decision!==row.second.decision).length];
  const intro=el('section','','field-intro');
  intro.append(el('small',batch.date+' · '+t('两次独立 AI 读稿','Two independent AI reads')),el('h2',t('哪一篇值得再读一章？','Which stories deserve another chapter?')),el('p',t('只读盐言官网展示的选段，判断是否值得索章。公版全文另看能否选出一场开发。两次意见先封存，再核对分歧。','For excerpts the decision is whether to request a chapter. For complete stories it is whether to develop one scene. Both AI reads were sealed before comparison.')));
  const nums=el('dl','','field-counts');[groups.preview,groups.full,['两评有分歧','Disagreements']].forEach((name,i)=>{const cell=el('div');cell.append(el('dt',t(...name)),el('dd',String(counts[i])));nums.append(cell);});intro.append(nums);
  const note=el('details','','field-method'),method=el('summary',t('样本怎么读，数字怎么理解','Reading protocol and interpretation'));note.append(method,
    el('p',t('A 看原文和旧版四项规则线索，B 只看同文，次序相反。读稿时隐藏书名、作者、宣传简介和市场成绩；熟悉的作品仍可能被认出。段号按公开页展示顺序编号，全文以底本段落为准。','A saw the text and original cues. B saw the same text in reverse sample order. Titles, authors, descriptions and market results were withheld. Familiar works may still be recognizable. Passage numbers follow the source text.')),
    el('p',t('这批作品用于检查审稿流程。两位都作出明确取舍才比较误选和漏选，材料不足单列。独立意见来自同类 AI，尚无真人复核、留出样本或成片结果。','This is a workflow pilot. Only pairs with two definite decisions enter the false-positive and miss counts. Insufficient evidence is tracked separately. The AI reads share a model family. Human labels, holdouts and release outcomes remain unmeasured.')));
  const table=el('table','','field-matrix');
  table.append(el('caption',t('与 B 的明确结论逐篇对照','Definite first reads compared with B')));
  const head=table.createTHead().insertRow();
  for(const label of [t('材料','Material'),t('有明确结论','Definite pairs'),t('误选','False advances'),t('漏选','Misses'),t('待补','Inconclusive pairs')]){
    const th=el('th',label);th.scope='col';head.append(th);
  }
  const tbody=table.createTBody();
  for(const [key,names] of Object.entries(groups)){
    const subset=rows.filter(row=>row.scope===key);
    const paired=subset.filter(row=>row.first.decision!=='insufficient' && row.second.decision!=='insufficient');
    const r=tbody.insertRow(),th=el('th',t(...names));th.scope='row';r.append(th);
    for(const n of [paired.length,paired.filter(row=>row.first.decision==='advance'&&row.second.decision==='hold').length,
      paired.filter(row=>row.first.decision==='hold'&&row.second.decision==='advance').length,subset.length-paired.length])r.insertCell().textContent=String(n);
  }
  note.append(table);
  const withCue=prop=>rows.filter(row=>row[prop]?.length).length;
  note.append(el('p',t('同批回放：能给出原句的作品从 '+withCue('baselineCues')+' 篇增至 '+withCue('replayedCues')+' 篇。两份编辑原始决定已锁定。新规则能否发现陌生稿的动作，仍需另取样本。','Same-sample replay: works with a source cue rose from '+withCue('baselineCues')+' to '+withCue('replayedCues')+'. Both original reads remain sealed. New manuscripts are needed to test generalization.')));
  const nav=el('div','','field-tools'),filter=el('label',t('查看样本','Show samples')),select=el('select');
  for(const [id,pair] of Object.entries({all:['全部样本','All samples'],...groups,disputed:['只看分歧','Disagreements only']}))select.add(new Option(t(...pair),id));
  select.value=selected;filter.append(select);nav.append(filter);
  const list=el('div','','field-cases');
  function show(){selected=select.value;const visible=rows.filter(r=>selected==='all'||r.scope===selected||(selected==='disputed'&&r.first.decision!==r.second.decision));list.replaceChildren(...visible.map(caseCard));}
  select.onchange=show;show();
  const json=el('a',t('下载本轮评审记录 JSON','Download review records (JSON)'));json.href=source.href;json.download='field-reads-2026-12-04.json';nav.append(json);
  root.replaceChildren(intro,note,nav,list);
}
async function open(){
  if(pane.hidden)return;
  if(batch){render();return;}
  if(loading)return;
  loading=true;root.replaceChildren(el('p',t('正在加载试评记录…','Loading review records…')));
  try{const res=await fetch(source);if(!res.ok)throw Error();batch=await res.json();render();}
  catch{const retry=el('button',t('重新加载试评记录','Retry loading review records'));retry.type='button';retry.onclick=open;root.replaceChildren(retry);}
  finally{loading=false;}
}
document.addEventListener('desk:view',open);document.addEventListener('desk:language',render);open();
