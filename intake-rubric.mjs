import {analyzeStory} from './analysis.mjs';

export const intakeRubricVersion = 'intake-evidence-v4';

export const manuscriptOrigins = {
  unknown:['来源待核','Source unverified'],zhihu:['知乎盐言故事','Zhihu Salt Stories'],
  qidian:['起点中文网','Qidian'],fanqie:['番茄小说','Fanqie Novel'],other:['其他来源','Other source']
};
export const manuscriptScopes = {
  unknown:['范围待确认','Scope unconfirmed'],complete:['完整已完结作品','Complete finished work'],
  opening:['开篇试读','Opening preview'],installment:['连载至当前章','Ongoing serial'],
  excerpt:['节选或单卷','Excerpt or single volume']
};
export const intakeTasks={'vertical-live':['真人竖屏初审','Vertical live-action review'],'aigc-pilot':['AIGC 镜头试做','AI shot pilot'],'english-pilot':['英语试改初审','English-language pilot review']};

export function planIntakeReview(rubric, scope, genre) {
  const limits = {
    unknown:['确认材料范围','Confirm the material supplied','先向供稿方确认这份文件是全稿、连载还是选段，再决定是否需要补读结局。','Ask the submitter whether this is the complete work, a serial or an extract before assessing its resolution.'],
    opening:['补读中段与兑现章','Request the middle and payoff','请作者补一章让主人公付出代价的中段，以及兑现开篇承诺的一章。当前可核对开场和场景动作。','Request one middle chapter in which the protagonist pays a price and one that resolves the opening promise. Review the opening and staging in the meantime.'],
    installment:['核对已完结情节单元','Review a completed serial arc','请标出最近一个已闭合的情节单元和对应章节；末段只代表本次来稿进度，整部结局仍待补读。','Identify the most recent resolved arc and its chapters. The last supplied passage marks the serial’s current progress. Its final resolution remains open.'],
    excerpt:['索取前因和后果','Request the preceding choice and consequence','请补充选段前人物作选择的一章，以及选段后体现其后果的一章，再评估跨章推进。','Request the chapter where the preceding choice is made and the chapter where its consequence appears, then review the causal chain.']
  };
  const has = id => rubric?.dimensions?.some(d=>d.id===id && d.evidence.length);
  const route = scope==='complete' ? has('conflict') && has('visual')
    ? ['交编辑核对试拍场','Review a pilot scene','可定位的冲突和动作已出现。请连读，确认两者是否属于同一条因果链，再选定试拍场。','Conflict and action are locatable. Read them in context to verify the causal link before selecting a pilot scene.']
    : ['安排人工通读','Assign a close reading','请编辑手工标出一次有后果的选择及其可拍动作，并复核规则可能漏掉的含蓄表达。','Locate a consequential choice and its visible action by hand. Check for understated storytelling the cue rules may miss.']
    : limits[Object.hasOwn(limits,scope)?scope:'unknown'];
  const genreQuestion = ({
    '悬疑':['哪条已出现的线索能被观众提前看见？揭晓时能回指哪个镜头？','Which clue could viewers see in advance, and which shot could the reveal call back to?'],
    '逆袭':['谁让主角付出代价？找出反击后立场或资源确实改变的一段。','Who imposes a cost? Find a passage where the response materially changes status or resources.'],
    '甜宠':['找一次双方主动靠近或退让的动作，核对关系在下一场如何变化。','Locate a voluntary advance or concession, then check how the relationship changes in the following scene.'],
    '现实':['哪个日常决定产生了具体后果？人物的处境能用什么动作或物件交代？','Which everyday choice has a concrete consequence? What action or prop conveys the situation?']
  })[genre] || ['让第二位编辑复述主角的选择与代价，再核对双方引用的原句。','Ask a second editor to restate the protagonist’s choice and cost, then compare the cited text.'];
  return {title:route.slice(0,2),reason:route.slice(2),genreQuestion};
}

