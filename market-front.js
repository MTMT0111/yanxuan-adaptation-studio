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
    action:['看大婚这场怎么拍','Explore the wedding scene'],
    stamp:['优酷 · 第 1 集 08:00','Youku · Ep. 1, 08:00'],position:'57% 38%'},
  {id:'author-of-fate',
    note:['台阶、席案与侍卫的站位，让一场对峙中的权力关系清晰可见。','Steps, tables and guards establish the balance of power before anyone speaks.'],
    action:['看这场对峙的站位','Explore the confrontation'],
    stamp:['腾讯视频 · 第 1 集 15:32','Tencent Video · Ep. 1, 15:32'],position:'50% 50%'},
  {id:'consorts-diary',
    note:['红色背光掩去面孔，林间的剪影先交代危险。对照预告的用光和原作设定。','Red backlight conceals the figures. Read the trailer’s forest silhouettes alongside the novel’s premise.'],
    action:['看林间剪影的用光','Explore the forest lighting'],
    stamp:['WeTV · 定档预告 00:31','WeTV · Release trailer, 00:31'],position:'50% 49%'}
].map(entry=>{
  const work=storyShelf.find(row=>row.id===entry.id);
  return {
    title:work.screenTitle,subtitle:['原作《'+work.title+'》','From 《'+work.title+'》'],
    action:entry.action,kind:[work.format,work.en.format],note:entry.note,stamp:entry.stamp,
    alt:[work.frameLabel,work.en.frameLabel],position:entry.position,image:new URL(work.frame,import.meta.url).href,href:work.detailHref
  };
});

registerCopy({
  '选片参考':'Screening references','参考类型':'Reference type','镜头对照':'Scene studies','剧照与热评':'Audience notes',
  '按平台浏览':'By platform','浏览作品目录':'Browse catalogue','评一篇来稿':'Screen a manuscript'
});
const voiceNotes=[
  {id:'good-girl',origin:['红果短剧 · 访谈剧照','Hongguo · Interview still'],kind:['真人短剧','Live-action short'],
    note:['第 29 集用走廊的圆门框住两个人。导演谈的是一场误会，观众记住的是女主表面顺从、暗中反击的反差。','In episode 29 a circular doorway frames a misunderstanding. Viewers recalled the contrast between the heroine’s obedience and her quiet resistance.'],
    alt:['两人站在 KTV 走廊的圆门框里','Two characters framed by a circular doorway in a karaoke bar']},
  {id:'douyin-paper-spirit',origin:['抖音 · 访谈剧照','Douyin · Interview still'],kind:['AIGC 奇幻短片','AI fantasy short'],
    note:['母亲举起护身符，前景的手与身后的表情同时入镜。采访收录的留言里，有观众想把片中的画面截成壁纸。','The mother holds a charm in front of her face. Viewers quoted in the production interview wanted to save individual frames as wallpaper.'],
    alt:['地道里，母亲举着黄色三角护身符','A mother holds up a yellow triangular charm in a tunnel']},
  {id:'douyin-paper-phone',origin:['抖音 · 正片截图','Douyin · Film still'],kind:['AIGC 亲情短片','AI family short'],
    note:['柜台里的机位先拍孩子指向纸手机的手。看公开留言里，这件道具怎样勾起观众各自的家庭记忆。','A child points at a paper phone through a shop counter. Read how viewers connected the prop with memories of their own families.'],
    alt:['孩子隔着玻璃柜台指向纸手机','A child points through a glass counter at a paper phone']}
];
const feature=document.getElementById('market-feature');
const stage=document.getElementById('feature-stage');
const photo=document.getElementById('feature-photo');
const rail=document.getElementById('feature-selector');
const action=document.getElementById('feature-action');
const status=document.getElementById('feature-status');
const modes=[...feature.querySelectorAll('[data-feature-mode]')];
const entries={scene:programme};
const positions={scene:0,voices:0};
let mode='scene',loading=false,failed=false;

