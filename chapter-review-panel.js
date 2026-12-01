import {t} from './language.js';
import {siteFetch, staticPages} from './site-runtime.js';
import {prepareChapterReview,validateChapterReview,chapterReviewTask} from './chapter-review.mjs';

export function createChapterReviewPanel(api) {
  const root=document.querySelector('#chapter-deep-review');
  let providers=[], busy=false, controller, sequence=0, mode='live', provider='ark';
  const node=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const button=(text,fn)=>{const b=node('button',text);b.type='button';b.className='import-action';b.onclick=fn;return b;};
  function context(){const ctx=api.context();if(!ctx?.chapter)throw Error(t('请先选择章节。','Select a chapter first.'));return ctx;}
  const same=(ctx,version)=>{const now=api.context();return sequence===version && now?.text===ctx.text && now.chapter?.id===ctx.chapter.id;};
  async function cardFor(ctx){return prepareChapterReview(ctx.text,ctx.chapter,mode);}
  function status(text){const n=root.querySelector('[role=status]');if(n)n.textContent=text;}
  function commit(card,raw,label,ctx,version){
    const review=validateChapterReview(card,raw,label);
    if(!same(ctx,version))return;
    if(ctx.review && !window.confirm(t('替换当前章节的模型审阅？已有人工批注会保留在审阅单中。','Replace this chapter’s model review? Existing editorial notes remain in the review export.')))return;
    api.save(review);status(t('引用已逐字核验；判断和改法仍需人工复核。','Quotes verified verbatim; judgments and suggestions still require editorial review.'));
  }
  async function run(){
    if(busy)return;
    const ctx=context(),version=++sequence;busy=true;controller=new AbortController();
    render();status(t('正在审阅所选章节…','Reviewing the selected chapter…'));
    try {
      const card=await cardFor(ctx);
      const response=await siteFetch('/api/chapter/review',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({text:ctx.text.slice(ctx.chapter.start,ctx.chapter.end),mode,provider})});
      const result=await response.json();if(!response.ok)throw Error(result.error?.message || t('模型请求失败。','Model request failed.'));
      // The server receives only this chapter. Rebase its checked evidence onto the full manuscript.
      const localCard=await prepareChapterReview(ctx.text.slice(ctx.chapter.start,ctx.chapter.end),{start:0,end:ctx.chapter.end-ctx.chapter.start},mode);
      validateChapterReview(localCard,result.raw,result.provider);
      commit(card,{...result.raw,selectionKey:card.selectionKey},result.provider,ctx,version);
    }catch(error){if(same(ctx,version))status(error.name==='AbortError'?t('已取消。','Cancelled.'):error.message);}
    finally{if(same(ctx,version)){busy=false;const message=root.querySelector('[role=status]')?.textContent;render();status(message);}}
  }
  async function exportTask(){
    try{const ctx=context();const card=await cardFor(ctx);const content=chapterReviewTask(card);const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const a=node('a');a.href=url;a.download='chapter-review-task.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status(t('已导出所选章节与审阅指令。请在你选择的模型工具中运行，再导入 JSON 结果。','Selected chapter and instructions exported. Run them in your model tool, then import the JSON result.'));}catch(error){status(error.message);}
  }
  async function importResult(file){
    if(!file)return;const ctx=context(),version=++sequence;
    try{if(file.size>80000)throw Error(t('结果文件超过 80 KB。','Result exceeds 80 KB.'));const raw=JSON.parse((await file.text()).replace(/^\uFEFF/u,''));const card=await cardFor(ctx);commit(card,raw,t('外部模型结果 · 模型身份未核验','External model result · model identity unverified'),ctx,version);}
    catch(error){if(same(ctx,version))status(error instanceof SyntaxError?t('请导入纯 JSON 文件，不含 Markdown 代码围栏。','Import plain JSON without Markdown fences.'):error.message);}
  }
  function render(){
    root.replaceChildren();const ctx=api.context();if(!ctx?.chapter){root.hidden=true;return;}root.hidden=false;
    const details=node('details');const summary=node('summary',t('章节深度审阅','Chapter deep review'));details.append(summary);
    details.append(node('p',staticPages?t('在线展示版：导出任务，在模型工具中运行后导入结果。远程调用需要服务端。','Pages edition: export a task, run it in a model tool and import the result. Direct calls require a server.'):t('仅发送当前章节正文和制作形式。不会发送其他章节或编辑批注。','Only this chapter and the production mode are sent; other chapters and editorial notes are excluded.')));
    const tools=node('div');tools.className='deep-review-actions';
    const modeLabel=node('label',t('制作形式','Production mode'));const modes=node('select');modes.setAttribute('aria-label',t('深度审阅制作形式','Deep review production mode'));
    for(const [value,label]of [['live',t('真人短剧','Live-action')],['aigc',t('AIGC 短剧','AIGC')]]){const o=node('option',label);o.value=value;modes.append(o);}modes.value=mode;modes.disabled=busy;modes.onchange=()=>{mode=modes.value;};modeLabel.append(modes);tools.append(modeLabel);
    if(!staticPages){const select=node('select');select.setAttribute('aria-label',t('审阅模型','Review model'));for(const item of providers){const o=node('option',item.label+(item.configured?'':t(' · 未配置',' · not configured')));o.value=item.id;select.append(o);}select.value=provider;select.disabled=busy;select.onchange=()=>{provider=select.value;render();root.querySelector('details').open=true;};tools.append(select);const send=button(t('发送本章审阅','Review this chapter'),run);send.disabled=busy||!providers.find(p=>p.id===provider)?.configured;tools.append(send);if(!providers.some(p=>p.configured))details.append(node('small',t('未配置模型密钥；可使用下方任务导出与结果导入。','No model key configured. Task export and result import remain available.')));}
    const exp=button(t('导出审阅任务','Export review task'),exportTask);exp.disabled=busy;tools.append(exp);
    const input=node('input');input.type='file';input.accept='.json,application/json';input.hidden=true;input.onchange=()=>{importResult(input.files[0]);input.value='';};const imp=button(t('导入模型结果','Import model result'),()=>input.click());imp.disabled=busy;tools.append(imp,input);
    if(busy)tools.append(button(t('取消请求','Cancel request'),()=>controller?.abort()));
    details.append(tools);const message=node('p');message.className='field-status';message.setAttribute('role','status');details.append(message);root.append(details);
    if(busy)details.open=true;
    if(ctx.review){const label=node('p',t('模型建议 · ','Model suggestions · ')+ctx.review.provider+' · '+(ctx.review.mode==='live'?t('真人','Live-action'):'AIGC'));label.className='field-status';root.append(label);const list=node('ol');list.id='chapter-model-findings';list.className='chapter-findings';root.append(list);api.renderFindings(list,ctx.review);}
  }
  siteFetch('/api/prompt/providers').then(r=>r.json()).then(data=>{providers=data.providers||[];provider=providers.find(p=>p.configured)?.id||providers[0]?.id||'ark';render();}).catch(()=>{});
  document.addEventListener('desk:language',render);
  return {refresh(){sequence++;controller?.abort();busy=false;render();}};
}
