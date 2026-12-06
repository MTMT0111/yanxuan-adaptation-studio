import {registerCopy,t} from './language.js';
import {globalRoutes,routeBrief} from './global-routes.mjs';
import {marketCases} from './market-cases.mjs';
import {exportCases,marketProfiles} from './platform-playbook-data.mjs';
import {distributionChannels,launchLink,localizationTask,marketKey} from './platform-playbook.mjs';
import {storyShelf} from './story-shelf-data.mjs';

const by=id=>document.getElementById('global-'+id);
const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
registerCopy({'当前标签页工作单':'Worksheets in this tab','新建工作单':'New worksheet'});
const storageKey='adaptation.global-worksheets.v1:'+new URL('.',import.meta.url).pathname;
const kinds={manual:['手动工作单','Manual worksheet'],ref:['公开书目','Reference'],listing:['作者投稿','Author submission'],project:['已存项目','Saved project'],manuscript:['审阅稿','Manuscript']};
const availableMarkets=new Set(Object.values(marketProfiles).map(profile=>profile.locale));
const sheets=new Map();
let lastGeneral='', active, carried, stored=true;
const sheetKey=sheet=>sheet.kind+'/'+sheet.id;
const noteKey=({route,market,channel})=>route+'/'+market+(channel==='direct'?'':'/'+channel);
const knownChannel=channel=>Object.hasOwn(distributionChannels,channel);

function sourceLinks(sources) {
  const row=el('div'); row.className='global-source-links';
  for (const source of sources) {
    const link=el('a',t(...source.label)+' ↗');
    link.href=source.url; link.target='_blank'; link.rel='noopener noreferrer';
    row.append(link);
  }
  return row;
}

