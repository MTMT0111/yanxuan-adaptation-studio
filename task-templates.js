import {t, registerCopy} from './language.js';
import {GUIDE_OPTIONS} from './guide-state.mjs';
import {watchGuidePrefill} from './guide-prefill.js';

registerCopy({
  '英文采购简报实例':'International acquisition brief',
  '用此样稿开始审阅':'Review this sample',
  '下载英文简报':'Download English brief',
  '查看第一章审阅记录 ↗':'Open the chapter review ↗',
  '《末场放映》第一章的编辑审阅记录':'Original editorial review of chapter one of The Last Screening',
});

registerCopy({'模板与实例':'Templates & examples','从你的任务开始，带走一份可讨论的改编方案。':'Start with a task. Leave with an adaptation plan to discuss.','完整入门实例 · 《末场放映》':'Complete introduction · The Last Screening','第一次使用？选择一个任务模板':'First visit? Choose a task template'});
const templates = [
  {id:'review', title:['故事改编初评','Story assessment'], audience:['作者 / IP 编辑','Authors / IP editors'], image:'look-suspense-cold',
   intro:['判断哪里值得开发，先选出一场有依据的戏。','Find development potential and select an evidence-backed scene.'],
   output:['章节意见 · 原文证据 · 试改建议','Chapter notes · source evidence · pilot recommendation'],
   sections:[
    ['输入与问题','Input & question','原创稿《末场放映》第一章：林芮发现票根有 27 张，机器却只记了 26 张。经理要求她签署清场记录。我们要判断这段冲突是否值得先试改。','In chapter one of the original demo, Lin Rui counts 27 ticket stubs but the machine records 26. Her manager asks her to sign a clearance form. Is this conflict worth developing?'],
    ['原文依据','Source evidence','“她把铁盒倒在桌上，数出二十七张。售票机只记了二十六张。”这是可被观众看见的证物矛盾，不是对整篇作品商业成绩的预测。','The story explicitly contrasts 27 stubs with 26 machine records. This is a visible evidence conflict, not a prediction of commercial success.'],
    ['编辑初评','Editorial assessment','推荐试改拒签场。优势是签字具有后果、冲突可以通过道具呈现；待补证的是签字责任是否足够清晰，以及观众能否理解一张票的差额。','Recommend testing the refusal-to-sign scene. The choice has consequences and props can reveal the conflict. Check whether the responsibility and the one-ticket discrepancy are understandable.'],
    ['带走什么','Deliverable','一条有章节位置的推荐意见、一项待核实问题，以及“她为什么没签字？”这个看片问题。先人工复核，再进入采购提案。','A source-linked recommendation, an unresolved question, and a viewer check: why did she refuse to sign? Review these before preparing a pitch.'] ]},
  {id:'live',title:['真人短剧试改','Live-action pilot'], audience:['导演 / 制片团队','Directors / producers'], image:'look-urban-documentary',
   intro:['把人物选择落实为演员动作和可执行的场面。','Turn a character choice into playable actions and a practical scene.'],
   output:['单场试写 · 三镜设计 · 试拍检查','Scene draft · three shots · rehearsal checks'],
   sections:[
    ['输入与目标','Input & goal','沿用拒签场的同一段原文。先试一场柜台戏，检验观众能否从动作读懂人物为何停笔；不是默认开拍整季。','Use the same refusal-to-sign passage. Test one counter scene to see whether actions explain the hesitation before committing to a series.'],
    ['试写处理','Proposed adaptation','经理推来清场记录。林芮伸手越过笔，取回铁盒。她逐张摆出票根，停在最后一张，再看空白签名栏。伸手与摆票是试写新增的调度，须经编辑确认。','The manager slides over the form. Lin Rui reaches past the pen for the tin, lays out the stubs and looks at the unsigned line. These staged actions are adaptation additions requiring editorial review.'],
    ['三镜与制作条件','Shots & production needs','中景交代签字要求；手部近景呈现绕过笔的选择；证物特写对照 27 与 26。需要两名演员、柜台、铁盒、票根、记录单。数字与表演分别拍摄，预算待询价。','A medium shot establishes the demand; a hand close-up shows the choice; an insert contrasts 27 and 26. Two performers, a counter, tin, stubs and form are needed. Shoot evidence and reactions separately; costs require a quote.'],
    ['看片检查','Viewing check','先不给剧情解释，问观众为何拒签。记录其复述；如果只看懂“她害怕”，需要加强证物与责任的联系。当前是试拍设计，尚无成片反馈。','Ask viewers why she refuses without explaining the plot. Record their answers. If they only read fear, strengthen the evidence-to-responsibility link. This is a pilot design; no viewer results exist yet.'] ]},
  {id:'aigc',title:['AIGC 短剧试做','AIGC pilot'], audience:['AI 制作 / 视觉团队','AI production / visual teams'], image:'look-sci-fi-geometry',
   intro:['先控制角色、道具和切镜一致性，再验证叙事。','Control character, prop and cut continuity before testing the story.'],
   output:['镜头提示词 · 连续性约束 · 验收表','Shot prompt · continuity constraints · review checklist'],
   sections:[
    ['输入与目标','Input & goal','同一拒签场，先制作一个 9:16 镜头小样。目标是看清手、笔、铁盒与清场记录的关系；不要让模型凭空补全原著设定。','Use the same scene for one 9:16 test shot. Clarify the hand, pen, tin and form. Do not let the model invent source-story facts.'],
    ['镜头提示词示例','Example shot prompt','9:16，固定机位，柜台手部近景。画面右侧一支笔，左侧铁盒，记录单位于中央。人物的手越过笔，停在铁盒旁。单一连续动作，不切镜，不新增人物，不生成可读数字。服装和道具以经确认的参考图为准。','9:16 locked camera, close-up of hands at a counter. Pen on the right, tin on the left, form in the centre. A hand reaches past the pen and stops by the tin. One continuous action, no cuts or additional characters, no readable generated numbers. Match approved costume and prop references.'],
    ['连续性与后期','Continuity & post-production','固定人物参考、服装、手的方向、笔与盒的位置。27/26 的数字使用后期叠加或实拍素材。逐帧检查手部、遮挡、道具数量和位移；失败镜头只改一个变量后重试。','Lock character reference, costume, hand direction and prop placement. Add 27/26 in post or use filmed inserts. Inspect hands, occlusions and prop counts frame by frame; change one variable when retrying.'],
    ['记录与验收','Record & review','保存实际模型版本、提示词版本、参考图来源、生成耗时与返工次数，再询问观众为何停笔。此处提示词为演示草案，尚未在视频模型上验证；不填写虚构的模型结果或成本。','Record the actual model and prompt versions, reference sources, time and retries, then test the viewer’s understanding. This demonstration prompt has not been validated with a video model; no results or costs are claimed.'] ]},
];
const sceneChecks = {
  costume:['选一处规矩迫使人物表态的场面，检查能否通过动作交代规矩。','Choose a scene in which a rule forces a character to take a position. Check whether action can explain the rule.'],
  suspense:['找出观众能看见的线索，标记它何时改变人物的选择。','Find a clue viewers can see and mark when it changes the character’s choice.'],
  comeback:['找出第一次局势反转，检查观众能否看懂人物靠什么扳回主动。','Find the first reversal and check whether viewers can see how the character regains control.'],
  romance:['找一场双方关系发生变化的戏，用动作或距离表现变化。','Find where the relationship changes. Show the change through action or distance.'],
  reality:['找一场具体处境迫使人物做选择的戏，保留能交代代价的细节。','Find a scene where circumstances force a decision. Keep the details that show its cost.'],
  fantasy:['选一场可以演示世界规则与代价的戏，先验证核心视觉动作。','Pick a scene that demonstrates a world rule and its cost. Test its key visual action first.'],
  family:['找一场家庭成员说法或做法冲突的戏，标出每人的选择。','Find where family members disagree in word or action. Identify each person’s choice.'],
  other:['选一场人物必须行动并承担后果的戏，标出对应段落。','Choose a scene where a character must act and face the consequences. Mark the source passage.'],
};

