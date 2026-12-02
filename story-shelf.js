import {registerCopy,t} from './language.js';
import {storyShelf} from './story-shelf-data.mjs';
import {makePickButton} from './shelf-picks.js';

registerCopy({'我最想拍的一场（选填）':'The scene I would film first (optional)',
  '发布后，作品简介和 GitHub 署名对所有人可见。原稿、联系方式和许可文件请私下保留。':'Your synopsis and GitHub handle will be public. Keep the manuscript, contact details and rights documents private.',
  '我允许作品直接上架，并接受采购方在公开投稿页具名洽谈。仅需编辑初评时可留空。':'I agree to list the project directly and to public, named inquiries on the submission. Leave unchecked for editorial review only.'});

const pageSize=6;
const modes={all:['全部','All works'],direct:['可直接对接','Contactable'],submission:['作者来稿','Submissions'],reference:['参考书目','References']};
const param={page:'shelfPage',type:'shelfType',q:'shelfQuery',genre:'shelfGenre',format:'shelfFormat'};
const openGenres={逆袭:'Comeback',甜宠:'Romance',悬疑:'Mystery',现实:'Realism',古装:'Period',喜剧:'Comedy',其他:'Other'};
const openFormats={'真人竖屏短剧':'Live-action vertical drama','AIGC 竖屏短剧':'AI vertical drama','动画 / 漫剧':'Animation / motion comic','影视短片':'Short film','待定':'Open format'};
const el=(tag,copy,cls)=>{const e=document.createElement(tag);if(copy)e.textContent=copy;if(cls)e.className=cls;return e;};
function a(text,href,cls) {const e=el('a',text,cls);e.href=href;return e;}
function button(text,cls) {const b=el('button',text,cls);b.type='button';return b;}
function params() {
  const data=new URLSearchParams(location.search);
  const type=data.get(param.type);
  return {type:Object.hasOwn(modes,type)?type:'all',page:Math.max(1,parseInt(data.get(param.page),10)||1),
    q:(data.get(param.q)||'').slice(0,100),genre:data.get(param.genre)||'',format:data.get(param.format)||''};
}
function urlFor(next,hash='#exchange') {
  const url=new URL(location.href);
  for (const [key,name] of Object.entries(param)) {
    if (!next[key] || key==='page' && next.page===1 || key==='type' && next.type==='all') url.searchParams.delete(name);
    else url.searchParams.set(name,next[key]);
  }
  url.hash=hash;
  return url;
}
function getOpen(row,stale) {
  return {key:'issue:'+row.number,id:String(row.number),title:row.title,author:row.authorAlias,genre:row.genre,format:row.format,
    en:{genre:openGenres[row.genre],format:openFormats[row.format]},hook:row.review?.recommendation || row.scenePitch || row.synopsis,source:row,
    direct:!!row.contactUrl && !stale,href:'#exchange-title-'+row.number};
}
function val(row,key) {return t(row[key]||'',row.en?.[key] || row[key] || '');}
function artwork(row) {
  const cover=el('div','','shelf-art');
  if(row.frame) {
    const img=el('img');
    img.src=new URL(row.frame,import.meta.url).href;img.alt='';img.loading='lazy';img.decoding='async';
    cover.classList.add('has-still');
    if(row.frame.includes('qianjinmou'))cover.classList.add('portrait-still');
    cover.append(img);
    if(row.frameLabel)cover.append(el('span',val(row,'frameLabel'),'shelf-caption'));
  } else {
    const tone=Array.from(row.key).reduce((sum,c)=>sum+c.codePointAt(0),0)%4;
    cover.classList.add('shelf-jacket','tone-'+tone);
    const title=el('span',row.title,'shelf-cover-title'),credit=el('small',row.author,'shelf-cover-author');
    title.setAttribute('aria-hidden','true');credit.setAttribute('aria-hidden','true');
    cover.append(title,credit);
  }
  return cover;
}
function card(row) {
  const item=el('article','','shelf-card');
  const coverLink=a('',row.href,'shelf-card-link');
  coverLink.setAttribute('aria-label',t('查看作品 ','Open work ')+row.title);
  const meta=el('div','','shelf-meta');
  meta.append(el('span',row.source ? row.direct ? t('可直接对接','Contactable') : t('作者来稿','Submission') : t('参考书目','Reference'),row.direct?'shelf-direct':''));
  if(row.genre) meta.append(el('span',val(row,'genre')));
  if(row.format) meta.append(el('span',val(row,'format')));
  const body=el('div','','shelf-copy');
  const heading=el('h3',row.title);
  body.append(meta,heading,el('div',row.author,'shelf-author'),el('p',val(row,'hook'),'shelf-hook'));
  coverLink.append(artwork(row),body);
  item.append(coverLink,makePickButton(row.key));
  return item;
}
function external(title,href) {
  let url;
  try {url=new URL(href);}catch{return null;}
  if(url.protocol!=='https:' || url.username || url.password)return null;
  const link=a(title+' ↗',url.href);link.target='_blank';link.rel='noopener noreferrer';return link;
}
function field(label,content) {
  const group=el('div');
  group.append(el('dt',label),el('dd',content));
  return group;
}

