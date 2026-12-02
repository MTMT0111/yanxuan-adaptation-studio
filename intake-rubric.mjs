import {analyzeStory} from './analysis.mjs';

export const intakeRubricVersion = 'intake-evidence-v2';

const dimensions = {
  opening: ['开篇异常与时限','Opening disruption or deadline','开篇正文中找到需要解释的变故或时限。','An early cue signals a disruption or deadline.','连读开场，核对观众何时知道谁会失去什么。','Read the opening to establish who could lose what, and when the audience learns it.'],
  conflict: ['冲突与选择','Conflict and choice','原句出现拒绝、阻止或强制要求的措辞。','The passage contains wording of refusal, obstruction or compulsion.','追到下一步行动，核对这次对抗是否带来实际代价。','Follow the next action to check whether the opposition has a tangible consequence.'],
  relation: ['人物与关系','Characters and relationships','同一分句中出现两种人物指称和交涉措辞。','Two distinct character references occur near an exchange in the same clause.','核实名字、关系双方与各自诉求，尤其是受影响的一方。','Identify both parties, their objectives and who is affected by the exchange.'],
  visual: ['可拍动作','Actions visible on screen','动作与具体物件出现在同一短句中。','An action appears close to a concrete prop in the same clause.','复核道具、演员和场地，并判断动作在镜头里能否讲清信息。','Check the props, cast and setup, then test whether the action communicates the information on camera.']
};
const conflict = /拒绝|拒签|制止|阻止|拦下|阻拦|逼迫|强迫|逼着|勒令|威胁|赶出去|不准|不许/gu;
const deadline = /只剩(?:下)?[零一二三四五六七八九十百千万半\d]+(?:秒|分钟|小时|天)|限(?:她|他|我|你|他们|她们)[^。！？；，,\s]{0,5}(?:之内|之前)/gu;
const relation = /母亲|父亲|妈妈|爸爸|女儿|儿子|丈夫|妻子|姐姐|妹妹|哥哥|弟弟|老板|上司|同事|师父|徒弟|老师|学生/u;
const people = new RegExp(relation.source+'|[我你他她]们?','gu');
const exchange = /交给|还给|索要|追问|拒绝|求助|逼迫|承诺|让步|还钱|借钱|讨回|签字/gu;
const prop = /信封|合同|钥匙|门锁|房门|账本|收据|手机|照片|录音笔|签字笔|银行卡|证件|杯子|药瓶|档案袋|票根|账单|硬币|铜钱|大钱|银元|钱包/u;
const motion = /拿起|摔碎|撕开|撕碎|递给|交给|锁上|推开|打开|藏起|摊开|扔掉|掏出|摸出|放下|拆开|塞进/gu;
const clauseBreak = /[，、,：:；;。！？!?\r\n]|但是|然而|反而|转而|而是|却/u;
const roleAfterPronoun = new RegExp('^(?:'+relation.source+')','u');
const hypothetical = /如果|假如|要是|倘若|想象|设想/u;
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
  if (/(?:拒绝|禁止|不能|能否|是否)(?:去|再|亲手)?$/u.test(left)) return false;
  return prop.test(left) || prop.test(right);
}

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
    'vertical-live': [
      {id:'pilot',text:evidence.visual ? '用动作原句圈出画内必见的道具，把演员、场地和估价交制片核实。':'请编辑先补一段镜头能拍到的动作，再列演员、场地和估价。',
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
      for (const [id,re,accept] of [['conflict',conflict],['relation',exchange,bothParties],['visual',motion,nearbyProp]]) {
        if (found[id] || (id==='relation' && !relation.test(line))) continue;
        const at=match(line,re,accept);
        if (at>=0) {
          const quote = span(text,ch,idx,offset,offset+line.length,offset+at);
          if (id !== 'relation' || relation.test(quote.excerpt)) found[id] = quote;
        }
      }
      if (found.conflict && found.relation && found.visual) break;
    }
  }
  return {version:intakeRubricVersion,sourceLength:text.length,dimensions:Object.entries(dimensions).map(([id,[label,labelEn,observation,observationEn,gap,gapEn]])=>({
    id,label,labelEn,state:found[id] ? 'cue' : 'needs-reading',
    observation:found[id] ? observation : id==='opening' ? '开篇窗口未定位到明确线索。' : '现有规则未找到足以引用的原句。',
    observationEn:found[id] ? observationEn : id==='opening' ? 'No explicit cue located in the opening window.' : 'The rules could not locate a sufficient source passage.',
    gap,gapEn,evidence:found[id] ? [found[id]] : []
  })),tasks:purchaseQuestions(found)};
}