export function initTaskTemplates(api) {
  const root = document.querySelector('#task-templates');
  const guide = document.querySelector('#task-guide');
  const internationalRun = document.querySelector('#international-example-run');
  const sampleButton = document.querySelector('#template-open-sample');
  const internationalTask = {id:'overseas', title:['英文采购简报','International acquisition brief']};
  let briefLoaded = false;
  async function showInternationalExample() {
    if (briefLoaded || location.hash !== '#international-example') return;
    briefLoaded = true;
    const reader = document.querySelector('#international-example-text');
    try {
      const response = await fetch(new URL('./docs/demo/international-buyer-brief.md', import.meta.url));
      if (!response.ok) throw new Error('Brief unavailable');
      const paragraphs = (await response.text()).trim().split(/\r?\n\s*\r?\n/u);
      reader.replaceChildren(...paragraphs.map(text => {
        if (text.startsWith('## ')) return node('h3', text.slice(3));
        if (text.startsWith('# ')) return node('h2', text.slice(2));
        return node('p', text);
      }));
    } catch {
      briefLoaded = false;
      reader.replaceChildren(button(t('重新加载简报','Reload brief'),showInternationalExample));
    }
  }
  internationalRun.onclick = () => start('overseas',true);
  function syncInternationalRun() { internationalRun.disabled = sampleButton.disabled; }
  new MutationObserver(syncInternationalRun).observe(sampleButton,{attributes:true,attributeFilter:['disabled']});
  syncInternationalRun();
  window.addEventListener('hashchange',showInternationalExample);
  showInternationalExample();
  let selected = 'review', opened = false, task = null, guideContext = null;
  const label = pair => t(...pair);
  function node(tag, text, className) { const n=document.createElement(tag); if(text) n.textContent=text; if(className)n.className=className; return n; }
  function button(text, fn, className='import-action') {const b=node('button',text,className);b.type='button';b.onclick=fn;return b;}
  function start(id, demo) {
    if(demo && !api.example()) return;
    guideContext = null;
    task=id==='overseas' ? internationalTask : templates.find(x=>x.id===id);
    location.hash='workbench';
    renderGuide();
    if(!demo) {document.querySelector('#story').focus();}
    guide.scrollIntoView({block:'nearest'});
  }
  function renderGuide() {
    guide.replaceChildren(); guide.hidden=!task;
    if(!task)return;
    const top=node('div',null,'task-guide-head');
    const heading = node('strong',label(task.title));
    heading.tabIndex = -1;
    top.append(heading,button(t('结束引导','Dismiss guide'),()=>{task=null;guideContext=null;renderGuide();}));guide.append(top);
    const ready=api.ready();
    guide.append(node('p',ready?t('稿件已分析。阅读章节依据并记录你的判断，再准备交付。','Analysis ready. Review chapter evidence and record your judgment before preparing a deliverable.'):t('导入自己的稿件，或粘贴正文后分析。模板只提供任务指引，不会带入示例结论。','Import your manuscript or paste it and run analysis. Templates guide the task without copying example conclusions.')));
    if (guideContext) {
      const {genre, format, stage}=guideContext;
      const details = [GUIDE_OPTIONS.genre[genre[0]],GUIDE_OPTIONS.format[format],GUIDE_OPTIONS.stage[stage]].filter(Boolean).map(label);
      const note = node('p',details.join(' · '),'guide-prefill-note');
      note.translate = false;
      guide.append(note,node('p',label(sceneChecks[genre[0]] || sceneChecks.other)));
      if (stage === 'outline') guide.append(node('small',t('只有大纲时，先写出包含人物动作、选择与后果的段落，供初评引用。','If you have only an outline, write a scene with action, a choice and a consequence so your review can cite it.')));
    }
    const actions=node('div',null,'template-actions');
    const analyze=button(t('分析当前稿件','Analyze manuscript'),()=>api.analyze());
    const review=button(t('审阅章节依据','Review chapter evidence'),()=>api.review());review.disabled=!ready;
    const deliver=button(t('准备交付','Prepare deliverable'),()=>{
      if(!api.ready())return;
      if(task.id==='overseas'){api.openInternational();return;}
      if(task.id==='review'){document.querySelector('#review-files').open=true;document.querySelector('#review-files').scrollIntoView({block:'center'});}
      else { const preset=document.querySelector('#spec-preset'); preset.value='custom';preset.dispatchEvent(new Event('change')); const medium=document.querySelector('#spec-medium');medium.value=task.id==='live'?'真人竖屏短剧':'AIGC 竖屏短剧';medium.dispatchEvent(new Event('input'));for(const [id,value] of [['spec-minutes','1'],['spec-episodes','1']]){const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event('input'));}document.querySelector('#spec-propose').click(); }
    });deliver.disabled=!ready;
    actions.append(analyze,review,deliver);guide.append(actions);
    if(task.id==='overseas')return;
    guide.append(node('small',task.id==='review'?t('交付：填写审阅意见后，在“审阅工具与隔天续审”导出审阅单。','Deliverable: record your review, then export it from the review tools.'):t('交付：一集、约一分钟的试做起点，可自行调整。进入提案后填写选场理由与验收条件。','Deliverable: a one-minute, one-episode starting point, editable in the pitch. Add your scene rationale and acceptance criteria.')));
  }
  function render() {
    root.replaceChildren();
    root.append(node('p',t('同一篇原创故事，三种开发任务。先看交付，再用自己的稿件开始。','One original story, three development tasks. Explore a deliverable, then start with your manuscript.'),'template-library-intro'));
    const grid=node('div',null,'task-template-grid');
    for(const item of templates){
      const card=node('article',null,'task-template-card');
      // Reuse credited visual references. These are mood references, not generated pilot results.
      const img=node('img'); img.src=new URL('./study-media/'+item.image+'.webp',import.meta.url).href; img.alt='';img.loading='lazy';card.append(img);
      const body=node('div',null,'task-template-body');body.append(node('small',label(item.audience)),node('h2',label(item.title)),node('p',label(item.intro)),node('p',label(item.output),'field-status'));
      const actions=node('div',null,'template-actions');const view=button(t('查看实例','View example'),()=>{selected=item.id;opened=true;render();document.querySelector('#task-example-detail').focus();});view.setAttribute('aria-expanded',String(opened&&selected===item.id));view.setAttribute('aria-controls','task-example-detail');
      actions.append(view,button(t('用我的稿件创建','Use my manuscript'),()=>start(item.id,false)));body.append(actions);card.append(body);grid.append(card);
    } root.append(grid);
    const credit=node('p',t('封面为摄影风格参考，不代表本项目试拍成片。','Covers are photographic mood references, not footage produced by this project.'),'field-status'); const creditLink=node('a',t('查看图像署名','Image credits'));creditLink.href=new URL('./study-media/look-credits.json',import.meta.url).href;credit.append(' ',creditLink);root.append(credit);
    const detail=node('section',null,'task-example-detail');detail.id='task-example-detail';detail.tabIndex=-1;detail.hidden=!opened;root.append(detail);
    if(opened){ const item=templates.find(x=>x.id===selected);detail.append(node('small',t('原创演示 · 人工编写 · 待实际试做','Original demonstration · editorial example · not production-validated')),node('h2',label(item.title)));for(const section of item.sections){const block=node('section');block.append(node('h3',t(section[0],section[1])),node('p',t(section[2],section[3])));detail.append(block);}
      const actions=node('div',null,'template-actions');const run=button(t('用示例跟着做','Try guided example'),()=>start(item.id,true),'primary');run.disabled=document.querySelector('#template-open-sample').disabled;
      actions.append(run,button(t('用我的稿件创建','Use my manuscript'),()=>start(item.id,false)),button(t('下载实例说明','Download example'),()=>{const text=['# '+label(item.title),t('原创演示，不是实际试做结果。','Original demonstration, not production results.'),...item.sections.map(s=>'## '+t(s[0],s[1])+'\n'+t(s[2],s[3]))].join('\n\n');const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));const a=node('a');a.href=url;a.download=item.id+'-example.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}));detail.append(actions);
    }
  }
  document.addEventListener('development:report',renderGuide);
  document.querySelector('#story').addEventListener('input',renderGuide);
  new MutationObserver(renderGuide).observe(document.querySelector('#report-state'),{childList:true,characterData:true,subtree:true});
  new MutationObserver(render).observe(document.querySelector('#template-open-sample'),{attributes:true,attributeFilter:['disabled']});
  document.addEventListener('desk:language',()=>{render();renderGuide();});
  watchGuidePrefill('workbench',state=>{
    if (state.role !== 'author') return;
    guideContext = state;
    const template = {'live-short':'live','aigc-short':'aigc'}[state.format] || 'review';
    task = templates.find(item=>item.id===template);
    renderGuide();
    requestAnimationFrame(()=>{
      if (guide.hidden || guide.closest('[data-pane]').hidden) return;
      guide.querySelector('.task-guide-head strong')?.focus({preventScroll:true});
      guide.scrollIntoView({block:'nearest'});
    });
  });
  render();
}

