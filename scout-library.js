import {t} from './language.js';

const files=['drama','aigc','longform'];
let catalogue;
export function readScoutStudies() {
  if(!catalogue){
    catalogue=Promise.all(files.map(async file=>{
      const response=await fetch(new URL('./research/scout-studies/'+file+'.json',import.meta.url));
      if(!response.ok)throw new Error('Study collection unavailable');
      return response.json();
    })).then(async groups=>{
      const lists=await Promise.all(files.map(async file=>{
        const name=file+'-media';
        const r=await fetch(new URL('./research/scout-studies/'+name+'.json',import.meta.url));
        if(!r.ok)throw new Error('Study media unavailable');
        return r.json();
      }));
      const byId=new Map(lists.flat().map(media=>[media.id,media]));
      return groups.flat().map(study=>({...study,media:byId.get(study.id)}));
    }).catch(error=>{catalogue=undefined;throw error;});
  }
  return catalogue;
}
export function scoutRecord(study){
  return {id:study.id,title:study.title,category:'scout',tags:[study.platform,study.format],
    summary:study.transfer,method:study.scene,evidence:[study.author,study.sourceIP,study.reach.text,study.reach.unit,study.audience.text,study.hypothesis,study.countercheck,study.promptEvidence].filter(Boolean).join(' '),
    sources:study.sources.map(s=>({title:s.label,url:s.url})),scout:study};
}
function element(tag,text,cls){
  const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;
}
function copy(tag,text){
  const el=element(tag,text);el.lang='zh-CN';el.translate=false;return el;
}
function jump(label,href,cls){
  const a=element('a',label,cls);a.href=href;return a;
}
function group(title,text){
  const area=element('section','');area.append(element('h3',title),copy('p',text));return area;
}
function sourceLink(label,href,className){
  if(!href)return;
  let url;
  try{url=new URL(href);}catch{return;}
  if(url.protocol!=='https:' || url.username || url.password)return;
  const link=jump(label+' ↗',url.href,className);
  link.target='_blank';link.rel='noopener noreferrer';
  return link;
}
function studyIntro(study){
  const heading=copy('h2',study.title);heading.tabIndex=-1;
  const top=element('header','','scout-mast');
  top.append(copy('small',study.platform+' · '+study.format),heading,copy('p',study.author),copy('p',study.sourceIP));
  const media=study.media;
  const watch=sourceLink(media?.watchLabel || t('打开作品页','Open work'),media?.watchUrl,'scout-watch');
  if(watch)top.append(watch);
  if(media?.voices?.length)top.append(jump(t('看关键反馈','Read viewer notes'),'#editorial-library/'+study.id+'/voices','scout-secondary'));
  if(media?.alternateWatchUrl){
    const alternate=sourceLink(media.alternateWatchLabel || t('其他播放入口','Alternate release'),media.alternateWatchUrl,'scout-secondary');
    if(alternate)top.append(alternate);
  }

  const sequence=media?.frames || [];
  const frames=sequence.some(frame=>frame.image===media?.image) ? sequence : [media,...sequence].filter(frame=>frame?.image);
  let intro=top;
  if(frames.length){
    intro=element('div','','scout-showcase');
    const gallery=element('figure','','scout-stills');
    const picture=element('div','','scout-picture'),image=document.createElement('img');
    image.alt='';image.decoding='async';
    const unavailable=element('span',t('暂时无法载入画面','Image currently unavailable'),'scout-unavailable');
    unavailable.hidden=true;picture.append(image,unavailable);
    image.onerror=()=>{image.hidden=true;unavailable.hidden=false;};
    const legend=element('figcaption','');
    const badge=copy('small',''),caption=copy('span',''),credit=copy('small','');
    badge.className='scout-image-kind';credit.className='scout-image-credit';
    const annotations=element('div','','scout-image-notes');
    const picker=element('div','','scout-frame-picker');
    picker.setAttribute('role','group');picker.setAttribute('aria-label',t('选择案例画面','Choose a case image'));
    legend.append(badge,caption,annotations);
    if(frames.length>1)legend.setAttribute('aria-live','polite');
    const imageUrl=value=>{
      if(value.startsWith('/study-media/'))return new URL('.'+value,import.meta.url).href;
      return new URL(value,import.meta.url).href;
    };
    function activate(index){
      const frame=frames[index];
      image.hidden=false;unavailable.hidden=true;
      image.src=imageUrl(frame.image);image.alt=frame.caption || study.title;
      badge.textContent=frame.kind || '';badge.hidden=!frame.kind;
      caption.textContent=frame.caption || '';
      credit.textContent=frame.credit || '';
      const attribution=sourceLink(t('图源','Image source'),frame.sourceUrl,'scout-image-source');
      annotations.replaceChildren(...[frame.credit?credit:null,attribution].filter(Boolean));
      Array.from(picker.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));
    }
    if(frames.length>1)frames.forEach((frame,index)=>{
      const button=element('button','','scout-frame-choice');button.type='button';
      button.setAttribute('aria-label',t('画面 '+(index+1),'Image '+(index+1))+' · '+(frame.caption || frame.kind || study.title));
      const thumb=document.createElement('img');thumb.alt='';thumb.loading='lazy';thumb.src=imageUrl(frame.image);
      button.append(thumb);button.onclick=()=>activate(index);
      button.onkeydown=event=>{
        if(event.key!=='ArrowLeft' && event.key!=='ArrowRight')return;
        event.preventDefault();
        const next=(index+(event.key==='ArrowLeft'?-1:1)+frames.length)%frames.length;
        activate(next);picker.children[next].focus();
      };
      picker.append(button);
    });
    activate(0);
    gallery.append(picture,legend);
    if(frames.length>1)gallery.append(picker);
    intro.append(top,gallery);
  }
  return intro;
}
function audienceEvidence(study){
  const audience=group(t('观众反馈','Audience response'),study.audience.text);
  audience.insertBefore(copy('small',study.audience.kind),audience.querySelector('p'));
  const voices=(study.media?.voices || []).filter(voice=>voice?.text && voice.sourceUrl);
  if(voices.length){
    audience.className='scout-audience';
    const entries=element('ul','','scout-voices');
    const tones={
      positive:['正向','Positive'],friction:['劝退','Friction'],interpretation:['理解','Interpretation'],mixed:['分歧','Mixed views']
    };
    for(const voice of voices){
      const source=sourceLink(t('查看出处','See source'),voice.sourceUrl,'scout-voice-source');
      if(!source)continue;
      const group=voice.theme==='喜欢'?'positive':Object.keys(tones).find(key=>key===voice.theme || tones[key][0]===voice.theme);
      const note=element('li','','scout-voice');note.dataset.tone=group || 'neutral';
      const theme=element('strong',group?t(...tones[group]):voice.theme || t('观众观察','Audience observation'),'scout-voice-theme');
      const footer=element('footer','');
      const locator=[voice.kind,voice.date,voice.locator].filter(Boolean).join(' · ');
      if(locator)footer.append(copy('small',locator));
      footer.append(source);
      note.append(theme,copy('p',voice.text),footer);
      entries.append(note);
    }
    if(entries.childElementCount>3){
      const items=[...entries.children],seen=new Set(),first=new Set();
      for(const item of items){
        if(!seen.has(item.dataset.tone) && first.size<3){seen.add(item.dataset.tone);first.add(item);}
      }
      for(const item of items){if(first.size<3)first.add(item);}
      const toggle=element('button','','scout-voice-more');
      toggle.type='button';let expanded=false;
      function paint(){
        for(const item of items)item.hidden=!expanded && !first.has(item);
        toggle.setAttribute('aria-expanded',String(expanded));
        toggle.textContent=expanded?t('收起样本','Show fewer'):t('展开全部 '+items.length+' 条反馈','Show all '+items.length+' observations');
      }
      toggle.onclick=()=>{expanded=!expanded;paint();};paint();audience.append(entries,toggle);
    }else if(entries.childElementCount)audience.append(entries);
    else audience.classList.remove('scout-audience');
  }
  return audience;
}
export function scoutDetail(study,back){
  const body=element('article','','scout-detail');
  const intro=studyIntro(study),audience=audienceEvidence(study);
  const hasVoices=audience.classList.contains('scout-audience');
  const reach=group(t('传播记录','Reported reach'),study.reach.text);
  reach.className='scout-reach';reach.append(copy('small',study.reach.unit+' · '+study.reach.asOf));
  const columns=element('div','','scout-columns');
  columns.append(group(t('主创与场面处理','Scene and creative choices'),study.scene));
  if(!hasVoices)columns.append(audience);
  columns.append(group(t('可能起作用的原因','Why it may have worked'),study.hypothesis),group(t('反例与复核办法','Alternative explanation and check'),study.countercheck));
  if(study.promptEvidence)columns.append(group(t('模型与提示词证据','Model and prompt evidence'),study.promptEvidence));
  const use=group(t('迁移到下一篇来稿','Apply to a new manuscript'),study.transfer);use.className='scout-use';
  use.append(jump(t('带这条标准审稿 →','Use this criterion →'),'#screening/with/'+study.id,'scout-action'));
  if(study.promptEvidence)use.append(jump(t('对照两版试片','Compare two test renders'),'#prompt-studio/compare','scout-secondary'));
  const evidence=element('details','','scout-sources');
  evidence.append(element('summary',t('核查来源','Inspect sources')+' ('+study.sources.length+')'));
  const links=element('ul','');
  for(const s of study.sources){
    const li=element('li',''),a=jump(s.label+' ↗',s.url);
    a.target='_blank';a.rel='noopener noreferrer';li.append(a,copy('small',s.supports));links.append(li);
  }
  evidence.append(links);body.append(back,intro,reach);
  if(hasVoices)body.append(audience);
  body.append(use,columns,evidence);
  return body;
}

