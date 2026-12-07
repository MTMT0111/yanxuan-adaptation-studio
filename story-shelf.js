import {registerCopy,t} from './language.js';
import {storyShelf} from './story-shelf-data.mjs';
import {makePickButton} from './shelf-picks.js';
import {GUIDE_OPTIONS} from './guide-state.mjs';
import {guideListingFacets, guideReferenceFacets} from './guide-matcher.mjs';
import {watchGuidePrefill} from './guide-prefill.js';

registerCopy({'我最想拍的一场（选填）':'The scene I would film first (optional)',
  '发布后，作品简介和 GitHub 署名对所有人可见。原稿、联系方式和许可文件请私下保留。':'Your synopsis and GitHub handle will be public. Keep the manuscript, contact details and rights documents private.',
  '我允许作品直接上架，并接受采购方在公开投稿页具名洽谈。仅需编辑初评时可留空。':'I agree to list the project directly and to public, named inquiries on the submission. Leave unchecked for editorial review only.'});

const pageSize=6;
const modes={all:['全部作品','All works'],direct:['开放洽谈','Open to inquiries'],submission:['作者来稿','Submissions'],reference:['参考书目','References']};
const param={page:'shelfPage',type:'shelfType',q:'shelfQuery',genre:'shelfGenre',format:'shelfFormat',sort:'shelfSort',
  guideGenre:'shelfGuideGenre',guideFormat:'shelfGuideFormat',guideMarket:'shelfGuideMarket',guideCost:'shelfGuideCost'};