const dimensions = {
  opening: ['开篇异常与时限','Opening disruption or deadline','开篇正文中找到需要解释的变故或时限。','An early cue signals a disruption or deadline.','连读开场，核对观众何时知道谁会失去什么。','Read the opening to establish who could lose what, and when the audience learns it.'],
  conflict: ['冲突与选择','Conflict and choice','原句出现拒绝、阻止或强制要求的措辞。','The passage contains wording of refusal, obstruction or compulsion.','追到下一步行动，核对这次对抗是否带来实际代价。','Follow the next action to check whether the opposition has a tangible consequence.'],
  relation: ['人物与关系','Characters and relationships','同一分句中出现两种人物指称和交涉措辞。','Two distinct character references occur near an exchange in the same clause.','核实名字、关系双方与各自诉求，尤其是受影响的一方。','Identify both parties, their objectives and who is affected by the exchange.'],
  visual: ['可拍动作','Actions visible on screen','原句可定位到道具操作、人物的身体接触或改道动作。','The passage contains a cue for prop handling, physical contact or a change of route.','连读相邻段落，核对动作的主体、对象及其是否改变后续情节。','Read the adjacent passages to verify who acts, what they act on and whether the action affects what follows.']
};
const conflict = /拒绝|拒签|制止|阻止|拦下|阻拦|逼迫|强迫|逼着|勒令|威胁|赶出去|不准|不许/gu;
const deadline = /只剩(?:下)?[零一二三四五六七八九十百千万半\d]+(?:秒|分钟|小时|天)|限(?:她|他|我|你|他们|她们)[^。！？；，,\s]{0,5}(?:之内|之前)/gu;
const relation = /母亲|父亲|妈妈|爸爸|女儿|儿子|丈夫|妻子|姐姐|妹妹|哥哥|弟弟|老板|上司|同事|师父|徒弟|老师|学生/u;
const people = new RegExp(relation.source+'|[我你他她]们?','gu');
const exchange = /交给|还给|索要|追问|拒绝|求助|逼迫|承诺|让步|还钱|借钱|讨回|签字/gu;
const prop = /信封|合同|钥匙|门锁|房门|账本|收据|手机|照片|录音笔|签字笔|银行卡|证件|杯子|药瓶|档案袋|票根|账单|硬币|铜钱|大钱|银元|钱包/u;
const motion = /拿起|摔碎|撕开|撕碎|递给|交给|锁上|推开|打开|藏起|摊开|扔掉|掏出|摸出|放下|拆开|塞进/gu;
const assistance = /(?:搀扶|[搀扶])(?:起|住|着|著)?|托住|拉住|接住/gu;
const changeRoute = /折返|返回|改走|改道|绕道/gu;
const person = '(?:' + relation.source + '|[我你他她伊]们?|车夫|司机|行人|路人|老人|[男女]人|孩子|伤员)';
const subject = new RegExp('^(?:[这那]位?|一位|一个|老)?' + person + '(?!的)','u');
const bodyPart = '(?:手臂|胳膊|臂膊|肩膀)';
const recipientPhrase = '(?:了)?(?:[这那]个?|一位|一个)?(?:老|小)?(?:' + person + '(?:的' + bodyPart + ')?|' + bodyPart + ')';
const recipient = new RegExp('^' + recipientPhrase + '(?=$|[向往走过进出回到上下]|一起|慢慢|起来|起身|立定|不放)','u');
const frontedRecipient = new RegExp('^' + recipientPhrase + '$','u');
const routePlace = /岔路(?:口)?|路口|街口|巷口|[大小山]路|小巷|巷子|小道|大街|人行道/u;
// An omitted subject can continue a physical action across a comma.
const physicalLead = /^(?:[便就也又才已仍然先再正却]|赶紧|连忙|慢慢|原路|转身|随即|立即|亲手|已经|[在从].{1,7}(?:处|口|边|旁)|(?:挑|提|背|扛)[着著].{1,4})*$/u;
const ongoingAction = /^(?:脚步|迈步|停下|停住|站定|转身|放下|弯腰|俯身|蹲下|起身|伸手|走到|跑到)/u;
const visualUncertain = /仿佛|好像|犹如|宛如|好似|似乎|本想|想(?:要|着|像|象)|打算|计划|准备|假设|以为|梦见|要不要|是否|能否|可以|可能|拒绝|禁止|不能|差点/u;
const abstractRoute = /人生|命运|思绪|记忆|想象|比喻/u;
const clauseBreak = /[，、,：:；;。！？!?\r\n]|但是|然而|反而|转而|而是|却/u;
const roleAfterPronoun = new RegExp('^(?:'+relation.source+')','u');
const hypothetical = /如果|假如|假设|要是|倘若|想象|设想/u;
const negated = /(?:没(?:有)?|并未|从未|尚未|不曾|并非|并不|不要|不想|打算|准备|计划|想要|差点|差一点|假装)[^。！？；，、,!?;\n]{0,8}$/u;

