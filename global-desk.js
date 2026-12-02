import {t} from './language.js';
import {markets,marketReadbacks} from './international-review.mjs';
import {globalRoutes,routeBrief} from './global-routes.mjs';
import {marketCases} from './market-cases.mjs';
import {storyShelf} from './story-shelf-data.mjs';

const by=id=>document.getElementById('global-'+id);
const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const notes=new Map();
let route='development', revisionKey='', carried;
function sourceWork() {
  const match=/^#global-desk\/ref\/([a-z0-9-]+)$/.exec(location.hash);
  return match && storyShelf.find(r=>r.id===match[1]);
}
function currentWork() { return by('work').value.trim(); }
function remember() { if (revisionKey) notes.set(revisionKey,by('note').value); }
function render() {
  if (by('desk').hidden) return;
  const ref=sourceWork();
  by('work').readOnly=Boolean(ref);
  if (ref) by('work').value=ref.title;
  const plan=globalRoutes[route];
  const key=JSON.stringify([currentWork(),route,by('market').value]);
  if (key!==revisionKey) {
    remember(); revisionKey=key; by('note').value=notes.get(key) || '';
  }
  for (const button of by('options').querySelectorAll('button')) {
    button.textContent=t(...globalRoutes[button.value].name);
    button.setAttribute('aria-pressed',String(button.value===route));
  }
  by('source-status').textContent=ref?t('公开书目参考 · 开发与发行权待核','Public reference · rights require confirmation'):'';
  const market=by('market').value;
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
  if (carried) {
    by('work').value=carried.title;
    if (Object.hasOwn(markets,carried.market)) by('market').value=carried.market;
    carried=null; route='development';
  } else if (!ref && by('work').readOnly) by('work').value='';
  render();
}
by('options').addEventListener('click',event=>{
  const button=event.target.closest('button'); if (!button) return;
  route=button.value; render();
});
by('work').oninput=render; by('market').onchange=render; by('note').oninput=remember;
by('download').onclick=()=>{
  if (!currentWork()) return;
  const body=routeBrief(route,by('market').value,currentWork(),by('note').value,marketCases.filter(c=>c.route===route));
  const url=URL.createObjectURL(new Blob(['\uFEFF'+body],{type:'text/plain;charset=utf-8'}));
  const a=el('a');a.href=url;a.download='market-worksheet-'+by('market').value+'-'+route+'.txt';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
document.addEventListener('global:work',event=>{if(typeof event.detail?.title==='string') carried=event.detail;});
document.addEventListener('desk:view',event=>{if(event.detail==='global-desk') enter();});
document.addEventListener('desk:language',render);
enter();