function pick(index,animate=true){
  const list=entries[mode];
  const entry=list[index];
  const changed=photo.src!==entry.image;
  positions[mode]=index;
  if(changed)photo.src=entry.image;
  photo.alt=t(...entry.alt);
  photo.style.objectPosition=entry.position||'center';
  document.getElementById('feature-film').textContent=t(...entry.title);
  document.getElementById('feature-kind').textContent=[t(...entry.subtitle),t(...entry.kind)].join(' · ');
  document.getElementById('feature-copy').textContent=t(...entry.note);
  document.getElementById('feature-caption').textContent=t(...entry.stamp);
  action.textContent=entry.action?t(...entry.action):t('查看观众反馈','Read audience notes');
  action.href=entry.href;
  const imageLink=document.getElementById('feature-image-action');
  imageLink.href=entry.href;
  imageLink.setAttribute('aria-label',t(...entry.title)+' · '+action.textContent);
  [...rail.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
  if(changed && animate && document.documentElement.dataset.ambientMotion!=='off' && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    photo.animate([{opacity:.68},{opacity:1}],{duration:180,easing:'ease-out'});
  }
}

function paint(){
  modes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.featureMode===mode)));
  const list=entries[mode];
  status.hidden=Boolean(list);stage.hidden=rail.hidden=!list;
  if(!list){
    status.replaceChildren(document.createTextNode(failed?t('剧照与反馈暂时无法载入。','Could not load the audience studies.'):t('正在加载剧照与反馈…','Loading audience studies…')));
    if(failed){
      const retry=document.createElement('button');
      retry.type='button';retry.textContent=t('重试','Try again');retry.addEventListener('click',loadVoices);status.append(retry);
    }
    return;
  }
  rail.setAttribute('aria-label',t('选择参考作品','Select a featured work'));
  rail.replaceChildren(...list.map((entry,index)=>{
    const button=document.createElement('button');
    button.type='button';button.setAttribute('aria-controls','feature-stage');
    const image=document.createElement('img');image.src=entry.image;image.alt='';image.width=76;image.height=48;
    const label=document.createElement('span'),title=document.createElement('strong'),sub=document.createElement('small');
    title.textContent=t(...entry.title);sub.textContent=t(...entry.subtitle);label.append(title,sub);button.append(image,label);
    button.addEventListener('click',()=>pick(index));
    button.addEventListener('keydown',event=>{
      const offset={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[event.key];
      if(!offset)return;
      event.preventDefault();const next=(index+offset+list.length)%list.length;
      pick(next);rail.children[next].focus();
    });
    return button;
  }));
  pick(positions[mode],false);
}

async function loadVoices(){
  if(loading||entries.voices)return;
  failed=false;loading=true;
  if(mode==='voices')paint();
  try{
    const studies=await readScoutStudies();
    const list=voiceNotes.flatMap(note=>{
      const study=studies.find(row=>row.id===note.id);
      if(!study?.media?.image || !study.media.voices?.length)return [];
      const platform=note.origin.map(text=>text.split(' · ')[0]);
      return [{title:[study.title,study.title],subtitle:platform,kind:note.kind,note:note.note,
        stamp:note.origin,alt:note.alt,image:new URL(study.media.image,import.meta.url).href,href:'#editorial-library/'+study.id+'/voices'}];
    });
    if(list.length)entries.voices=list;
    else failed=true;
  }catch{failed=true;}
  finally{loading=false;if(mode==='voices')paint();}
}
modes.forEach(button=>button.addEventListener('click',()=>{
  mode=button.dataset.featureMode;paint();if(mode==='voices')loadVoices();
}));
const sources=feature.querySelector('.feature-sources');
document.addEventListener('click',event=>{if(!sources.contains(event.target)||event.target.closest('a'))sources.open=false;});
sources.addEventListener('keydown',event=>{
  if(event.key==='Escape'){sources.open=false;sources.querySelector('summary').focus();}
});
document.getElementById('feature-browse-catalogue').addEventListener('click',()=>{
  const destination=document.getElementById('catalogue-browser')||document.getElementById('story-shelf');
  destination.tabIndex=-1;destination.focus({preventScroll:true});destination.scrollIntoView({block:'start'});
});
let gesture,suppressClickUntil=0;
stage.addEventListener('pointerdown',e=>{
  suppressClickUntil=0;
  if(e.pointerType!=='mouse' && !e.target.closest('#feature-action'))gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
});
stage.addEventListener('pointercancel',()=>{gesture=null;});
stage.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  gesture=null;
  const list=entries[mode];
  if(list && Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.5){
    suppressClickUntil=performance.now()+350;
    pick((positions[mode]+(dx<0?1:-1)+list.length)%list.length);
  }
});
stage.addEventListener('click',event=>{
  if(event.detail && performance.now()<suppressClickUntil)event.preventDefault();
});
paint();
document.addEventListener('desk:language',paint);

const form=document.getElementById('market-search');
const query=document.getElementById('market-query');
const searchToggle=document.getElementById('market-search-toggle');
function setSearchOpen(open) {
  searchToggle.setAttribute('aria-expanded',String(open));
  if(open)query.focus();
}
searchToggle.addEventListener('click',()=>setSearchOpen(searchToggle.getAttribute('aria-expanded')!=='true'));
form.addEventListener('keydown',event=>{
  if(event.key==='Escape' && searchToggle.getAttribute('aria-expanded')==='true'){
    event.preventDefault();
    setSearchOpen(false);
    if(searchToggle.offsetWidth)searchToggle.focus();
  }
});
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
  if(searchToggle.offsetWidth){setSearchOpen(false);searchToggle.focus({preventScroll:true});}
  document.getElementById('story-shelf')?.scrollIntoView({block:'start'});
});