function affirmed(line, index) {
  const sentence = line.slice(Math.max(0,index-100),index).split(/[。！？!?；;\r\n]/u).at(-1);
  const clause = sentence.split(clauseBreak).at(-1).replace(/(?:没有|毫不|未曾)犹豫(?:就|便|地)?$/u,'');
  return !negated.test(clause) && !/(?:不|未)(?:再|曾|会|敢|肯)?$/u.test(clause) && !hypothetical.test(sentence);
}
function match(line, re, accept) {
  re.lastIndex = 0;
  for (const hit of line.matchAll(re)) {
    if (!affirmed(line,hit.index)) continue;
    if (accept && !accept(line,hit)) continue;
    return hit.index;
  }
  return -1;
}

function nearbyProp(line, verb) {
  const left = line.slice(Math.max(0,verb.index-13),verb.index).split(clauseBreak).at(-1).split(motion).at(-1);
  const end = verb.index+verb[0].length;
  const right = line.slice(end,end+13).split(clauseBreak)[0].split(motion)[0];
  if (/^(?:着|著)?的/u.test(right)) return false;
  if (/(?:拒绝|禁止|不能|能否|是否)(?:去|再|亲手)?$/u.test(left)) return false;
  return prop.test(left) || prop.test(right);
}

function physicalAction(line, verb, route) {
  const before = line.slice(Math.max(0,verb.index-80),verb.index);
  const parts = before.split(clauseBreak);
  const left = parts.pop().trim().replace(/^[—「『“]+/u,'');
  const end = verb.index+verb[0].length;
  const right = line.slice(end,end+32).split(clauseBreak)[0];
  if (/的(?:计划|打算|念头|建议|想法|可能)/u.test(right)) return false;
  const localActor = subject.exec(left);
  const modifiers = localActor ? left.slice(localActor[0].length) : left;
  const [lead,object] = modifiers.split('把');
  if (!physicalLead.test(lead) || visualUncertain.test(left)) return false;
  if (!localActor) {
    const previous = parts.filter(part=>part.trim()).at(-1)?.trim() || '';
    const previousActor = subject.exec(previous);
    if (!previousActor || !ongoingAction.test(previous.slice(previousActor[0].length)) || visualUncertain.test(previous)) return false;
  }
  if (object!==undefined) return !route && frontedRecipient.test(object) && /^(?:了)?(?:起来|起身|站稳|坐稳|$)/u.test(right);
  if (!route) return recipient.test(right);
  return !abstractRoute.test(left+right) && (routePlace.test(left) || routePlace.test(right.slice(0,12)));
}

function visualCue(line) {
  const propAt = match(line,motion,(text,verb) =>
    !visualUncertain.test(text.slice(Math.max(0,verb.index-80),verb.index).split(clauseBreak).at(-1)) && nearbyProp(text,verb));
  const bodyAt = match(line,assistance,(text,verb)=>physicalAction(text,verb,false));
  const routeAt = match(line,changeRoute,(text,verb)=>physicalAction(text,verb,true));
  const positions = [propAt,bodyAt,routeAt].filter(at=>at>=0);
  return positions.length ? Math.min(...positions) : -1;
}