export function mountStoryShelf(root) {
  const refs=storyShelf.map(row=>({...row,key:'ref:'+row.id,href:'#exchange-ref-'+row.id}));
  let open=[],status='loading',typing=false,activeRef='',openedHere=false,lookupId='';
  const head=el('header','','shelf-heading');
  const title=el('h2'), picks=a('','#exchange-picks','shelf-picks-link');
  const pickLabel=el('span'),pickCount=el('span','0');pickCount.dataset.pickCount='';picks.append(pickLabel,pickCount);head.append(title,picks);
  const tools=el('div','','shelf-tools');
  const search=el('input');search.type='search';search.maxLength=100;search.autocomplete='off';
  const makeSelect=()=>{const wrap=el('label'),label=el('span'),select=el('select');wrap.append(label,select);return {wrap,label,select};};
  const genre=makeSelect(),format=makeSelect();
  tools.append(search,genre.wrap,format.wrap);
  const line=el('div','','shelf-line'), tabs=el('div','','shelf-tabs'), count=el('span','','shelf-count');
  count.setAttribute('role','status');
  const modeButtons={};
  for(const key of Object.keys(modes)){const b=button('','shelf-tab');b.onclick=()=>change({type:key,page:1});tabs.append(b);modeButtons[key]=b;}
  line.append(tabs,count);
  const grid=el('div','','shelf-grid'),nav=el('nav','','shelf-pagination');
  const dialog=el('dialog','','shelf-dialog');dialog.setAttribute('aria-labelledby','shelf-ref-title');
  root.replaceChildren(head,tools,line,grid,nav,dialog);
  function applyUrl(url,replace=false) {
    const oldURL=location.href,oldHash=location.hash;
    if(oldURL!==url.href)history[replace?'replaceState':'pushState'](null,'',url);
    if(oldHash!==location.hash)window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:url.href}));
  }
  function change(values,replace=false) {applyUrl(urlFor({...params(),...values}),replace);render();}
  function closeRef() {
    if(openedHere){openedHere=false;history.back();}
    else {applyUrl(urlFor(params()),true);syncRoute();}
  }
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();closeRef();});
  dialog.onclick=ev=>{if(ev.target===dialog){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)closeRef();}};
  grid.onclick=ev=>{if(ev.target.closest('a')?.hash?.startsWith('#exchange-ref-') && !ev.ctrlKey && !ev.metaKey)openedHere=true;};
  function showRef(row) {
    const top=el('header','','shelf-dialog-head'),close=button('×','shelf-close');
    close.setAttribute('aria-label',t('关闭作品详情','Close work details'));close.onclick=closeRef;
    const title=el('h2',row?.title || t('未找到这条参考书目','Reference not found'));title.id='shelf-ref-title';
    top.append(title,close);
    dialog.replaceChildren(top);
    if(row) {
      const meta=el('p',[row.author,val(row,'genre'),val(row,'format'),t('参考书目','Reference work')].filter(Boolean).join(' · '),'shelf-dialog-meta');
      const list=el('dl','','shelf-evidence');
      for(const [name,key] of [[t('代表场景','Representative scene'),'scene'],[t('改编看点','Adaptation potential'),'hook'],[t('制作与证据边界','Production and evidence limits'),'limit'],[t('依据','Evidence'),'evidence']]) {
        if(row[key])list.append(field(name,val(row,key)));
      }
      const footer=el('div','','shelf-sources');
      const main=external(val(row,'sourceLabel')||t('来源','Source'),row.sourceUrl);
      if(main)footer.append(main);
      for(const source of row.sources || []){if(source.url===row.sourceUrl)continue;const cited=external(t(source.label,source.en||source.label),source.url);if(cited)footer.append(cited);}
      if(row.detailHref)footer.append(a(t('查看完整镜头对照 →','Full scene comparison →'),row.detailHref));
      footer.append(a(t('查看出海路径','Explore international routes'),'#global-desk/ref/'+row.id));
      const lookup=button(t('按本作查知乎资料','Look up this title on Zhihu'),'ex-text');
      lookup.onclick=()=>{lookupId=row.id;dialog.close();document.dispatchEvent(new CustomEvent('shelf:open-zhihu',{detail:{title:row.title}}));};
      footer.append(lookup);
      dialog.append(meta,artwork(row),list,footer);
    }
    if(!dialog.open){dialog.showModal();close.focus({preventScroll:true});}
  }
  function syncRoute() {
    const hash=location.hash;
    const id=hash.startsWith('#exchange-ref-')?hash.slice('#exchange-ref-'.length):'';
    if(lookupId!==id)lookupId='';
    if(id && lookupId!==id)showRef(refs.find(row=>row.id===id));
    else if(dialog.open){dialog.close();openedHere=false;}
    if(activeRef!==id){
      activeRef=id;
      const selected=refs.find(row=>row.id===id);
      document.dispatchEvent(new CustomEvent('shelf:source',{detail:selected?{id,title:selected.title}:null}));
    }
  }
  function options(select,rows,key,current,all) {
    const items=new Map(rows.filter(x=>x[key]).map(row=>[row[key],val(row,key)]));
    if(current&&!items.has(current))items.set(current,current);
    select.replaceChildren(new Option(all,''),...Array.from(items,([value,text])=>new Option(text,value)));
    select.value=current;
  }
  function render() {
    const s=params(), rows=[...open,...refs], query=s.q.toLocaleLowerCase().trim();
    title.textContent=t('作品书架','Story catalog');pickLabel.textContent=t('选片夹','Shortlist');
    search.placeholder=t('搜索书名、作者或改编看点','Search title, author or adaptation angle');
    search.setAttribute('aria-label',search.placeholder);if(search.value!==s.q)search.value=s.q;
    genre.label.textContent=t('题材','Genre');format.label.textContent=t('形态','Format');
    options(genre.select,rows,'genre',s.genre,t('全部题材','All genres'));
    options(format.select,rows,'format',s.format,t('全部形态','All formats'));
    for(const [key,b] of Object.entries(modeButtons)){b.textContent=t(...modes[key]);b.setAttribute('aria-pressed',String(s.type===key));}
    const matches=rows.filter(row=>{
      if(s.type==='direct' && !row.direct || s.type==='submission' && !row.source || s.type==='reference' && row.source)return false;
      if(s.genre && row.genre!==s.genre || s.format && row.format!==s.format)return false;
      return !query || [row.title,row.author,row.genre,row.format,row.hook,row.scene,row.en?.genre,row.en?.format,row.en?.hook,row.en?.scene].join(' ').toLocaleLowerCase().includes(query);
    });
    const pages=Math.max(1,Math.ceil(matches.length/pageSize)),page=Math.min(s.page,pages);
    if(page!==s.page && status!=='loading') applyUrl(urlFor({...s,page},location.hash),true);
    count.textContent=t('共 '+matches.length+' 部',matches.length+' works');
    grid.replaceChildren(...matches.slice((page-1)*pageSize,page*pageSize).map(card));
    if(!matches.length) {
      const clear=button(t('查看全部作品','Show all works'),'ex-text');clear.onclick=()=>change({q:'',genre:'',format:'',type:'all',page:1});
      const empty=el('div','','shelf-empty');
      let text=t('没有符合条件的作品。','No works match these filters.');
      if(!s.q&&!s.genre&&!s.format&&['direct','submission'].includes(s.type))text=status==='loading'?t('正在读取公开来稿…','Loading submissions…'):status==='error'?t('来稿目录暂时不可用。','The submissions catalog is unavailable.'):s.type==='direct'?t('暂无接受公开对接的作品。','No works currently accept direct inquiries.'):t('暂无公开来稿。','No public submissions yet.');
      empty.append(el('p',text),clear,a(t('作者投稿 ↗','Submit a story ↗'),'#exchange-submit'));grid.append(empty);
    }
    nav.replaceChildren();nav.hidden=pages<2;nav.setAttribute('aria-label',t('作品分页','Catalog pages'));
    function pageLink(dest,text,name) {
      const link=a(text,urlFor({...s,page:dest}).href);
      link.setAttribute('aria-label',name);
      if(dest===page)link.setAttribute('aria-current','page');
      link.onclick=event=>{
        if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
        event.preventDefault();change({page:dest});
        if(head.getBoundingClientRect().top<0)head.scrollIntoView({block:'start'});
        nav.querySelector('[aria-current]')?.focus({preventScroll:true});
      };
      return link;
    }
    if(pages>1) {
      const p=t('上一页','Previous page'),n=t('下一页','Next page');
      if(page>1)nav.append(pageLink(page-1,'‹',p));
      for(let i=1;i<=pages;i++)if(i===1||i===pages||Math.abs(page-i)<=2)nav.append(pageLink(i,String(i),t('第 '+i+' 页','Page '+i)));
      if(page<pages)nav.append(pageLink(page+1,'›',n));
    }
    syncRoute();
    document.dispatchEvent(new Event('shelf:rendered'));
  }
  search.oninput=()=>{change({q:search.value,page:1},typing);typing=true;};
  search.onblur=()=>{typing=false;};
  genre.select.onchange=()=>change({genre:genre.select.value,page:1});
  format.select.onchange=()=>change({format:format.select.value,page:1});
  root.addEventListener('click',event=>{
    const href=event.target.closest('a')?.hash;
    if(lookupId && href===location.hash && href.startsWith('#exchange-ref-')){lookupId='';openedHere=false;syncRoute();}
  });
  window.addEventListener('popstate',render);window.addEventListener('hashchange',syncRoute);
  document.addEventListener('desk:language',render);
  render();
  return {syncRoute,setCatalog(entries,{state='ready',stale=false}={}){
    status=state;open=(entries||[]).map(row=>getOpen(row,stale||state!=='ready'));render();
  }};
}