export function comparisonFigure(study,records){
  const {rows,date,source}=study.comparison;
  const figure=element('figure','','scout-comparison-figure');
  const caption=element('figcaption','');
  caption.append(element('small',t('红果 · 同档期观察','Hongguo · Release-window comparison')),
    element('h2',t('复仇开篇，主角何时开始行动？','When does the lead act in a revenge story?')),
    element('p',t('两部剧的上线日不同。结合人物第一次主动选择的位置，复核开篇节奏。','The titles launched on different days. Review the lead’s first choice alongside opening pace.')),
    jump(t('打开对照案例 →','Explore the comparison →'),'#editorial-library/'+study.id,'scout-secondary'));
  const graph=element('div','','scout-bars');
  const maximum=Math.max(...rows.map(row=>row.value));
  for(const row of rows){
    const work=records.find(r=>r.id===row.id),line=element('div','','scout-bar');
    const value=(row.lowerBound?'>':'')+row.value.toLocaleString(t('zh-CN','en-US'));
    const meter=document.createElement('meter');meter.max=maximum;meter.value=row.value;meter.setAttribute('aria-hidden','true');
    line.append(jump(work.title,'#editorial-library/'+work.id),element('strong',value),meter);
    graph.append(line);
  }
  const src=jump(t('壹娱观察 · 原始报道 ↗','Yiyu Observer · Source ↗'),source);src.target='_blank';src.rel='noopener noreferrer';
  graph.append(element('small',date+' · '+t('站内热度（万）','Platform heat (10,000 units)')),src);
  figure.append(caption,graph);return figure;
}