const findCue = {
  conflict: line=>match(line,conflict),
  relation: line=>relation.test(line) ? match(line,exchange,bothParties) : -1,
  visual: visualCue
};

function bothParties(line, verb) {
  const left = line.slice(Math.max(0,verb.index-40),verb.index).split(clauseBreak).at(-1);
  const right = line.slice(verb.index,verb.index+40).split(clauseBreak)[0];
  const context = left + right;
  if (!relation.test(context)) return false;
  const names = new Set();
  for (const person of context.matchAll(people)) {
    const following = context.slice(person.index+person[0].length);
    if (following.startsWith('的') || (/^[我你他她]/u.test(person[0]) && roleAfterPronoun.test(following))) continue;
    names.add(person[0]);
  }
  return names.size>=2;
}

function span(text, chapter, chapterIndex, start, end, at) {
  const full = text.slice(start,end);
  start += full.length - full.trimStart().length;
  end -= full.length - full.trimEnd().length;
  const bounded = end - start > 180;
  if (bounded) {
    at = Math.min(end - 1,Math.max(start,at));
    start = Math.max(start,at-60);
    end = Math.min(end,start+160);
    if (/[\uDC00-\uDFFF]/u.test(text[start])) start++;
    if (/[\uD800-\uDBFF]/u.test(text[end-1])) end--;
  }
  return {chapterId:chapter.id,chapterTitle:chapter.title,chapterIndex,start,end,excerpt:text.slice(start,end),truncated:bounded};
}

function prefixEnd(text, start, end, budget) {
  let pos=start, count=0;
  while(pos<end && count<budget) {
    const char=String.fromCodePoint(text.codePointAt(pos));
    pos+=char.length;
    if(!/\s/u.test(char)) count++;
  }
  return {end:pos,count};
}

function purchaseQuestions(evidence) {
  return {
    'aigc-pilot': [
      {id:'continuity',text:'从同一个可拍动作列出角色、道具和动作先后。用同一模型与参考图对照两版提示词，只改变一个描述。',en:'Take one visible action and specify the character, prop and action order. Compare two prompts with the same model and reference image, varying one description.'},
      {id:'playback',text:'回看两版输出，记录人物或道具有无跳变、动作是否读得懂，并保留模型版本、提示词和失败镜头。',en:'Review both outputs for character and prop continuity and legible action. Record the model version, prompts and failed shots.'}
    ],
    'vertical-live': [
      {id:'pilot',text:evidence.visual ? '圈出镜头必须交代的人物动作与现场细节，把演员、场地和估价交制片核实。':'请编辑先补一段镜头能拍到的动作，再列演员、场地和估价。',
        en:evidence.visual ? 'List what must be visible in the cited action. Have production confirm cast, locations and cost.' : 'Find an observable action first, then confirm cast, locations and cost.'},
      {id:'cut',text:'核对相邻段的因果，选出可试剪的集末切点，再确认指定团队的试拍授权。',en:'Trace cause and effect across nearby passages, choose a cut to test and verify pilot permission for the named team.'}
    ],
    'english-pilot': [
      {id:'local-read',text:evidence.relation ? '把关系原句交目标市场读者试读，记录称谓、动机和利害关系需要补充的语境。':'先标出关键人物的关系和动机，再请目标市场读者复述。',
        en:evidence.relation ? 'Ask a target-market reader to explain the cited relationship, motivations and stakes; note missing context.' : 'Identify the key relationship and motives, then ask a target-market reader to restate them.'},
      {id:'rights',text:'向采购方确认目标地区、受众与交付形态，并向权利方核对英语试译和试改授权范围。',en:'Confirm target territory, audience and deliverables with the buyer, and English translation and pilot rights with the rights holder.'}
    ]
  };
}