const sortModes={catalogue:['目录顺序','Default order'],scene:['有镜头对照优先','Scenes first'],title:['按作品名称','Title A–Z']};
const openGenres=Object.fromEntries([...Object.values(GUIDE_OPTIONS.genre),['喜剧','Comedy']]);
const openFormats={'真人竖屏短剧':'Live-action vertical drama','AIGC 竖屏短剧':'AI vertical drama','动画 / 漫剧':'Animation / motion comic','影视短片':'Short film','待定':'Open format'};
const el=(tag,copy,cls)=>{const e=document.createElement(tag);if(copy)e.textContent=copy;if(cls)e.className=cls;return e;};
function a(text,href,cls) {const e=el('a',text,cls);e.href=href;return e;}
function button(text,cls) {const b=el('button',text,cls);b.type='button';return b;}
function params() {
  const data=new URLSearchParams(location.search);
  const type=data.get(param.type);
  const guideFormat=data.get(param.guideFormat),guideMarket=data.get(param.guideMarket);
  return {type:Object.hasOwn(modes,type)?type:'all',page:Math.max(1,parseInt(data.get(param.page),10)||1),
    q:(data.get(param.q)||'').slice(0,100),genre:data.get(param.genre)||'',format:data.get(param.format)||'',
    guideGenre:(data.get(param.guideGenre)||'').split(',').filter(key=>key!=='any' && Object.hasOwn(GUIDE_OPTIONS.genre,key)).join(','),
    guideFormat:Object.hasOwn(GUIDE_OPTIONS.format,guideFormat)?guideFormat:'',
    guideMarket:guideMarket!=='any' && Object.hasOwn(GUIDE_OPTIONS.market,guideMarket)?guideMarket:'',
    guideCost:data.get(param.guideCost)==='low-cost'?'low-cost':'',
    sort:Object.hasOwn(sortModes,data.get(param.sort))?data.get(param.sort):'catalogue'};
}
function urlFor(next,hash='#exchange') {
  const url=new URL(location.href);
  for (const [key,name] of Object.entries(param)) {
    if (!next[key] || key==='page' && next.page===1 || key==='type' && next.type==='all' || key==='sort' && next.sort==='catalogue') url.searchParams.delete(name);
    else url.searchParams.set(name,next[key]);
  }
  url.hash=hash;
  return url;
}
function getOpen(row,stale) {
  const guideFacets=guideListingFacets(row);
  return {key:'issue:'+row.number,id:String(row.number),title:row.title,author:row.authorAlias,genre:row.genre,format:row.format,
    en:{genre:openGenres[row.genre],format:openFormats[row.format]},hook:row.review?.recommendation || row.scenePitch || row.synopsis,source:row,
    guideFacets,direct:guideFacets.open && !stale,href:'#exchange-title-'+row.number};
}
function val(row,key) {return t(row[key]||'',row.en?.[key] || row[key] || '');}
function artwork(row,showCaption=false) {
  const cover=el('div','','shelf-art'),img=el('img');
  const source=showCaption ? row.frame || row.cover : row.cover || row.frame;
  img.src=new URL(source,import.meta.url).href;img.alt='';img.loading='lazy';img.decoding='async';
  if(row.frame)cover.classList.add('has-still');
  if(row.frame?.includes('qianjinmou'))cover.classList.add('portrait-still');
  if(!showCaption && row.frame && row.cover && row.frame!==row.cover){
    const picture=el('picture'),compact=el('source');
    compact.media='(max-width: 540px)';compact.srcset=new URL(row.frame,import.meta.url).href;
    picture.append(compact,img);cover.append(picture);
  }else cover.append(img);
  if(showCaption && row.frameLabel)cover.append(el('span',val(row,'frameLabel'),'shelf-caption'));
  else if(showCaption && row.coverCredit){
    const {label,en,url}=row.coverCredit;
    const credit=external(t(label,en),url);
    if(credit){credit.className='shelf-caption';cover.append(credit);}
  }
  return cover;
}
function card(row) {
  const hasArt=Boolean(row.frame || row.cover);
  const item=el('article','','shelf-card'+(hasArt?'':' shelf-card--text'));
  const coverLink=a('',row.href,'shelf-card-link');
  coverLink.setAttribute('aria-label',t('查看作品 ','Open work ')+val(row,'title'));
  const status=row.source ? row.direct?t('开放洽谈','Open to inquiries'):t('作者来稿','Submission'):t('参考书目','Reference');
  const badge=el('span',status,'shelf-availability'+(row.direct?' is-available':''));
  if(row.coverCredit && row.format==='盐言公开试读')badge.append(t(' · 试读页配图',' · Preview artwork'));
  badge.id='shelf-status-'+row.key.replace(':','-');
  coverLink.setAttribute('aria-describedby',badge.id);
  const body=el('div','','shelf-copy');
  if(hasArt)coverLink.append(artwork(row));
  body.append(badge);
  body.append(
    el('h3',val(row,'title')),
    el('p',val(row,'author'),'shelf-author'),
    el('div',[val(row,'genre'),val(row,'format')].filter(Boolean).join(' · '),'shelf-meta')
  );
  body.append(el('p',val(row,'hook'),'shelf-hook'));
  if(!hasArt) {
    const action=el('span',row.source?t('查看来稿','View submission'):t('查看作品资料','View work'),'catalogue-card-action');
    const arrow=el('span','↗');
    arrow.setAttribute('aria-hidden','true');
    action.append(arrow);
    body.append(action);
  }
  coverLink.append(body);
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
  const refs=storyShelf.map(row=>({...row,key:'ref:'+row.id,href:'#exchange-ref-'+row.id,guideFacets:guideReferenceFacets(row)}));
  let open=[],status='loading',catalogStale=false,typing=false,activeRef='',lookupId='',pendingRefFocus='';
  let refBackPending=false;
  const head=el('header','','catalogue-heading');head.id='catalogue-browser';head.tabIndex=-1;
  const title=el('h2');
  head.append(title);
  const layout=el('div','','catalogue-layout');
  const sidebar=el('aside','','catalogue-sidebar'),filter=el('details','','catalogue-filters'),filterCaption=el('summary');
  const narrow=matchMedia('(max-width: 760px)');
  const facets=el('div','','catalogue-facets'),reset=button('','ex-text'),done=button('','ex-solid');
  const facetNav=el('div','','catalogue-facet-nav'),filterActions=el('div','','catalogue-filter-actions');
  let mobileFacet='genre';
  function closeFilters(){
    filter.open=false;
    filterCaption.focus({preventScroll:true});
    if(head.getBoundingClientRect().top<0)head.scrollIntoView({block:'start'});
  }
  done.onclick=closeFilters;
  const clearFilters=()=>change({type:'all',q:'',genre:'',format:'',guideGenre:'',guideFormat:'',guideMarket:'',guideCost:'',page:1});
  reset.onclick=()=>{clearFilters();filterCaption.focus();};
  filterActions.append(reset,done);
  filter.append(filterCaption,facetNav,facets,filterActions);sidebar.append(filter);
  const results=el('div','','catalogue-results'),toolbar=el('div','','catalogue-tools');
  const searchLabel=el('label','','catalogue-search'),search=el('input');
  search.id='shelf-query';search.type='search';search.maxLength=100;search.autocomplete='off';
  searchLabel.append(search);
  const sortLabel=el('label','','catalogue-sort'),sort=el('select');
  sortLabel.append(sort);
  const count=el('span','','shelf-count');count.setAttribute('role','status');
  const chips=el('div','','catalogue-chips');
  const grid=el('div','','shelf-grid'),nav=el('nav','','shelf-pagination');
  toolbar.append(searchLabel,count,sortLabel);
  results.append(head,toolbar,chips,grid,nav);layout.append(sidebar,results);
  const dialog=el('dialog','','shelf-dialog');dialog.setAttribute('aria-labelledby','shelf-ref-title');
  const facetGroups={};
  function showFacet(key){
    mobileFacet=key;
    for(const [id,{group,toggle}] of Object.entries(facetGroups)){
      group.hidden=narrow.matches && id!==key;
      toggle.setAttribute('aria-pressed',String(id===key));
    }
  }
  function arrangeFilters(){
    filter.open=!narrow.matches;
    if(narrow.matches){
      head.append(count);
      toolbar.prepend(filter);
    }else{
      sidebar.append(filter);
      toolbar.insertBefore(count,sortLabel);
    }
    sidebar.hidden=narrow.matches;
    showFacet(mobileFacet);
  }
  root.replaceChildren(layout,dialog);
  for(const key of ['type','genre','format']){
    const group=el('fieldset'),legend=el('legend'),choices=el('div','','catalogue-options');
    const toggle=button('');
    group.id='catalogue-facet-'+key;toggle.setAttribute('aria-controls',group.id);
    toggle.onclick=()=>showFacet(key);
    group.append(legend,choices);facets.append(group);facetNav.append(toggle);
    facetGroups[key]={group,legend,choices,toggle};
  }
  arrangeFilters();
  narrow.addEventListener('change',arrangeFilters);
  facets.onchange=event=>{
    const input=event.target;
    if(input.matches('input[data-facet]')){
      const facet=input.dataset.facet;
      const guided={genre:'guideGenre',format:'guideFormat'}[facet];
      change({[facet]:input.value,...(guided?{[guided]:''}:{}),page:1});
    }
  };
  sort.onchange=()=>change({sort:sort.value,page:1});
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape' && narrow.matches && filter.open && filter.contains(event.target)){
      closeFilters();
    }
  });
  function applyUrl(url,replace=false,state=replace?history.state:null) {
    const oldURL=location.href,oldHash=location.hash;
    if(oldURL!==url.href)history[replace?'replaceState':'pushState'](state,'',url);
    if(oldHash!==location.hash)window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:url.href}));
  }
  function change(values,replace=false) {applyUrl(urlFor({...params(),...values},'#exchange-catalogue'),replace);render();}
  function closeRef() {
    if(refBackPending || !dialog.open)return;
    if(history.state?.shelfReference===location.hash) {
      refBackPending=true;
      history.back();
    } else applyUrl(urlFor(params()),true,null);
  }
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();closeRef();});
  dialog.onclick=ev=>{if(ev.target===dialog){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)closeRef();}};
  const catalogueBody=root.parentElement;
  catalogueBody.addEventListener('click',event=>{
    const hash=event.target.closest('.shelf-card-link,.picks-work')?.hash;
    if(event.defaultPrevented || !hash?.startsWith('#exchange-ref-') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
    event.preventDefault();
    if(hash===location.hash) {
      lookupId='';
      syncRoute();
    } else applyUrl(urlFor(params(),hash),false,{shelfReference:hash});
  });
  function showRef(row) {
    const close=button('×','shelf-close');
    close.setAttribute('aria-label',t('关闭作品详情','Close work details'));
    close.onclick=closeRef;
    const top=el('header','','shelf-dialog-head');
    top.append(el('span',t('作品档案','Title profile'),'dossier-label'),close);
    dialog.replaceChildren(top);
    const title=el('h2',row ? val(row,'title') : t('未找到这条参考书目','Reference not found'));
    title.id='shelf-ref-title';
    if(row) {
      const hero=el('div','','dossier-hero'), brief=el('section','','dossier-brief');
      const kind=el('p',t('参考书目','Reference work'),'dossier-state');
      const byline=el('p','','dossier-byline');
      byline.append(el('span',val(row,'author'),'dossier-author'),el('span',[val(row,'genre'),val(row,'format')].filter(Boolean).join(' · '),'dossier-meta'));
      brief.append(kind,title,byline,el('p',val(row,'hook'),'shelf-detail-hook'));
      const access=el('p',t('仅供改编研究，本站未登记可洽谈权利。','For adaptation research. No rights offer is listed here.'),'dossier-access');
      const primary=el('div','','shelf-dialog-actions');
      const main=external(val(row,'sourceLabel')||t('来源','Source'),row.sourceUrl);
      if(row.detailHref) primary.append(a(t('查看镜头对照','View scene study'),row.detailHref,'ex-solid'));
      else if(main){main.className='ex-solid';primary.append(main);}
      primary.append(makePickButton(row.key,true));
      const queueLink=a('','#exchange-picks','dossier-shortlist');
      queueLink.append(el('span',t('选片夹','Shortlist')),el('span','0'));
      queueLink.lastElementChild.dataset.pickCount='';
      primary.append(queueLink);
      brief.append(primary,access);
      if(row.frame || row.cover) hero.append(artwork(row,true));
      else hero.classList.add('dossier-text');
      hero.append(brief);
      const scene=el('section','','dossier-scene');
      scene.append(el('h3',t('代表场景','Representative scene')),el('p',val(row,'scene')));
      const production=el('section','','dossier-scene');
      production.append(el('h3',t('制作条件与待核项','Production considerations')),el('p',val(row,'limit')));
      const insights=el('div','','dossier-insights');insights.append(scene,production);
      const notes=el('details','','shelf-research'),summary=el('summary',t('研究依据与来源','Research notes and sources'));
      const footer=el('div','','shelf-sources');
      if(main && row.detailHref)footer.append(main);
      for(const source of row.sources || []){
        if(source.url===row.sourceUrl)continue;
        const cited=external(t(source.label,source.en||source.label),source.url);
        if(cited)footer.append(cited);
      }
      const lookup=button(t('按本作查知乎资料','Look up this title on Zhihu'),'ex-text');
      lookup.onclick=()=>{lookupId=row.id;dialog.close();document.dispatchEvent(new CustomEvent('shelf:open-zhihu',{detail:{id:row.id}}));};
      footer.append(lookup);
      notes.append(summary,el('p',val(row,'evidence')),footer);
      const trail=el('footer','','dossier-footer');
      trail.append(notes,a(t('查看出海路径','Explore international routes'),'#global-desk/ref/'+row.id));
      dialog.append(hero,insights,trail);
      document.dispatchEvent(new Event('shelf:rendered'));
    } else dialog.append(title);
    if(!dialog.open)dialog.showModal();
    if(!dialog.contains(document.activeElement))close.focus({preventScroll:true});
  }
  function syncRoute(refresh=false) {
    const hash=location.hash;
    const id=hash.startsWith('#exchange-ref-')?hash.slice('#exchange-ref-'.length):'';
    if(id!==activeRef)refBackPending=false;
    if(lookupId!==id)lookupId='';
    if(id && lookupId!==id) {
      pendingRefFocus='';
      if(!dialog.open || id!==activeRef || refresh===true)showRef(refs.find(row=>row.id===id));
    } else if(dialog.open) {
      dialog.close();
      pendingRefFocus=activeRef;
    }
    if(activeRef!==id){
      activeRef=id;
      const selected=refs.find(row=>row.id===id);
      document.dispatchEvent(new CustomEvent('shelf:source',{detail:selected?{id,title:selected.title}:null}));
    }
  }
  function matchesFilters(row,values,skip='') {
    if(skip!=='type' && ((values.type==='direct' && !row.direct) || (values.type==='submission' && !row.source) || (values.type==='reference' && row.source)))return false;
    if(skip!=='genre' && (values.genre && row.genre!==values.genre || values.guideGenre && !row.guideFacets.genres.some(key=>values.guideGenre.split(',').includes(key))))return false;
    if(skip!=='format' && (values.format && row.format!==values.format || values.guideFormat && !row.guideFacets.formats.some(key=>key===values.guideFormat || key==='short-film' && values.guideFormat==='film-series')))return false;
    if(values.guideMarket && !row.guideFacets.markets.includes(values.guideMarket))return false;
    const query=values.q.trim().toLocaleLowerCase();
    return !query || [row.title,row.en?.title,...(row.screenTitle || []),row.author,row.en?.author,row.genre,row.format,row.hook,row.scene,row.en?.genre,row.en?.format,row.en?.hook,row.en?.scene]
      .filter(Boolean).join(' ').toLocaleLowerCase().includes(query);
  }
  function drawFacets(rows,values) {
    // Each count answers “how many if I choose this instead?”, keeping other choices.
    for(const [key,group] of Object.entries(facetGroups)){
      const candidates=rows.filter(row=>matchesFilters(row,values,key));
      const valuesToShow=key==='type' ? new Map(Object.entries(modes).map(([value,labels])=>[value,t(...labels)]))
        : new Map([['',t('不限','Any')],...rows.filter(row=>row[key]).map(row=>[row[key],val(row,key)])]);
      if(values[key] && !valuesToShow.has(values[key]))valuesToShow.set(values[key],values[key]);
      const oldFocus=group.choices.contains(document.activeElement) ? document.activeElement.value : null;
      const inputs=[];
      for(const [value,text] of valuesToShow){
        const option=el('label','','catalogue-option'),input=el('input');
        input.type='radio';input.name='catalogue-'+key;input.dataset.facet=key;input.value=value;input.checked=value===values[key];
        const matching=candidates.filter(row=>key==='type' ? matchesFilters(row,{...values,type:value}) : !value || row[key]===value).length;
        const unconfirmed=key==='type' && ['direct','submission'].includes(value) && (status!=='ready' || (value==='direct' && catalogStale));
        const n=el('span',unconfirmed?'—':String(matching),'catalogue-option-count');
        option.append(input,el('span',text),n);inputs.push(option);
      }
      group.choices.replaceChildren(...inputs);
      if(oldFocus!==null)inputs.find(label=>label.firstChild.value===oldFocus)?.firstChild.focus({preventScroll:true});
    }
  }
  function render(refreshDialog=false) {
    const s=params(),rows=[...open,...refs];
    title.textContent=t('作品目录','Title directory');
    search.placeholder=t('搜索作品、作者或看点','Title, author or story hook');
    search.setAttribute('aria-label',search.placeholder);if(search.value!==s.q)search.value=s.q;
    const active=[['q',s.q,s.q],['type',s.type!=='all',t(...modes[s.type])],
      ['genre',s.genre,val(rows.find(row=>row.genre===s.genre)||s,'genre')],
      ['format',s.format,val(rows.find(row=>row.format===s.format)||s,'format')],
      ['guideGenre',s.guideGenre,s.guideGenre.split(',').filter(Boolean).map(key=>t(...GUIDE_OPTIONS.genre[key])).join(' / ')],
      ['guideFormat',s.guideFormat,s.guideFormat && t(...GUIDE_OPTIONS.format[s.guideFormat])],
      ['guideMarket',s.guideMarket,s.guideMarket && t(...GUIDE_OPTIONS.market[s.guideMarket])],
      ['guideCost',s.guideCost,s.guideCost && t(...GUIDE_OPTIONS.limit[s.guideCost])]].filter(([,value])=>value);
    root.classList.toggle('catalogue-refined',Boolean(active.length || s.page>1 || s.sort!=='catalogue'));
    reset.textContent=t('清除筛选','Clear filters');reset.hidden=!active.length;
    filterCaption.textContent=t('筛选条件','Filters')+(active.length?' · '+active.length:'');
    filter.setAttribute('aria-label',filterCaption.textContent);
    facetGroups.type.legend.textContent=t('合作状态','Availability');
    facetGroups.genre.legend.textContent=t('题材','Genre');
    facetGroups.format.legend.textContent=t('作品形态','Format');
    for(const {toggle,legend} of Object.values(facetGroups))toggle.textContent=legend.textContent;
    sort.setAttribute('aria-label',t('排列顺序','Sort titles'));
    sort.replaceChildren(...Object.entries(sortModes).map(([key,labels])=>new Option(t(...labels),key)));sort.value=s.sort;
    drawFacets(rows,s);
    chips.replaceChildren(...active.map(([key,value,label])=>{
      const chip=button(label+' ×','catalogue-chip');
      chip.setAttribute('aria-label',t('移除筛选：','Remove filter: ')+label);
      chip.onclick=()=>{
        change({[key]:key==='type'?'all':'',page:1});
        (chips.firstElementChild || (search.offsetWidth ? search : sort)).focus({preventScroll:true});
      };
      return chip;
    }));
    chips.hidden=!active.length;
    const matches=rows.filter(row=>matchesFilters(row,s));
    if(s.sort==='title')matches.sort((a,b)=>val(a,'title').localeCompare(val(b,'title'),t('zh-CN','en')));
    if(s.sort==='scene')matches.sort((a,b)=>Number(Boolean(b.detailHref))-Number(Boolean(a.detailHref)));
    if(s.guideCost)matches.sort((a,b)=>Number(Boolean(b.guideFacets.compact))-Number(Boolean(a.guideFacets.compact)));
    done.textContent=t('查看 '+matches.length+' 部作品','Show '+matches.length+(matches.length===1?' work':' works'));
    const pages=Math.max(1,Math.ceil(matches.length/pageSize)),page=Math.min(s.page,pages);
    if(page!==s.page && status!=='loading') applyUrl(urlFor({...s,page},location.hash),true);
    count.textContent=t('共 '+matches.length+' 部',matches.length+' works');
    const focused=document.activeElement;
    const cardSelector=focused.matches('.shelf-card-link')?'a.shelf-card-link':'[data-shelf-pick]';
    const focusKey=grid.contains(focused) && (focused.hash || focused.dataset.shelfPick);
    grid.replaceChildren(...matches.slice((page-1)*pageSize,page*pageSize).map(card));
    if(focusKey) {
      const next=[...grid.querySelectorAll(cardSelector)].find(item=>(item.hash || item.dataset.shelfPick)===focusKey);
      next?.focus({preventScroll:true});
    }
    if(!matches.length) {
      const clear=button(t('查看全部作品','Show all works'),'ex-text');
      clear.onclick=()=>{clearFilters();grid.querySelector('.shelf-card-link')?.focus();};
      const empty=el('div','','shelf-empty');
      let text=t('没有符合条件的作品。','No works match these filters.');
      if(['direct','submission'].includes(s.type)){
        if(status==='loading')text=t('正在读取公开来稿…','Loading submissions…');
        else if(status==='error')text=t('来稿目录暂时不可用。','The submissions catalogue is unavailable.');
        else if(s.type==='direct' && catalogStale)text=t('目录需要刷新才能确认哪些作品开放洽谈。','Refresh the catalogue to confirm which works accept inquiries.');
        else if(s.type==='direct' && (s.guideGenre || s.guideFormat || s.guideMarket)) text=t('暂无符合条件的公开可谈来稿。','No open submissions match these filters.');
        else if(!s.q&&!s.genre&&!s.format)text=s.type==='direct'?t('暂无接受公开对接的作品。','No works currently accept direct inquiries.'):t('暂无公开来稿。','No public submissions yet.');
      }
      empty.append(el('p',text),clear);
      if(s.type==='direct')empty.append(a(t('按采购条件选稿','Review a buyer brief'),'#buyer-desk'));
      else if(s.type==='submission')empty.append(a(t('作者投稿','Submit a story'),'#exchange-submit'));
      grid.append(empty);
    }
    nav.replaceChildren();nav.hidden=pages<2;nav.setAttribute('aria-label',t('作品分页','Catalog pages'));
    function pageLink(dest,text,name) {
      const link=a(text,urlFor({...s,page:dest},'#exchange-catalogue').href);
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
    syncRoute(refreshDialog);
    document.dispatchEvent(new Event('shelf:rendered'));
  }
  function searchTitles(){
    if(search.value===params().q)return;
    change({q:search.value,page:1},typing);typing=true;
  }
  search.oninput=event=>{if(!event.isComposing)searchTitles();};
  search.addEventListener('compositionend',searchTitles);
  search.onblur=()=>{typing=false;};
  window.addEventListener('popstate',render);
  window.addEventListener('hashchange',event=>{
    syncRoute();
    const hash=location.hash;
    if(dialog.open && !dialog.contains(document.activeElement)) {
      // The shortlist can hide the catalogue while the modal is first opened.
      requestAnimationFrame(()=>{
        if(location.hash===hash && dialog.open && !dialog.contains(document.activeElement)) {
          dialog.querySelector('.shelf-close')?.focus({preventScroll:true});
        }
      });
    }
    if(!pendingRefFocus){
      if(hash==='#exchange-catalogue' && event.isTrusted)head.focus({preventScroll:true});
      return;
    }
    const refHash='#exchange-ref-'+pendingRefFocus;
    pendingRefFocus='';
    if(hash && !['#exchange','#exchange-catalogue','#exchange-picks'].includes(hash))return;
    // The desk scrolls the pane and shows the shortlist during hashchange.
    const origin=hash==='#exchange-picks'?catalogueBody.querySelector('#exchange-picks:not([hidden])'):grid;
    const opener=origin && [...origin.querySelectorAll('.shelf-card-link,.picks-work')]
      .find(link=>link.hash===refHash);
    if(opener) {
      opener.focus({preventScroll:true});
      opener.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  });
  document.addEventListener('desk:language',()=>render(true));
  watchGuidePrefill('exchange-catalogue',state=>{
    if(state.role!=='buyer')return;
    change({page:1,q:'',type:state.limit==='open'?'direct':'all',genre:'',format:'',guideGenre:state.genre.join(','),
      guideFormat:state.format,guideMarket:state.market==='any'?'':state.market,guideCost:state.limit==='low-cost'?state.limit:''},true);
    requestAnimationFrame(()=>{if(location.hash==='#exchange-catalogue')head.focus({preventScroll:true});});
  });
  render();
  return {syncRoute,setCatalog(entries,{state='ready',stale=false}={}){
    status=state;catalogStale=stale;open=(entries||[]).map(row=>getOpen(row,stale||state!=='ready'));render();
  }};
}
