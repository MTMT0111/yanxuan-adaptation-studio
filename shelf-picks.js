import {t} from './language.js';
import {storyShelf} from './story-shelf-data.mjs';

const storeKey = 'story-shelf-picks-v1';
const limit = 3;
const node = (tag,text='') => Object.assign(document.createElement(tag),{textContent:text});
function loadPicks() {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey));
    return Array.isArray(saved) ? [...new Set(saved.filter(key=>typeof key==='string' && /^(ref:[a-z0-9-]+|issue:[1-9]\d*)$/.test(key)))].slice(0,limit) : [];
  } catch { return []; }
}
let keys = loadPicks();

export function makePickButton(key) {
  const button = node('button');
  button.type = 'button';
  button.className = 'shelf-pick-button';
  button.dataset.shelfPick = key;
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');
  const use = document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href',new URL('./vendor/review-tools.svg',import.meta.url).href+'#Columns2');
  svg.append(use);
  button.append(svg);
  return button;
}

export function mountShelfPicks(shelf) {
  const tray = node('section');
  tray.id='exchange-picks';
  tray.className='shelf-picks';
  tray.hidden=true;
  shelf.after(tray);
  const announcement = node('p');
  announcement.className='sr-only';
  announcement.setAttribute('role','status');
  shelf.after(announcement);
  let listings = [], loaded = false;
  function book(key) {
    if (key.startsWith('ref:')) {
      const ref=storyShelf.find(item=>item.id===key.slice(4));
      if (!ref) return;
      const field = attr => t(ref[attr] || '',ref.en?.[attr] || ref[attr] || '');
      return {title:field('title'), label:t('研究参考','Research reference'),hook:field('hook'),
        scene:field('scene'), limit:field('limit'), genre:field('genre'), url:ref.sourceUrl, path:'#exchange-ref-'+ref.id};
    }
    const entry=listings.find(row=>'issue:'+row.number===key);
    if (entry) return {title:entry.title,label:entry.contactUrl?t('作者开放洽谈','Author open to discussion'):t('公开来稿','Public submission'),
      hook:entry.review?.recommendation || entry.synopsis,scene:entry.review?.pilot || entry.scenePitch,limit:entry.review?.constraints,
      genre:entry.genre,url:entry.sourceUrl || entry.url,path:'#exchange-title-'+entry.number};
  }
  const fields=()=>[['genre',t('题材','Genre')],['hook',t('改编看点','Adaptation hook')],['scene',t('建议试拍场','Pilot scene')],['limit',t('制作条件与待核项','Production considerations')]];
  function updateButtons() {
    for (const b of document.querySelectorAll('[data-shelf-pick]')) {
      const key=b.dataset.shelfPick, picked=keys.includes(key);
      const name=book(key)?.title || '';
      const action=picked?t('移出选片夹','Remove from shortlist'):t('加入选片夹','Add to shortlist');
      b.setAttribute('aria-pressed',String(picked));
      b.setAttribute('aria-label',[action,name].filter(Boolean).join(' · '));
      b.title=keys.length>=limit && !picked ? t('选片夹已满，最多比较三部','Shortlist full, compare up to three titles') : action;
    }
    for (const badge of document.querySelectorAll('[data-pick-count]')) badge.textContent=String(keys.length);
  }
  function download() {
    const sections=keys.map(book).filter(Boolean).map(b=>[
      b.title+' · '+b.label,...fields().map(([attr,caption])=>caption+' · '+(b[attr]||t('待核实','Unconfirmed'))),
      t('原出处','Source')+' · '+b.url,
    ].join('\n'));
    if (!sections.length) return;
    const url=URL.createObjectURL(new Blob(['\uFEFF'+sections.join('\n\n')],{type:'text/plain;charset=utf-8'}));
    const a=node('a'); a.href=url; a.download=t('选片比较.txt','story-shortlist.txt'); a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function render() {
    updateButtons();
    tray.hidden=location.hash!=='#exchange-picks';
    if (tray.hidden) return;
    const head=node('header'), back=node('a',t('返回选片','Back to catalogue'));
    back.href='#exchange';
    head.append(node('h2',t('选片夹','Shortlist')),back);
    tray.replaceChildren(head);
    if (!keys.length) {tray.append(node('p',t('尚未选择作品。可从书目中加入最多三部进行比较。','Select up to three titles from the catalogue to compare.'))); return;}
    const grid=node('div'); grid.className='shelf-compare-grid';
    for (const key of keys) {
      const b=book(key), column=node('article');
      if (b) {
        const title=node('a',b.title); title.href=b.path;
        const heading=node('h3'); heading.append(title);
        column.append(node('small',b.label),heading);
        const dl=node('dl');
        for (const [attr,caption] of fields()) dl.append(node('dt',caption),node('dd',b[attr] || t('待核实','Unconfirmed')));
        column.append(dl);
      } else column.append(node('p',loaded?t('此条目当前不可见','This listing is unavailable'):t('等待目录同步','Waiting for catalogue')));
      const remove=node('button',t('移出','Remove')); remove.type='button'; remove.dataset.shelfPick=key;
      column.append(remove); grid.append(column);
    }
    const save=node('button',t('导出选片比较','Export comparison'));save.type='button'; save.disabled=!keys.some(key=>book(key)); save.onclick=download;
    tray.append(grid,save);
    updateButtons();
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest?.('[data-shelf-pick]');
    if (!button) return;
    const key=button.dataset.shelfPick;
    if (keys.includes(key)) keys=keys.filter(k=>k!==key);
    else if (keys.length<limit && book(key)) keys.push(key);
    else {
      announcement.textContent=t('最多可比较三部作品，请先在选片夹移出一部。','Remove a title from your shortlist to compare another.');
      return;
    }
    try { localStorage.setItem(storeKey,JSON.stringify(keys)); } catch {}
    announcement.textContent=t('选片夹已更新','Shortlist updated')+' · '+keys.length;
    render();
  });
  document.addEventListener('exchange:catalog',e=>{
    if (e.detail?.state==='ready') {listings=e.detail.result.entries; loaded=true; render();}
  });
  window.addEventListener('storage',e=>{if(e.key===storeKey){keys=loadPicks();render();}});
  window.addEventListener('hashchange',render);
  document.addEventListener('desk:language',render);
  document.addEventListener('shelf:rendered',updateButtons);
  render();
  return tray;
}
