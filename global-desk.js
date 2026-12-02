import {registerCopy,t} from './language.js';
import {markets,marketReadbacks} from './international-review.mjs';
import {globalRoutes,routeBrief} from './global-routes.mjs';
import {marketCases} from './market-cases.mjs';
import {storyShelf} from './story-shelf-data.mjs';

const by=id=>document.getElementById('global-'+id);
const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
registerCopy({'当前标签页工作单':'Worksheets in this tab','新建工作单':'New worksheet'});
const storageKey='adaptation.global-worksheets.v1:'+new URL('.',import.meta.url).pathname;
const kinds={manual:['手动工作单','Manual worksheet'],ref:['公开书目','Reference'],listing:['作者投稿','Author submission'],project:['已存项目','Saved project'],manuscript:['审阅稿','Manuscript']};
const sheets=new Map();
let lastGeneral='', active, carried, stored=true;
const sheetKey=sheet=>sheet.kind+'/'+sheet.id;
function remember() {
  try {
    sessionStorage.setItem(storageKey,JSON.stringify({lastGeneral,sheets:[...sheets.values()]}));
    stored=true;
  } catch { stored=false; }
  by('save-status').textContent=stored
    ? t('已在本标签页暂存 · 可下载留档','Saved in this tab · download to keep a copy')
    : t('当前仅保存在内存中，请在刷新前下载。','In memory only. Download before reloading.');
}
try {
  const saved=JSON.parse(sessionStorage.getItem(storageKey));
  for (const sheet of saved?.sheets || []) {
    if (sheet && Object.hasOwn(kinds,sheet.kind) && typeof sheet.id==='string' && typeof sheet.title==='string' &&
      Object.hasOwn(markets,sheet.market) && Object.hasOwn(globalRoutes,sheet.route) && sheet.notes && typeof sheet.notes==='object') sheets.set(sheetKey(sheet),sheet);
  }
  lastGeneral=sheets.has(saved?.lastGeneral)?saved.lastGeneral:'';
} catch { stored=false; }
function openSheet(kind,id,title) {
  const sheet=sheets.get(kind+'/'+id) || {kind,id,title,market:'en-US',route:'development',notes:{}};
  if (kind!=='manual') sheet.title=title;
  sheets.set(sheetKey(sheet),sheet);
  return sheet;
}
function newManual() { return openSheet('manual',crypto.randomUUID(),''); }
function showPicker() {
  const select=by('picker');
  select.replaceChildren(...[...sheets.values()].map((sheet,index)=>{
    const title=sheet.title.trim() || t('未命名','Untitled');
    const label=t(...kinds[sheet.kind])+' '+(index+1)+' · '+title;
    return new Option(label,sheetKey(sheet));
  }));
  if (active) select.value=sheetKey(active);
}
function sourceWork() {
  const match=/^#global-desk\/ref\/([a-z0-9-]+)$/.exec(location.hash);
  return match && storyShelf.find(r=>r.id===match[1]);
}
function currentWork() { return by('work').value.trim(); }
function render() {
  if (by('desk').hidden) return;
  by('desk').classList.toggle('global-missing',!active);
  if (!active) {
    by('work').value=''; by('note').value=''; by('download').disabled=true;
    by('source-status').textContent=t('书架中找不到这部作品。可返回书架重新选择。','This title is unavailable. Choose a work from the shelf.');
    showPicker(); by('picker').selectedIndex=-1;
    return;
  }
  const {route,market}=active;
  by('work').readOnly=active.kind!=='manual';
  by('work').value=active.title;
  by('market').value=market;
  by('note').value=active.notes[route+'/'+market] || '';
  showPicker();
  const plan=globalRoutes[route];
  for (const button of by('options').querySelectorAll('button')) {
    button.textContent=t(...globalRoutes[button.value].name);
    button.setAttribute('aria-pressed',String(button.value===route));
  }
  by('source-status').textContent=active.kind==='ref'?t('公开书目参考 · 开发与发行权待核','Public reference · rights require confirmation'):t(...kinds[active.kind]);
  const marketCheck=[market==='en-US'?'美国英语试读：标记可能误解的日期、单位和制度用词，核对哪些含义需要画面交代。':'英国英语试读：标记不自然的美式用词或不熟悉的职业称呼，核对改写是否保留关系与节奏。',marketReadbacks[market]];
  const rows=[
    [t('需要持有','Starting material'),plan.asset],[t('接洽对象','Buyer role'),plan.recipient],
    [t('送审材料','Materials'),plan.materials],[t('验证方法','Test'),plan.test],
    [t('市场试读','Market check'),marketCheck],[t('授权范围','Rights'),plan.rights],[t('希望买方决定','Decision sought'),plan.decision],
  ];
  by('plan').replaceChildren(...rows.flatMap(([label,content])=>[el('dt',label),el('dd',t(...content))]));
  const examples=marketCases.filter(c=>c.route===route);
  by('cases').replaceChildren(...examples.map(c=>{
    const item=el('article'), title=el('h3',c.title), anchor=el('a',c.source.label+' ↗');
    anchor.href=c.source.url; anchor.target='_blank'; anchor.rel='noopener noreferrer';
    item.append(title);
    const shelfEntry=c.id==='fortune-writer-distribution' && storyShelf.find(work=>work.id==='author-of-fate');
    if (shelfEntry?.frame) {
      const frame=el('figure'), still=el('img');
      still.src=new URL(shelfEntry.frame,import.meta.url).href; still.loading='lazy'; still.alt='';
      frame.append(still,el('figcaption',t(shelfEntry.frameLabel,shelfEntry.en.frameLabel))); item.append(frame);
    }
    item.append(el('p',t(...c.fact)),el('p',t(...c.takeaway)),anchor);
    if (c.boundary || c.moreSources?.length) {
      const extra=el('details'); extra.append(el('summary',t('核对案例依据','Case evidence')));
      if (c.boundary) extra.append(el('p',t(...c.boundary)));
      for (const source of c.moreSources || []) {
        const link=el('a',source.label+' ↗');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';extra.append(link);
      }
      item.append(extra);
    }
    return item;
  }));
  by('download').disabled=!currentWork();
  by('develop-links').hidden=route!=='development';
  by('distribution-note').hidden=route!=='distribution';
  for (const [value,labels] of Object.entries(markets)) by('market').querySelector('option[value="'+value+'"]').text=t(...labels);
}
function enter() {
  if (by('desk').hidden) return;
  const ref=sourceWork();
  if (!ref && location.hash.startsWith('#global-desk/ref/')) {
    active=undefined;carried=null;render();return;
  }
  if (ref) active=openSheet('ref',ref.id,ref.title);
  else if (carried) {
    active=openSheet(carried.kind,carried.id,carried.title);
    if (Object.hasOwn(markets,carried.market)) active.market=carried.market;
    carried=null;
  } else active=sheets.get(lastGeneral) || newManual();
  if (active.kind!=='ref') lastGeneral=sheetKey(active);
  remember();
  render();
}
function choose(sheet) {
  if (sheet.kind!=='ref') lastGeneral=sheetKey(sheet);
  const hash=sheet.kind==='ref'?'#global-desk/ref/'+sheet.id:'#global-desk';
  if (location.hash!==hash) location.hash=hash;
  active=sheet;remember();render();
}
by('new').onclick=()=>{choose(newManual()); by('work').focus();};
by('picker').onchange=()=>{const chosen=sheets.get(by('picker').value);if(chosen) choose(chosen);};
by('options').addEventListener('click',event=>{
  const button=event.target.closest('button'); if (!button || !active) return;
  active.route=button.value; remember(); render();
});
by('work').oninput=()=>{active.title=by('work').value;showPicker();by('download').disabled=!currentWork();remember();};
by('market').onchange=()=>{active.market=by('market').value;remember();render();};
by('note').oninput=()=>{active.notes[active.route+'/'+active.market]=by('note').value;remember();};
by('download').onclick=()=>{
  if (!currentWork()) return;
  const {route}=active;
  const body=routeBrief(route,by('market').value,currentWork(),by('note').value,marketCases.filter(c=>c.route===route));
  const url=URL.createObjectURL(new Blob(['\uFEFF'+body],{type:'text/plain;charset=utf-8'}));
  const a=el('a');a.href=url;a.download='market-worksheet-'+by('market').value+'-'+route+'.txt';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
document.addEventListener('global:work',event=>{
  const source=event.detail;
  if (source && ['project','manuscript','listing'].includes(source.kind) && typeof source.id==='string' && source.id && typeof source.title==='string') carried=source;
});
document.addEventListener('desk:view',event=>{if(event.detail==='global-desk') enter();});
document.addEventListener('desk:language',()=>{if(!by('desk').hidden){if(active) remember();render();}});
enter();