function downloadText(name,body) {
  const url=URL.createObjectURL(new Blob(['\uFEFF'+body],{type:'text/plain;charset=utf-8'}));
  const link=el('a'); link.href=url; link.download=name; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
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
      availableMarkets.has(sheet.market) && Object.hasOwn(globalRoutes,sheet.route) && sheet.notes && typeof sheet.notes==='object') {
      sheet.channel=knownChannel(sheet.channel)?sheet.channel:'direct';
      sheets.set(sheetKey(sheet),sheet);
    }
  }
  lastGeneral=sheets.has(saved?.lastGeneral)?saved.lastGeneral:'';
} catch { stored=false; }
function openSheet(kind,id,title) {
  const sheet=sheets.get(kind+'/'+id) || {kind,id,title,market:'en-US',channel:'direct',route:'development',notes:{}};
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
function platformPanel(channel, route) {
  if (channel==='direct') return [
    el('p',t('先用具名读者验证故事是否看得懂。若要做公开片段试投，可切换到 YouTube Shorts 或 TikTok。','Start with a private test for named readers. Choose YouTube Shorts or TikTok to plan a public clip pilot.')),
  ];
  const {name,summary,test,signals,docs,studio,distributionPortal}=distributionChannels[channel];
  const measures=el('ul'); measures.append(...signals.map(signal=>el('li',t(...signal))));
  const content=[el('h3',name),el('p',t(...summary)),el('p',t(...test)),measures,sourceLinks(docs)];
  if (studio) {
    const handoff=el('div'); handoff.className='global-studio';
    handoff.append(sourceLinks([studio]),el('p',t('由运营人登录平台账号上传、发布和查看数据。','Sign in to your channel to upload, publish and review the results.')));
    content.push(handoff);
  }
  if (route==='distribution' && distributionPortal) {
    const handoff=el('div'); handoff.className='global-studio';
    handoff.append(sourceLinks([distributionPortal]),el('p',t(...distributionPortal.detail)));
    content.push(handoff);
  }
  return content;
}

function renderLaunchTools(route,market,channel) {
  const key=marketKey(market);
  const development=route==='development';
  const english=['us','uk'].includes(key);
  by('channel-plan').replaceChildren(...platformPanel(channel,route));
  by('export-cases').replaceChildren(...exportCases.map(entry=>{
    const card=el('article'); card.append(el('h3',entry.title),el('p',t(...entry.caption)),el('p',t(...entry.takeaway)),sourceLinks(entry.sources));
    return card;
  }));
  by('localization-copy').textContent=development
    ? t('用同一原文做两版本地化，验证主角、选择和代价能否被目标观众独立复述。','Draft two localized versions of the same scene. Check whether target viewers can explain the character’s choice and its cost.')
    : t('用同一时码做两版字幕，记录手机端读不完或误解关系的位置。','Test two caption treatments at the same timecodes. Log unreadable lines and misunderstood relationships on mobile.');
  by('prompt-studio').href=launchLink('prompt-studio',key,channel,route);
  by('english-brief').hidden=!(english && development && channel!=='direct');
  by('english-brief').href=launchLink('cooperation',key,channel,route);
  by('develop-links').hidden=!(english && development);
  by('market-limit').hidden=english;
  by('market-limit').textContent=t('此语种提供市场验证、工作单和本地化任务。正式采购简报目前支持美国和英国英语。','This locale supports discovery, the worksheet and the localization task. The acquisition brief supports US and UK English.');
}

function render() {
  if (by('desk').hidden) return;
  by('desk').classList.toggle('global-missing',!active);
  if (!active) {
    by('work').value=''; by('note').value=''; by('download').disabled=true;
    by('source-status').textContent=t('书架中找不到这部作品。可返回书架重新选择。','This title is unavailable. Choose a work from the shelf.');
    showPicker(); by('picker').selectedIndex=-1;
    return;
  }
  const {route,market,channel}=active;
  const profile=marketProfiles[marketKey(market)];
  by('work').readOnly=active.kind!=='manual';
  by('work').value=active.title;
  by('market').replaceChildren(...Object.values(marketProfiles).map(record=>new Option(t(...record.label),record.locale)));
  by('market').value=market;
  by('channel').replaceChildren(...Object.entries(distributionChannels).map(([id,record])=>new Option(record.labels?t(...record.labels):record.name,id)));
  by('channel').value=channel;
  by('note').value=active.notes[noteKey(active)] || '';
  showPicker();
  const plan=globalRoutes[route];
  for (const button of by('options').querySelectorAll('button')) {
    button.textContent=t(...globalRoutes[button.value].name);
    button.setAttribute('aria-pressed',String(button.value===route));
  }
  by('source-status').textContent=active.kind==='ref'?t('公开书目参考 · 开发与发行权待核','Public reference · rights require confirmation'):t(...kinds[active.kind]);
  const rows=[
    [t('需要持有','Starting material'),plan.asset],[t('接洽对象','Buyer role'),plan.recipient],
    [t('送审材料','Materials'),plan.materials],[t('验证方法','Test'),plan.test],
    [t('观众假设','Audience hypothesis'),profile.audience],[t('市场试读','Market check'),profile.validate],
    [t('授权范围','Rights'),plan.rights],[t('希望买方决定','Decision sought'),plan.decision],
  ];
  by('plan').replaceChildren(...rows.flatMap(([label,content])=>[el('dt',label),el('dd',t(...content))]));
  by('market-source').replaceChildren(...(profile.marketDataSource ? [sourceLinks([profile.marketDataSource])] : []));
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
  by('distribution-note').hidden=route!=='distribution';
  renderLaunchTools(route,market,channel);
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
    if (availableMarkets.has(carried.market)) active.market=carried.market;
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
by('channel').onchange=()=>{active.channel=by('channel').value;remember();render();};
by('note').oninput=()=>{active.notes[noteKey(active)]=by('note').value;remember();};
by('download').onclick=()=>{
  if (!currentWork()) return;
  const {route,market,channel}=active;
  const body=routeBrief(route,market,currentWork(),by('note').value,marketCases.filter(c=>c.route===route),channel);
  downloadText('market-worksheet-'+market+'-'+route+'.txt',body);
};
by('prompt-download').onclick=()=>{
  if (!active) return;
  const {route,market,channel}=active;
  const body=localizationTask({market:marketKey(market),channel,route},t(0,1));
  downloadText('ai-localization-'+market+'-'+channel+'.txt',body);
};
document.addEventListener('global:work',event=>{
  const source=event.detail;
  if (source && ['project','manuscript','listing'].includes(source.kind) && typeof source.id==='string' && source.id && typeof source.title==='string') carried=source;
});
document.addEventListener('desk:view',event=>{if(event.detail==='global-desk') enter();});
document.addEventListener('desk:language',()=>{if(!by('desk').hidden){if(active) remember();render();}});
enter();