function readingSamples(text,chapters) {
  const bodies = chapters.map((ch,index)=>({ch,index,length:ch.end-ch.bodyStart})).filter(b=>b.length>0 && text.slice(b.ch.bodyStart,b.ch.end).trim());
  const size=bodies.reduce((sum,b)=>sum+b.length,0);
  if(!size)return [];
  const samples=[];
  for(const [position,ratio] of [['first',0],['middle',.5],['last',1]]) {
    let offset=Math.floor((size-1)*ratio),body=bodies[0];
    for(const candidate of bodies){
      body=candidate;
      if(offset<body.length)break;
      offset-=body.length;
    }
    const {ch,index}=body;
    const from=ch.bodyStart;
    let passage;
    for(const sentence of text.slice(from,ch.end).matchAll(/[^。！？!?；;\r\n]+[。！？!?；;]*/gu)) {
      if(!sentence[0].trim())continue;
      const start=from+sentence.index,end=start+sentence[0].length;
      const at=Math.max(start,Math.min(end-1,from+offset));
      passage=span(text,ch,index,start,end,at);
      if(end>from+offset)break;
    }
    if(passage && !samples.some(point=>point.start===passage.start && point.end===passage.end)){
      samples.push({...passage,position});
    }
  }
  return samples;
}

// Chapters come from the same analysis already used to produce the queue summary.
export function buildIntakeRubric(text, chapters) {
  const found = {};
  let openingBudget = 300;
  for (const [idx,ch] of chapters.entries()) {
    const start = ch.bodyStart, end = ch.end;
    const opening = prefixEnd(text,start,end,openingBudget);
    openingBudget -= opening.count;
    if (!found.opening && opening.count) {
      const part = text.slice(start,opening.end);
      const cues = analyzeStory(part,{includeEvidence:true}).hookPositions.map(cue=>cue.start);
      const time = match(part,deadline);
      if (time>=0) cues.push(time);
      const position = cues.sort((a,b)=>a-b).find(at=>affirmed(part,at));
      if (position!==undefined) {
        const before = part.slice(0,position);
        const first = Math.max(...Array.from('。！？!?；;\r\n',mark=>before.lastIndexOf(mark)))+1;
        const stop = /[。！？!?；;\r\n]/u.exec(part.slice(position));
        found.opening = span(text,ch,idx,start+first,start+(stop ? position+stop.index+1 : part.length),start+position);
        if (!stop && opening.end<end) found.opening.truncated = true;
      }
    }
    if (found.conflict && found.relation && found.visual) {
      if (!openingBudget || found.opening) break;
      continue;
    }
    for (const s of text.slice(start,end).matchAll(/[^。！？!?；;\r\n]+[。！？!?；;]*/gu)) {
      const line=s[0], offset=start+s.index;
      for (const [id,locate] of Object.entries(findCue)) {
        if (found[id]) continue;
        const at=locate(line);
        if (at>=0) {
          const quote = span(text,ch,idx,offset,offset+line.length,offset+at);
          if (id !== 'relation' || relation.test(quote.excerpt)) found[id] = quote;
        }
      }
      if (found.conflict && found.relation && found.visual) break;
    }
  }
  return {version:intakeRubricVersion,sourceLength:text.length,samples:readingSamples(text,chapters),dimensions:Object.entries(dimensions).map(([id,[label,labelEn,observation,observationEn,gap,gapEn]])=>({
    id,label,labelEn,state:found[id] ? 'cue' : 'needs-reading',
    observation:found[id] ? observation : id==='opening' ? '开篇窗口未定位到明确线索。' : '现有规则未找到足以引用的原句。',
    observationEn:found[id] ? observationEn : id==='opening' ? 'No explicit cue located in the opening window.' : 'The rules could not locate a sufficient source passage.',
    gap,gapEn,evidence:found[id] ? [found[id]] : []
  })),tasks:purchaseQuestions(found)};
}
