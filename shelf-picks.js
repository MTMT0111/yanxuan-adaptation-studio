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

export function makePickButton(key,showLabel=false) {
  const button = node('button');
  button.type = 'button';
  button.className = 'shelf-pick-button';
  button.dataset.shelfPick = key;
  const mark=node('i','+');mark.setAttribute('aria-hidden','true');button.append(mark);
  if(showLabel)button.append(node('span'));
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
  let listings = [], loaded = false, differencesOnly = false;
  let messageTimer;
  function book(key) {
    if (key.startsWith('ref:')) {
      const ref=storyShelf.find(item=>item.id===key.slice(4));
      if (!ref) return;
      const field = attr => t(ref[attr] || '',ref.en?.[attr] || ref[attr] || '');
      return {title:field('title'), author:ref.author, label:t('参考书目','Reference work'),
        status:t('仅供研究，未登记可洽谈权利','Research only. No rights offer listed.'),hook:field('hook'),
        image:ref.frame || ref.cover, format:field('format'),scene:field('scene'), limit:field('limit'), genre:field('genre'), url:ref.sourceUrl, path:'#exchange-ref-'+ref.id};
    }
    const entry=listings.find(row=>'issue:'+row.number===key);
    if (entry) return {title:entry.title,author:entry.authorAlias,format:entry.format,label:t('公开来稿','Public submission'),
      status:entry.contactUrl && entry.authorLogin?t('投稿时同意公开联系，当前状态见详情','Public inquiries were enabled at submission. Check the title for current status.'):t('公开来稿，联系条件见详情','Public submission. Consult its profile for inquiry terms.'),
      hook:entry.review?.recommendation || entry.synopsis,scene:entry.review?.pilot || entry.scenePitch,limit:entry.review?.constraints,
      genre:entry.genre,url:entry.sourceUrl || entry.url,path:'#exchange-title-'+entry.number};
  }
  const fields=()=>[
    ['status',t('合作状态','Rights availability')],['format',t('作品形态','Format')],['genre',t('题材','Genre')],
    ['hook',t('改编看点','Adaptation hook')],['scene',t('建议试拍场','Pilot scene')],['limit',t('制作条件与待核项','Production considerations')],
  ];
  function updateButtons() {
    for (const b of document.querySelectorAll('[data-shelf-pick]')) {
      const key=b.dataset.shelfPick, picked=keys.includes(key);
      const name=book(key)?.title || '';
      const action=picked?t('移出选片夹','Remove from shortlist'):t('加入选片夹','Add to shortlist');
      b.setAttribute('aria-pressed',String(picked));
      b.setAttribute('aria-label',[action,name].filter(Boolean).join(' · '));
      b.title=keys.length>=limit && !picked ? t('选片夹已满，最多比较三部','Shortlist full, compare up to three titles') : action;
      const mark=b.querySelector('i');
      if(mark)mark.textContent=picked?'✓':'+';
      const caption=b.querySelector('span');
      if(caption)caption.textContent=picked?t('已加入选片夹','Shortlisted'):action;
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
  function savedWork(key,info,unavailable) {
    const item=node('li');item.className='picks-item';
    if(info){
      const work=node('a');work.href=info.path;work.className='picks-work';
      if(info.image){
        const frame=node('span');frame.className='picks-frame';
        const img=node('img');img.alt='';img.src=new URL(info.image,import.meta.url).href;frame.append(img);work.append(frame);
      }
      const copy=node('span');copy.className='picks-byline';
      copy.append(node('small',info.label),node('strong',info.title),node('span',info.author));work.append(copy);item.append(work);
    } else item.append(node('p',unavailable));
    const remove=node('button',t('移出','Remove'));
    remove.type='button';remove.dataset.shelfPick=key;remove.className='picks-remove';item.append(remove);
    return item;
  }
  function render() {
    updateButtons();
    tray.hidden=location.hash!=='#exchange-picks';
    if (tray.hidden) return;
    const head=node('header'), back=node('a',t('浏览作品目录','Browse catalogue'));
    back.href='#exchange-catalogue';
    const title=node('div');
    title.append(node('h2',t('选片夹','Shortlist')),node('p',t('已选 '+keys.length+' / '+limit+' 部','Selected '+keys.length+' / '+limit+' titles')));
    head.append(title);tray.replaceChildren(head);
    if (!keys.length) {
      const empty=node('section'); empty.className='picks-empty';
      back.className='ex-solid';
      empty.append(node('h3',t('还没有选入作品','Your shortlist is empty')),
        node('p',t('在作品卡上点加号，可收藏最多三部作品，对照它们的试拍场景与合作条件。','Save up to three titles using the plus on a catalogue card to compare pilot scenes and inquiry terms.')),back);
      tray.append(empty);return;
    }
    const save=node('button',t('导出比较','Export comparison'));save.type='button'; save.disabled=!keys.some(key=>book(key));save.onclick=download;
    head.append(back,save);
    const books=keys.map(book);
    const unavailable=loaded?t('此条目当前不可见','This listing is unavailable'):t('等待目录同步','Waiting for catalogue');
    const works=node('ul');works.className='picks-works';works.setAttribute('aria-label',t('已选作品','Saved titles'));
    works.append(...keys.map((key,i)=>savedWork(key,books[i],unavailable)));tray.append(works);
    const countKnown=books.filter(Boolean).length;
    const displayDiff=differencesOnly && countKnown>1;
    const comparison=node('section'); comparison.className='picks-sheet';
    const tools=node('div');tools.className='picks-toolbar';
    const controls=node('label'), different=node('input');
    different.type='checkbox';different.checked=displayDiff;different.disabled=countKnown<2;
    different.onchange=()=>{differencesOnly=different.checked;render();tray.querySelector('.picks-toolbar input')?.focus({preventScroll:true});};
    controls.append(different,document.createTextNode(t('只看差异','Show differences only')));
    tools.append(node('h3',t('作品对照','Title comparison')),controls);
    const scroll=node('div'); scroll.className='picks-scroll';
    const table=node('table');table.className='picks-table';table.setAttribute('aria-label',t('作品对照表','Title comparison table'));
    const headings=table.createTHead().insertRow(),keyHead=node('th',t('作品','Title'));
    keyHead.scope='col';headings.append(keyHead);
    for (const info of books) {
      const cell=node('th',info?.title || unavailable);cell.scope='col';headings.append(cell);
    }
    const mobile=node('dl');mobile.className='picks-reading';
    const tbody=table.createTBody();
    for(const [attr,caption] of fields()){
      const values=books.map(b=>b?b[attr]||t('待核实','Unconfirmed'):'—');
      if(displayDiff && values.every(v=>v===values[0]))continue;
      const row=tbody.insertRow(),header=node('th',caption);header.scope='row';row.append(header);
      const group=node('div');group.append(node('dt',caption));
      for(const [i,value] of values.entries()){
        row.append(node('td',value));
        const entry=node('dd');
        if(books.length>1)entry.append(node('strong',books[i]?.title || unavailable));
        entry.append(node('p',value));group.append(entry);
      }
      mobile.append(group);
    }
    scroll.append(table);comparison.append(tools,scroll,mobile);tray.append(comparison);
    updateButtons();
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest?.('[data-shelf-pick]');
    if (!button) return;
    const key=button.dataset.shelfPick;
    const removedColumn=tray.contains(button) ? keys.indexOf(key) : -1;
    if (keys.includes(key)) keys=keys.filter(k=>k!==key);
    else if (keys.length<limit && book(key)) keys.push(key);
    else {
      const message=t('选片夹已满，移出一部后可继续添加。','Your shortlist is full. Remove a title to add another.');
      announcement.textContent=message;
      let feedback=document.querySelector('.shelf-feedback');
      if(!feedback){feedback=node('aside');feedback.className='shelf-feedback';}
      (button.closest('dialog') || shelf).append(feedback);
      const go=node('a',t('查看选片夹','View shortlist'));go.href='#exchange-picks';
      feedback.replaceChildren(node('span',message),go);
      clearTimeout(messageTimer);messageTimer=setTimeout(()=>feedback.remove(),5000);
      return;
    }
    try { localStorage.setItem(storeKey,JSON.stringify(keys)); } catch {}
    announcement.textContent=t('选片夹已更新','Shortlist updated')+' · '+keys.length;
    render();
    if(removedColumn>=0){
      const next=tray.querySelectorAll('.picks-remove')[Math.min(removedColumn,keys.length-1)] || tray.querySelector('.picks-empty a');
      next?.focus({preventScroll:true});
    }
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
