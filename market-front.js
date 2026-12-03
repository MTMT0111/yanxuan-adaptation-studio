import {registerCopy,t} from './language.js';
import {storyShelf} from './story-shelf-data.mjs';
import {readScoutStudies} from './scout-library.js';

registerCopy({
  '搜索作品目录':'Search catalogue','搜索作品、作者或改编看点':'Search titles, writers or story hooks',
  '搜索作品':'Search works','选片夹':'Shortlist','改编精选':'Featured adaptations',
  '作品市场':'Marketplace','改编研究库':'Research library','作品选片厅':'Story marketplace'
});

const programme = [
  {id:'scent-of-time',
    note:['原作写她听见婚礼，镜头拍她抬眼。看同一场大婚如何交代两段人生。','The novel opens with wedding calls. A bride’s startled look carries the shift between timelines on screen.'],
    stamp:['优酷 · 第 1 集 08:00','Youku · Ep. 1, 08:00'],position:'57% 38%'},
  {id:'author-of-fate',
    note:['台阶、席案与侍卫的站位，让一场对峙中的权力关系清晰可见。','Steps, tables and guards establish the balance of power before anyone speaks.'],
    stamp:['腾讯视频 · 第 1 集 15:32','Tencent Video · Ep. 1, 15:32'],position:'50% 50%'},
  {id:'consorts-diary',
    note:['红色背光掩去面孔，林间的剪影先交代危险。对照预告的用光和原作设定。','Red backlight conceals the figures. Read the trailer’s forest silhouettes alongside the novel’s premise.'],
    stamp:['WeTV · 定档预告 00:31','WeTV · Release trailer, 00:31'],position:'50% 49%'}
].map(entry=>({...entry,work:storyShelf.find(row=>row.id===entry.id)}));

const stage=document.getElementById('feature-stage');
const photo=document.getElementById('feature-photo');
const rail=document.getElementById('feature-selector');
let selected=0;
const choices=programme.map((entry,index)=>{
  const button=document.createElement('button');
  button.type='button';button.setAttribute('aria-controls','feature-stage');
  const thumb=document.createElement('img');
  thumb.src=new URL(entry.work.frame,import.meta.url).href;thumb.alt='';thumb.width=76;thumb.height=48;
  const label=document.createElement('span');
  label.append(document.createElement('strong'),document.createElement('small'));
  button.append(thumb,label);
  button.addEventListener('click',()=>select(index));
  button.addEventListener('keydown',event=>{
    const offset={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[event.key];
    if(!offset)return;
    event.preventDefault();
    const next=(index+offset+programme.length)%programme.length;
    select(next);choices[next].focus();
  });
  rail.append(button);
  return button;
});
function select(index,animate=true) {
  const changed=selected!==index;
  selected=index;
  const entry=programme[index];
  const src=new URL(entry.work.frame,import.meta.url).href;
  if(photo.src!==src)photo.src=src;
  photo.style.objectPosition=entry.position;
  document.getElementById('feature-film').textContent=t(...entry.work.screenTitle);
  document.getElementById('feature-copy').textContent=t(...entry.note);
  document.getElementById('feature-kind').textContent=t('原作《'+entry.work.title+'》 · '+entry.work.format,'Adapted from 《'+entry.work.title+'》 · '+entry.work.en.format);
  document.getElementById('feature-caption').textContent=t(...entry.stamp);
  const action=document.getElementById('feature-action');
  action.textContent=t('查看镜头对照','Explore scene study');
  action.href=entry.work.detailHref;
  choices.forEach((button,i)=>{
    const item=programme[i];
    button.setAttribute('aria-pressed',String(i===index));
    button.querySelector('strong').textContent=t(...item.work.screenTitle);
    button.querySelector('small').textContent=t('原作《'+item.work.title+'》','From 《'+item.work.title+'》');
  });
  if(changed && animate && document.documentElement.dataset.ambientMotion!=='off' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    photo.animate([{opacity:.55},{opacity:1}],{duration:220,easing:'ease-out'});
  }
}
let gesture;
stage.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'&&!e.target.closest('a'))gesture={id:e.pointerId,x:e.clientX,y:e.clientY};});
stage.addEventListener('pointercancel',()=>{gesture=null;});
stage.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  gesture=null;
  if(Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.5)select((selected+(dx<0?1:-1)+programme.length)%programme.length);
});
select(0,false);
document.addEventListener('desk:language',()=>select(selected,false));