let viewToken=0;
async function showCriterion(){
  const panel=document.getElementById('scout-criterion');
  const key=location.hash.match(/^#screening\/with\/([a-z0-9-]+)$/)?.[1];
  const token=++viewToken;
  panel.hidden=!key;
  delete panel.dataset.studyId;
  delete panel.dataset.studyTitle;
  if(!key)return;
  panel.replaceChildren(element('p',t('正在读取案例…','Loading study…')));
  try {
    const study=(await readScoutStudies()).find(s=>s.id===key);
    if(token!==viewToken)return;
    if(!study){panel.replaceChildren(jump(t('选择案例','Choose a study'),'#editorial-library/scout'));return;}
    panel.dataset.studyId=study.id;
    panel.dataset.studyTitle=study.title;
    const title=element('strong',t('本次选稿参照','Criterion for this review')+' · '+study.title);
    panel.replaceChildren(title,copy('p',study.transfer),jump(t('查看依据','Read evidence'),'#editorial-library/'+key),jump(t('移除参照','Remove criterion'),'#screening'));
  }catch{
    if(token!==viewToken)return;
    const retry=element('button',t('重试读取案例','Retry study'));retry.type='button';retry.onclick=showCriterion;panel.replaceChildren(retry);
  }
}
document.addEventListener('desk:view',showCriterion);
document.addEventListener('desk:language',showCriterion);
showCriterion();
