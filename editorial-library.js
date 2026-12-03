import { registerCopy, t } from './language.js';
import { staticPages } from './site-runtime.js';
import {readScoutStudies,scoutRecord,scoutDetail,comparisonFigure} from './scout-library.js';

registerCopy({
  '改编研究库':'Adaptation research', '短剧拆解、编剧方法与提示词':'Series notes, screenplay craft and prompts',
  '编辑初筛':'Editorial screening','市场案例评析':'Market case studies','原作与短剧':'Page to screen','播出平台':'Release platform',
  '选片与评审入口':'Discovery and screening','选片参考':'Market research','红果短剧':'Hongguo','抖音创作':'Douyin','爱奇艺':'iQIYI','腾讯视频':'Tencent Video','评一篇来稿 →':'Screen a manuscript →','剧照与观众反馈':'Stills and audience notes',
  '下载 SQLite 数据库':'Download SQLite database', '资料类型':'Resource type', '短剧拆解':'Series notes',
  '审稿关注点':'Review focus','全部关注点':'All review questions','人物选择与代价':'Character choices and costs',
  '可拍动作与场面':'Filmable actions and scenes','章节取舍与追读':'Chapter selection and payoffs','AIGC 试拍设计':'AI pilot design',
  '小说改剧本':'Adaptation methods', '提示词':'Prompts', '全部资料':'All resources',
  '检索改编资料':'Search research', '搜索片名、改编手法或制作任务':'Search titles, techniques or tasks',
});
const root = document.getElementById('editorial-library');
const filter = document.getElementById('editorial-filter');
const query = document.getElementById('editorial-query');
const status = document.getElementById('editorial-count');
const list = document.getElementById('editorial-records');
const directory = new URL('./research/editorial-library/', import.meta.url);
const categoryLabels = {
  scout:['市场案例评析','Market case studies'],case:['原作与短剧','Page to screen'], method:['小说改剧本','Adaptation methods'], prompt:['提示词','Prompts'],
};
const exportLink = document.getElementById('editorial-export');
if (staticPages) {
  exportLink.href = new URL('../editorial-library.sqlite', directory);
  exportLink.hidden = false;
}
let records, pending, frames = new Map();

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function link(label, href) {
  const el = node('a', label);
  el.href = href;
  return el;
}
const sectionHash = '#editorial-library/';
const route = key => sectionHash + key;
function content(tag, value, className) {
  const el = node(tag, value, className);
  el.lang = 'zh-CN'; el.translate = false;
  return el;
}
function block(body, title, value) {
  if (!value) return;
  body.append(node('h3', title), content('p', value, 'editorial-text'));
}
function detail(item) {
  const body = node('article', '', 'editorial-detail');
  const back = link(t('返回资料列表','Back to resources'), route(filter.value==='all'?'all':item.scout?lastScoutList:item.category));
  if(item.scout)return scoutDetail(item.scout,back);
  const heading = content('h2', item.title);
  heading.tabIndex = -1;
  body.append(back, heading, content('p', item.summary));
  block(body,t('已核证据','Verified evidence'),item.evidence);
  block(body,item.category === 'prompt' ? t('提示词正文','Prompt text') : t('怎么用于来稿','Apply to a manuscript'),item.method);
  if (item.category === 'prompt') {
    const copy = node('button',t('复制提示词','Copy prompt'),'import-action');
    const feedback = node('span','','field-status');
    feedback.setAttribute('role','status');
    copy.type='button';
    copy.onclick=async () => {
      try {
        await navigator.clipboard.writeText(item.method);
        feedback.textContent=t('已复制','Copied');
      } catch {
        const range=document.createRange();
        range.selectNodeContents(copy.previousElementSibling);
        const selection=window.getSelection();
        selection.removeAllRanges(); selection.addRange(range);
        feedback.textContent=t('已选中正文，可手动复制','Text selected. Copy it manually.');
      }
    };
    body.append(copy,feedback);
  }
  block(body,t('试写示范','Worked example'),item.example);
  block(body,t('复核要点与适用范围','Review criteria and limits'),item.limit);
  if(item.category==='prompt'||item.id==='workshop-first-last-frame')body.append(link(t('打开提示词试片对照','Open prompt trial comparison'),'#prompt-studio/compare'));
  const sources=node('div','','study-sources');
  for (const source of item.sources) {
    const a=link(source.title,source.url);
    a.target='_blank'; a.rel='noopener noreferrer';
    sources.append(a);
  }
  body.append(node('h3',t('出处','Sources')),sources);
  if (item.study) body.append(link(t('查看逐镜对照','Open shot comparison'),item.study));
  if (item.related?.length) {
    const next=node('div','','study-sources');
    for (const id of item.related) {
      const other=records.find(record=>record.id===id);
      if (other) next.append(link(other.title,route(other.id)));
    }
    body.append(node('h3',t('接着使用','Use with')),next);
  }
  return body;
}
function tile(item, showReviewTask) {
  const a=link('',route(item.id));
  a.className=item.scout?'editorial-card scout-card':'editorial-card';
  if(item.scout){
    const data=node('div');
    data.append(content('small',item.scout.platform+' · '+item.scout.format),content('h2',item.title));
    if(showReviewTask) data.append(node('small',t('审稿时可以这样查','What to check in your manuscript'),'scout-method-label'));
    data.append(content('p',showReviewTask ? item.scout.transfer : item.scout.hypothesis));
    const foot=content('span',item.scout.reach.unit,'scout-unit');
    if(item.scout.media?.image){
      const image=node('img');image.src=item.scout.media.image;image.alt='';image.loading='lazy';
      const still=node('div','','scout-thumbnail');still.append(image,content('span',item.scout.media.kind));a.append(still);
      a.classList.add('with-still');
    }
    a.append(data,foot);return a;
  }
  const frame=frames.get(item.study);
  if (frame) {
    const image=node('img'); image.src=frame.src; image.alt=''; image.loading='lazy';
    a.append(image);
  }
  const lines=node('div');
  lines.append(content('small',item.tags.join(' · ')),content('h2',item.title),content('p',item.summary));
  a.append(lines);
  return a;
}
const platformBar=document.getElementById('scout-platforms');
const markets=[['','','全部平台','All platforms'],['hongguo','红果','红果','Hongguo'],['douyin','抖音','抖音','Douyin'],['iqiyi','爱奇艺','爱奇艺','iQIYI'],['tencent','腾讯','腾讯视频','Tencent Video']];
const focusSelect=document.getElementById('scout-focus');
const focusControl=document.getElementById('scout-focus-control');
function scoutListPath(platform, focus) {
  if (focus) return `scout/${platform || 'all'}/${focus}`;
  return platform ? 'scout/'+platform : 'scout';
}
let lastScoutList='scout';
function render(focusTitle=false) {
  if (root.hidden || !records) return;
  const path=location.hash.startsWith(sectionHash)?location.hash.slice(sectionHash.length):'scout';
  const [key,marketKey,focusKey]=path.split(/\//u);
  const [platform,market]=markets.find(([slug])=>slug===marketKey) || markets[0];
  const focus=Array.from(focusSelect.options).some(option=>option.value===focusKey) ? focusKey : '';
  if(key==='scout')lastScoutList=scoutListPath(platform,focus);
  const item=records.find(row=>row.id===key);
  const controls=filter.closest('.study-controls');
  controls.hidden=Boolean(item);
  const isScout=!item && (key==='scout'||!key);
  platformBar.hidden=!isScout;
  focusControl.hidden=!isScout;
  focusSelect.value=focus;
  list.classList.toggle('scout-grid',isScout);
  const highlight=document.getElementById('scout-comparison');
  const compared=isScout && !focus && !query.value.trim() && (!market||market==='红果') && records.find(row=>row.id==='ji-tian-zhao' && row.scout?.comparison);
  highlight.hidden=!compared;
  if(compared)highlight.replaceChildren(comparisonFigure(compared.scout,records));
  if(isScout){
    platformBar.replaceChildren(...markets.map(([slug,name,zh,en])=>{
      const a=link(t(zh,en),route(scoutListPath(slug,focus)));
      if(name===market)a.setAttribute('aria-current','page');
      return a;
    }));
  }
  if (item) {
    if (filter.value!=='all') filter.value=item.category;
    list.replaceChildren(detail(item));
    const voicePanel=marketKey==='voices' && list.querySelector('.scout-audience');
    if(voicePanel){
      voicePanel.tabIndex=-1;
      voicePanel.focus({preventScroll:true});
      voicePanel.scrollIntoView({block:'start'});
    }else if (focusTitle) list.querySelector('h2').focus({preventScroll:true});
    return;
  }
  filter.value=Object.hasOwn(categoryLabels,key) || key==='all' ? key : 'scout';
  const terms=query.value.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  const matches=records.filter(row=>{
    if (filter.value!=='all' && filter.value!==row.category) return false;
    if(isScout && market && !row.scout?.platform.includes(market))return false;
    if(isScout && focus && !row.scout?.reviewFocus?.includes(focus))return false;
    const haystack=[row.title,row.summary,row.method,row.example,row.evidence,row.limit,...row.tags,...row.sources.map(s=>s.title)].join(' ').toLocaleLowerCase();
    return terms.every(term=>haystack.includes(term));
  });
  status.textContent=t(matches.length+' 条资料', matches.length+' resources');
  list.replaceChildren(...matches.map(item=>tile(item,isScout && Boolean(focus))));
  if (!matches.length) {
    const reset=node('button',isScout ? t('清除条件，查看全部案例','Clear filters and see all cases') : t('显示全部资料','Show all resources'),'import-action');
    reset.type='button'; reset.onclick=()=>{query.value=''; location.hash=route(isScout ? 'scout' : 'all'); render();};
    list.append(node('p',t('没有匹配资料。','No matching resources.')),reset);
  }
}
async function open() {
  if (root.hidden) return;
  window.scrollTo(0, 0);
  if (records) {render(true); return;}
  if (pending) return;
  pending=true;
  status.textContent=t('正在加载资料…','Loading resources…');
  async function read(url) {
    const response=await fetch(url);
    if (!response.ok) throw new Error('Resource unavailable');
    return response.json();
  }
  try {
    const [cases,craft,workshop,studies,scouts]=await Promise.all([
      ...['cases.json','craft.json','workshop.json'].map(file=>read(new URL(file,directory))),
      read(new URL('./screen-studies.json',import.meta.url)).catch(()=>[]),readScoutStudies(),
    ]);
    frames=new Map(studies.map(study=>['#study-'+study.id,study.frames?.[study.coverFrame ?? 0]]));
    records=[...scouts.map(scoutRecord),...cases,...workshop,...craft];
    render();
  } catch {
    const retry=node('button',t('重新加载','Retry'),'import-action');
    retry.type='button'; retry.onclick=open;
    status.textContent=t('暂时无法读取资料。','Resources could not be loaded.');
    list.replaceChildren(retry);
  } finally {pending=false;}
}
filter.onchange=()=>{location.hash=route(filter.value);};
focusSelect.onchange=()=>{
  const marketKey=lastScoutList.split(/\//u)[1];
  const platform=markets.find(([slug])=>slug===marketKey)?.[0] || '';
  location.hash=route(scoutListPath(platform,focusSelect.value));
};
query.oninput=()=>render();
document.addEventListener('desk:language',()=>render());
document.addEventListener('desk:view',open);
open();