const evidenceStrip=document.querySelector('.market-evidence');
const evidenceCards=document.getElementById('market-evidence-cards');
let featuredStudies;
let loadingStudies=false;
function paintEvidence(){
  if(!featuredStudies)return;
  const tiles=featuredStudies.map(study=>{
    const a=document.createElement('a');a.href='#editorial-library/'+study.id;
    const image=document.createElement('img');image.src=study.media.image;image.alt='';image.loading='lazy';
    const copy=document.createElement('span');
    const origin=document.createElement('small');origin.textContent=study.platform+' · '+study.media.kind;origin.lang='zh-CN';
    const title=document.createElement('strong');title.textContent=study.title;title.lang='zh-CN';
    const action=document.createElement('em');action.textContent=t('剧照与观众反馈 ↗','Stills and audience notes ↗');
    copy.append(origin,title,action);a.append(image,copy);return a;
  });
  evidenceCards.replaceChildren(...tiles);
  evidenceStrip.hidden=!tiles.length;
}
async function openEvidence(){
  if(featuredStudies||loadingStudies||document.getElementById('exchange').hidden)return;
  loadingStudies=true;
  try{
    const studies=await readScoutStudies();
    const ids=['good-girl','douyin-paper-spirit','douyin-paper-phone','douyin-sign-film','provoke'];
    featuredStudies=ids.map(id=>studies.find(study=>study.id===id)).filter(study=>study?.media?.image && study.media.voices?.length).slice(0,3);
    paintEvidence();
  }catch{evidenceStrip.hidden=true;}
  finally{loadingStudies=false;}
}
document.addEventListener('desk:view',openEvidence);
document.addEventListener('desk:language',paintEvidence);
openEvidence();

const form=document.getElementById('market-search');
const query=document.getElementById('market-query');
let displayedQuery;
function syncSearch(){
  const current=new URLSearchParams(location.search).get('shelfQuery')||'';
  if(current!==displayedQuery){query.value=current;displayedQuery=current;}
}
syncSearch();
// Traversals between entries with different queries can omit hashchange in Edge.
let routedHash=location.hash;
function trackRoute(){
  routedHash=location.hash;
  const link=document.querySelector('.platform-shortlist');
  if(routedHash==='#exchange-picks')link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
}
trackRoute();
window.addEventListener('hashchange',trackRoute);
window.addEventListener('popstate',()=>{
  syncSearch();
  if(routedHash===location.hash)return;
  const newURL=location.href;
  const previous=new URL(newURL);
  previous.hash=routedHash;
  setTimeout(()=>{
    if(location.href===newURL && routedHash!==location.hash){
      window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL:previous.href,newURL}));
    }
  },0);
});
document.addEventListener('shelf:rendered',syncSearch);
form.addEventListener('submit',event=>{
  event.preventDefault();
  const text=query.value.trim();
  const oldURL=location.href;
  const url=new URL(oldURL);
  const withinCatalogue=!url.hash || url.hash==='#exchange' || url.hash.startsWith('#exchange-ref-') || url.hash.startsWith('#exchange-title-');
  if(!withinCatalogue){
    for(const name of ['shelfGenre','shelfFormat','shelfType','shelfSort'])url.searchParams.delete(name);
  }
  url.searchParams.delete('shelfPage');
  url.searchParams.delete('shelfQuery');
  if(text)url.searchParams.set('shelfQuery',text);
  url.hash='exchange';
  if(oldURL!==url.href)history.pushState(null,'',url);
  if(new URL(oldURL).hash!==url.hash)window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:url.href}));
  window.dispatchEvent(new PopStateEvent('popstate'));
  query.value=text;
  document.getElementById('story-shelf')?.scrollIntoView({block:'start'});
});
