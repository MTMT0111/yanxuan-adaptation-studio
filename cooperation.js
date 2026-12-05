import { interfaceCopy } from './interface-copy.js';
import { registerCopy, t } from './language.js';
import { getBuyerDecision } from './editorial-decision.mjs';
import { createOverseasDesk } from './overseas-desk.js';
import { resourceChecks } from './selection-batch.mjs';
import { proposalRequirements } from './international-review.mjs';
import { readBallot } from './scene-ballot.mjs';

registerCopy({
  '选择提案来源': 'Choose a proposal source',
  '已存项目': 'Saved project',
  '打开项目库': 'Open the project library',
  '新稿件': 'New manuscript',
  '前往稿件审阅': 'Go to manuscript review',
});

const $ = id => document.getElementById('coop-' + id);
function value(id) { return $(id).value.trim(); }
function part(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function excerpt(text, max = 180) {
  const chars = Array.from(text.trim());
  return chars.length > max ? chars.slice(0, max).join('') + '…' : chars.join('');
}
const plans = {
  'AIGC 竖屏短剧': '先做三个竖屏关键镜头的动态预演。锁定角色与道具，在两次切镜后检查人物外观、动作方向和关键信息是否一致。',
  '真人竖屏短剧': '先排演一场双机位竖屏样戏。记录演员人数、可合用的场地和关键道具，试拍后检查近景里的反应能否说明人物关系。',
  '二维动画短剧': '先交一页角色姿态和三格分镜，用临时音轨制作动态分镜。检验轮廓是否清楚、转折能否靠动作读懂。',
  '剧集试播场': '先写一场试播戏和它的前后场衔接，围读时检查角色目标是否延续，以及哪条矛盾能推动下一集。',
  '电影或短片概念场': '先做一场概念分镜和声音方案，检验单个场景能否承担人物变化，再核算主场地和拍摄日需求。',
};
const englishPlans = {
  'AIGC 竖屏短剧': 'Previsualize three key shots in portrait format. Lock character and prop references. Check appearance, action direction and continuity across two cuts.',
  '真人竖屏短剧': 'Rehearse one scene in portrait format with two camera positions. Record cast, locations and props. Check whether close-ups convey the characters’ relationship.',
  '二维动画短剧': 'Prepare character poses and three storyboard panels with a scratch track. Check silhouettes and whether the action conveys the turn.',
  '剧集试播场': 'Draft a pilot scene with transitions into and out of it. At the table read, verify the character’s goal and what conflict can drive the next episode.',
  '电影或短片概念场': 'Storyboard one scene and plan its sound. Test whether the scene can carry the character change, then estimate locations and shoot days.',
};
const prompts = {
  '悬疑': '试读者能否说清人物刚刚发现了什么，并区分线索与已确定的事实？',
  '逆袭': '观众能否指出主角第一次改变局面的动作，以及为此付出的代价？',
  '甜宠': '观众能否仅凭两人的举动，说出关系在这场戏前后有什么变化？',
  '现实': '观众是否理解角色当下能做的选择，并相信这个选择在现实中成立？',
};
const savedFieldIds = ['author', 'buyer', 'team', 'stage'];
const decisionLabels = {
  hold: ['暂缓开发', 'Hold development'],
  revise: ['补证后复审', 'Revise and reassess'],
  pilot: ['建议试改', 'Recommend a pilot'],
  unreviewed: ['待编辑完成初评', 'Editorial review pending'],
  'other-chapter': ['当前选章待复核', 'Selected chapter needs review'],
};
const nextSteps = {
  hold: ['保留暂缓依据，记录哪些变化值得重启讨论。', 'Record the grounds for holding development and what would warrant reopening the discussion.'],
  revise: ['按待核问题补充材料，交回编辑复审。', 'Gather evidence for the outstanding questions and return the brief for editorial review.'],
  unreviewed: ['请编辑填写全稿结论、支撑章节和依据，再交付采购意见。', 'Record an editorial decision, its supporting chapter and rationale before handing off the brief.'],
  'other-chapter': ['回到初评选定的支撑章节，或由编辑补评当前章节。', 'Return to the supporting chapter, or have an editor assess the selected chapter.'],
  pilot: ['建议安排一次选片会，核对受众、试做预算和授权范围。', 'Discuss the audience, pilot budget and rights scope in an acquisitions meeting.'],
};
const textWithin = (text, limit) => typeof text === 'string' && text.length <= limit;
const inChapter = (range, entry) => entry && Number.isInteger(range?.start) && Number.isInteger(range?.end)
  && range.start >= entry.start && range.end <= entry.end && range.start < range.end;
async function hashManuscript(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createCooperation(getContext, onEdit, getProjectId) {
  let current;
  let documentText;
  let opened = false;
  let material = 'buyer';
  let lines = [];
  let choices = [];
  let selection = null;
  let adoptedBallot = null;
  const deliveries = new Map();
  const exportedBriefs = new Map();
  const sceneDrafts = new Map();
  const memos = new Map();
  const replies = new Map();
  const replyFields = ['decision', 'preserve', 'scope', 'recipient', 'reference'];
  let dirty = false;
  function changed() {
    dirty = true;
    onEdit();
  }
  const overseas = createOverseasDesk(changed,() => {
    $('rights').value = 'pending';
    render();
    changed();
  },async text => {
    if (getContext().text !== text) return;
    const id=getProjectId?.();
    if (id) return {kind:'project',id};
    const hash=await hashManuscript(text);
    if (getContext().text === text && !getProjectId?.()) return {kind:'manuscript',id:hash};
  },copy => rememberExport('international',copy));
  function editOnMobile(open) {
    $('content').dataset.mobileEdit = String(open);
    $('toggle').setAttribute('aria-expanded', String(open));
    $('toggle').textContent = open ? '查看成稿' : '编辑提案';
  }
  $('toggle').onclick = () => editOnMobile($('content').dataset.mobileEdit !== 'true');
  $('show-preview').onclick = () => {
    editOnMobile(false);
    $('letter').focus();
  };
  function chapter() { return current?.chapters[Number(value('chapter'))]; }
  function matchingBallot(range) {
    return adoptedBallot && adoptedBallot.projectId === getProjectId?.() && adoptedBallot.chapterId === chapter()?.id
      && range?.start === adoptedBallot.start && range.end === adoptedBallot.end ? adoptedBallot : null;
  }
  function selected() { return choices[Number(value('quote'))]?.text || ''; }
  function replyKey() {
    const range = choices[Number(value('quote'))];
    return JSON.stringify([chapter()?.id, range?.start, range?.end, value('format'), value('author')]);
  }
  function displayReply() {
    const reply = replies.get(replyKey());
    for (const field of replyFields) $('reply-' + field).value = reply?.[field] || '';
  }
  function recordReply() {
    const reply = Object.fromEntries(replyFields.map(field => [field, value('reply-' + field)]));
    const key = replyKey();
    if (Object.values(reply).some(Boolean)) replies.set(key, reply);
    else replies.delete(key);
  }
  function replyStatus(reply, buyer) {
    if (!reply) return '本次选段尚无作者回复。';
    if (!reply.decision || !reply.reference) return '补齐结论及出处后核对展示范围。';
    if (reply.decision === 'pilot' && !reply.scope) return '同意试改后填写具体范围。';
    return canShareReply(reply, buyer) ? '回复对象与采购接收方一致，可核对选段分享。' : '已记录。本次材料限内部。';
  }
  function canShareReply(reply, buyer) {
    return Boolean(reply.decision === 'pilot' && reply.scope && reply.reference && buyer && reply.recipient === buyer);
  }
  function memoKey() { return chapter()?.id || ''; }
  function displayMemo() {
    const memo = memos.get(memoKey());
    $('editor').value = memo?.editor || '';
    $('audience').value = memo?.audience || '';
  }
  function prepareChoices() {
    const entry = chapter();
    if (!entry) return;
    const text = getContext().text;
    choices = (entry.plot || []).map(f => ({ label:f.label, start:f.start, end:f.end, text:text.slice(f.start, f.end) })).filter(q => q.text.trim());
    if (!choices.length) {
      const end = Math.min(entry.end, entry.start + 220);
      choices = [{ label:'本章开头', start:entry.start, end, text:text.slice(entry.start,end) }];
    }
    const scene = sceneDrafts.get(entry.id)?.source;
    if (adoptedBallot?.chapterId === entry.id && adoptedBallot.projectId === getProjectId?.() &&
        !choices.some(q => q.start === adoptedBallot.start && q.end === adoptedBallot.end)) {
      const {start,end} = adoptedBallot;
      choices.push({label:t('双人选场采纳段','Adopted passage'),start,end,text:text.slice(start,end)});
    }
    if (scene && !choices.some(q => q.start === scene.start && q.end === scene.end)) {
      choices.push({label:'试改剧本选段', start:scene.start, end:scene.end, text:text.slice(scene.start,scene.end)});
    }
    if (selection?.chapterId === entry.id && !choices.some(q => q.start === selection.start && q.end === selection.end)) {
      const {start,end} = selection;
      choices.push({label:t('批次选段','Selection passage'),start,end,text:text.slice(start,end)});
    }
    $('quote').replaceChildren(...choices.map((c, i) => new Option(c.label + ' · ' + excerpt(c.text, 24), i)));
    displayMemo();
  }
  function chooseRange({start,end},label) {
    let index = choices.findIndex(choice => choice.start === start && choice.end === end);
    if (index < 0) {
      index = choices.length;
      const source = getContext().text.slice(start,end);
      choices.push({label,start,end,text:source});
      $('quote').add(new Option(label + ' · ' + excerpt(source,24),index));
    }
    $('quote').selectedIndex = index;
  }
  function render() {
    const c = chapter();
    if (!opened || !c) return;
    const context = getContext();
    const title = context.title || '未命名稿件';
    const quote = selected();
    const reply = replies.get(replyKey());
    const buyer = value('buyer');
    const range = choices[Number(value('quote'))];
    const linked = selection?.chapterId === c.id && range?.start === selection.start && range?.end === selection.end;
    const ballot = matchingBallot(range);
    const sourceNote = $('ballot-source');
    sourceNote.hidden = !ballot;
    sourceNote.textContent = ballot ? t('双人选场 · 已采纳编辑 ','Independent review · Adopted editor ') + ballot.slot
      + ' · ' + c.title + ' [' + ballot.start + ', ' + ballot.end + ') · ' + ballot.reason : '';
    const blocked = !buyer || ((linked || ballot || reply) && !canShareReply(reply || {}, buyer)) || (linked && selection.rights === 'restricted');
    if (blocked) $('rights').value = 'pending';
    $('rights').disabled = Boolean(blocked);
    const rights = value('rights') === 'approved';
    const author = material === 'author';
    $('content').dataset.materialView = material;
    const recipient = author ? value('author') || t('作者老师', 'the author') : value('buyer') || t('内容采购团队', 'the acquisitions team');
    $('recipient').textContent = t('致 ', 'To ') + recipient;
    $('scope').textContent = author ? '附试读选段' : rights ? '已确认可附选段' : buyer ? '仅附编辑意见'
      : t('采购接收方待填 · 仅附编辑意见', 'Recipient pending · Editorial notes only');
    $('note').textContent = '';
    const note = context.notes.get(c.id);
    const assessment = context.notes.get(null)?.assessment;
    const supportingChapter = assessment?.chapterId && current.chapters.find(entry => entry.id === assessment.chapterId);
    const decision = getBuyerDecision({assessment, chapterId:c.id, reply});
    const pilot = decision === 'pilot';
    const invitedForAssessment = author && pilot;
    const direction = note?.direction || context.notes.get(null)?.direction;
    const target = value('format');
    const format = t(target, interfaceCopy[target] || target);
    overseas.render({title, chapter:c, range, quote, sourceText:context.text, assessment, assessmentChapterTitle:supportingChapter?.title,
      decision, rights, buyer, format:target, material, reply, adoptedPassage:Boolean(ballot)});
    $('reply-context').textContent = [c.title, format, range && excerpt(range.text, 30)].filter(Boolean).join(' · ');
    $('reply-status').textContent = replyStatus(reply, buyer);
    const draft = $('letter');
    draft.replaceChildren();
    lines = [];
    function write(tag, text, isCopy = true) {
      let localized = isCopy ? t(text, interfaceCopy[text] || text) : text;
      if ((linked || ballot) && !author && !rights && quote) localized = localized.replaceAll(quote,t('［原文待授权］','[Passage withheld]'));
      const block = part(tag, localized);
      block.translate = false;
      draft.append(block);
      lines.push(localized);
    }
    write('small', author ? '作者沟通草稿' : '采购初评草稿');
    const shortlistOnly = linked && !author && decision === 'unreviewed';
    const decisionLabel = shortlistOnly ? t('入围选段复审','Shortlisted passage review') : t(...decisionLabels[decision]);
    write('h2', invitedForAssessment ? t('《' + title + '》改编试读邀请', 'Adaptation invitation · ' + title)
      : t('《' + title + '》' + decisionLabel, title + ' · ' + decisionLabel));
    write('p', t(recipient + '，您好。', 'Hello ' + recipient + ','));
    if (invitedForAssessment) {
      write('p', t('我们读了您的作品，想邀请您一起讨论能否把「' + c.title + '」试改成一场' + target + '。先从这一场看改编效果，再由您决定是否继续。',
        'We would like to explore adapting “' + c.title + '” as a ' + format + ' pilot. You can decide whether to continue after reviewing the scene.'));
    } else if (pilot) {
      write('p', t('提请贵团队初评一部' + current.genre.label + '题材作品。建议从「' + c.title + '」试做' + target + '，以单场效果决定是否进入整稿评估。',
        'We recommend piloting “' + c.title + '” as a ' + format + ' before taking the full manuscript into evaluation.'));
    }
    if (reply?.decision === 'hold') write('p', t('作者回复 · 暂不推进本次选段。', 'Author response · Hold work on this passage.'));
    if (reply?.decision === 'revise') write('p', t('作者回复 · 本次选段需要调整。', 'Author response · Revise the proposed treatment.'));
    const spec = context.spec;
    if (spec?.medium === target && Number.isFinite(spec.minutes) && spec.minutes > 0 && Number.isInteger(spec.episodes) && spec.episodes > 0) {
      write('p', t('规划规格 · ' + spec.minutes + ' 分钟/集 × ' + spec.episodes + ' 集',
        'Planned format · ' + spec.minutes + ' min per episode × ' + spec.episodes + ' episodes'));
    }
    write('h3', t('选段与依据', 'Passage and editorial evidence'));
    write('p', t('当前选章 · ', 'Selected chapter · ') + c.title, false);
    if (supportingChapter) write('p', t('全稿初评支撑章 · ', 'Supporting chapter · ') + supportingChapter.title, false);
    if (linked && !author) {
      write('p', t('批次取舍 · ','Selection rationale · ') + selection.fit, false);
      write('p', t('制作需求 · ','Production brief · ') + selection.brief, false);
      const labels = {cast:t('演员','Cast'),locations:t('场地','Locations'),cost:t('预算（元）','Budget (CNY)')};
      for (const {key,estimate,cap} of resourceChecks(selection,selection)) {
        if (estimate === '' && cap === '') continue;
        write('p',labels[key] + ' · ' + t('估算 ','Estimate ') + (estimate === '' ? t('待估','pending') : estimate)
          + t(' / 上限 ',' / Cap ') + (cap === '' ? t('未设','unset') : cap),false);
      }
      if (selection.estimateSource) write('p',t('估算依据 · ','Estimate basis · ') + selection.estimateSource,false);
      write('p',t('原文位置 · ','Source range · ') + c.title + ' [' + range.start + ', ' + range.end + ')',false);
    }
    if (ballot && !author) write('p',t('双人选场 · 已采纳编辑 ','Independent review · Adopted editor ') + ballot.slot
      + ' · ' + c.title + ' [' + ballot.start + ', ' + ballot.end + ')',false);
    if (author || rights) write('blockquote', linked || ballot ? quote : excerpt(quote), false);
    if (assessment?.decision && supportingChapter && assessment.reason?.trim()) {
      write('p', t('编辑结论 · ', 'Editorial decision · ') + t(...decisionLabels[assessment.decision]), false);
    }
    if (assessment?.reason) write('p', t('全稿初评依据 · ', 'Editorial rationale · ') + assessment.reason, false);
    if (assessment?.uncertainty) write('p', t('仍需验证 · ', 'Open question · ') + assessment.uncertainty, false);
    if (value('editor')) write('p', t('选段理由 · ', 'Passage rationale · ') + value('editor'), false);
    if (note?.text) write('p', t('编辑批注 · ', 'Editor notes · ') + note.text);
    if (!author) {
      write('p', value('audience') ? t('受众假设 · ', 'Audience hypothesis · ') + value('audience') : t('受众待验证 · ' + (prompts[current.genre.label] || '让试读者复述主角目标、阻力和这一场的变化。'), 'Audience test: ask what the character wanted, what stood in the way, and what changed.'));
      write('p', t('结构规则初筛为 ' + current.score + '/100。成本待按演员、场景、镜头返工和授权范围询价。', 'Rule-based structure score: ' + current.score + '/100. Estimate cast, locations, retakes and rights separately.'));
    }
    if (pilot) write('h3', author ? '第一轮会交付什么' : '试做与验收');
    if (invitedForAssessment) write('p', t('我们可提供单场试改剧本、真人与 AIGC 的试做条件，并请您核对最希望保留的情节。您确认可分享的范围后，我们再商议是否向制作方或播出平台推荐。',
      'We can draft the scene and define a live-action and AI pilot. Please tell us what the adaptation should preserve. After you confirm sharing permission, we can discuss a producer or platform pitch.'));
    if (pilot) write('p', t(plans[target], englishPlans[target]));
    if (!author && rights && reply) {
      write('p', t('已同意的试改范围 · ', 'Agreed pilot scope · ') + reply.scope, false);
      if (reply.preserve) write('p', t('作者希望保留 · ', 'Preserve at the author’s request · ') + reply.preserve, false);
    }
    const candidate = sceneDrafts.get(c.id);
    const scene = candidate?.source.start === range?.start && candidate?.source.end === range?.end ? candidate?.draft : null;
    const plan = target === '真人竖屏短剧' ? scene?.live : target === 'AIGC 竖屏短剧' ? scene?.aigc : null;
    if (!author && scene && pilot) {
      write('p', t('本章已附试改计划 · 待编辑复核。', 'Pilot plan attached for editorial review.'));
      if (plan) write('p', rights ? t('看片问题 · ', 'Screening question · ') + excerpt(plan.test, 160) : t('可在确认材料分享范围后附上试改验收问题。', 'Confirm sharing permission to include the screening question.'));
    }
    if (direction) write('p', t('已选艺术方向 · ', 'Art direction · ') + direction.label + '。' + direction.tradeoff);
    const delivery = deliveries.get(quote);
    if (delivery && pilot) {
      write('p', t('已整理试做提示词 · ', 'Pilot prompt · ') + delivery.modeLabel + ' · ' + (author || rights ? excerpt(delivery.prompt, 200) : t('可在确认材料分享范围后提供。', 'Available once sharing permission is confirmed.')));
    }
    write('h3', '下一步沟通');
    write('p', invitedForAssessment ? t('如您愿意试读，请告诉我们最希望保留的情节、希望参与的环节，以及可以向谁展示试做材料。我们据此约一次选段讨论。', 'Please tell us which story elements you want to preserve, how you would like to participate, and who may see the pilot materials.')
      : shortlistOnly ? t('请结合本次制作需求，指出试做前要补的证据，或记录是否同意试做这一场。','Review the production brief and record what evidence is missing or whether this scene can proceed to a trial.') : t(...nextSteps[decision]));
    const stage = value('stage');
    write('p', t('当前进展 · ' + stage + '。选段对外展示 · ' + (rights ? '编辑已确认本次接收范围' : '待权利方确认') + '。',
      'Status: ' + (interfaceCopy[stage] || stage) + '. Sharing: ' + (rights ? 'cleared for this recipient.' : 'awaiting rights clearance.')));
    write('footer', value('team') || t('项目开发组', 'Development team'), false);
  }
  function clear() {
    selection = null;
    adoptedBallot = null;
    $('ballot-source').textContent = '';
    $('ballot-source').hidden = true;
    overseas.clear();
    $('form').reset();
    opened = false;
    $('empty').hidden = false;
    $('content').hidden = true;
    $('letter').replaceChildren();
    $('note').textContent = '';
    $('quote').replaceChildren();
    $('chapter').replaceChildren();
    dirty = false;
    current = documentText = undefined;
    deliveries.clear();
    exportedBriefs.clear();
    sceneDrafts.clear();
    replies.clear();
    $('reply').open = false;
    $('rights').disabled = false;
    editOnMobile(false);
    choices = []; lines = [];
    memos.clear();
  }
  function sync() {
    const {report, text} = getContext();
    if (!report?.chapters?.length) { if (current) clear(); return; }
    if (documentText !== text) clear();
    if (current !== report) {
      const previousId = chapter()?.id;
      const previousQuote = choices[Number(value('quote'))];
      current = report;
      documentText = text;
      $('chapter').replaceChildren(...report.chapters.map((c,i) => new Option(c.title, i)));
      const index = report.chapters.findIndex(c => c.id === previousId);
      $('chapter').selectedIndex = Math.max(0, index);
      prepareChoices();
      if (index >= 0 && inChapter(previousQuote,chapter())) chooseRange(previousQuote,t('已选选段','Selected passage'));
      else $('rights').value = 'pending';
      displayReply();
    }
    render();
  }
  function showDraft() {
    opened = true;
    $('empty').hidden = true;
    $('content').hidden = false;
  }
  async function snapshot() {
    const {report, text} = getContext();
    if (!report?.chapters?.length) return null;
    if (current !== report || documentText !== text) sync();
    const passage = choices[Number(value('quote'))];
    const content = structuredClone({
      version: 1, material, chapterId: chapter()?.id, selection, ballot:adoptedBallot,
      overseas: overseas.snapshot(),
      passage: passage ? {start: passage.start, end: passage.end} : null,
      format: value('format'),
      fields: Object.fromEntries(savedFieldIds.map(id => [id, value(id)])),
      memos: Array.from(memos), replies: Array.from(replies),
      sceneDrafts: Array.from(sceneDrafts), deliveries: Array.from(deliveries),
    });
    return {...content, manuscript: await hashManuscript(text)};
  }
  function validPayload(data, chapters, text) {
    const byId = new Map(chapters.map(entry => [entry.id, entry]));
    const stage = Array.from($('stage').options, option => option.value);
    const dataFields = data.fields;
    const s = data.selection;
    if (data.ballot != null) {
      const {projectId,...vote} = data.ballot;
      try {
        if (!projectId || typeof projectId !== 'string' || readBallot(vote,{fingerprint:data.manuscript,text,chapters}).start === null) return false;
      } catch { return false; }
    }
    if (s != null && (s.fingerprint !== data.manuscript || !inChapter(s,byId.get(s.chapterId)) ||
      !['batchId','projectId','batchName','fit','brief','estimateSource'].every(key => typeof s[key] === 'string') ||
      !['practice','live'].includes(s.kind) || !['unknown','internal','restricted'].includes(s.rights) ||
      !['cast','maxCast','locations','maxLocations','cost','maxCost'].every(key => ['string','number'].includes(typeof s[key])))) return false;
    if (!dataFields || !overseas.validSnapshot(data.overseas, chapters) || !['buyer','author'].includes(data.material) || !Object.hasOwn(plans, data.format)
      || !byId.has(data.chapterId) || (data.passage !== null && !inChapter(data.passage, byId.get(data.chapterId)))
      || !stage.includes(dataFields.stage) || !textWithin(dataFields.author, 80)
      || !textWithin(dataFields.buyer, 100) || !textWithin(dataFields.team, 80)) return false;
    function entries(items, valid) {
      return Array.isArray(items) && items.every(item => Array.isArray(item) && item.length === 2 && valid(...item))
        && new Set(items.map(([key]) => key)).size === items.length;
    }
    return entries(data.memos, (key, item) => byId.has(key) && textWithin(item?.editor, 600) && textWithin(item?.audience, 400))
      && entries(data.replies, (key, item) => {
        if (!item || typeof key !== 'string' || !['','pilot','revise','hold'].includes(item.decision)
          || !textWithin(item.preserve, 280) || !textWithin(item.scope, 280)
          || !textWithin(item.recipient, 100) || !textWithin(item.reference, 180)) return false;
        try {
          const [id, start, end, kind, author] = JSON.parse(key);
          return key === JSON.stringify([id, start, end, kind, author])
            && inChapter({start,end}, byId.get(id)) && Object.hasOwn(plans, kind) && textWithin(author, 80);
        } catch { return false; }
      })
      && entries(data.sceneDrafts, (key, item) => inChapter(item?.source, byId.get(key))
        && item.source.manuscriptSha256 === data.manuscript
        && ['live','aigc'].every(kind => textWithin(item.draft?.[kind]?.test, 650)))
      && entries(data.deliveries, (key, item) => textWithin(key, 3000) && key && text.includes(key)
        && key === item?.source && textWithin(item.prompt, 10_000) && textWithin(item.modeLabel, 100));
  }
  async function restore(data) {
    const {report, text} = getContext();
    if (!report?.chapters?.length) return false;
    if (data !== null) {
      if (data?.version !== 1 || data.manuscript !== await hashManuscript(text)
        || getContext().report !== report || getContext().text !== text
        || !validPayload(data, report.chapters, text)) return false;
    }
    clear();
    sync();
    showDraft();
    if (data === null) {
      setMaterial('buyer');
      onEdit();
      return true;
    }
    for (const id of savedFieldIds) $(id).value = data.fields[id];
    for (const [key,item] of data.memos) memos.set(key, item);
    for (const [key,item] of data.replies) replies.set(key, item);
    for (const [key,item] of data.sceneDrafts) sceneDrafts.set(key, item);
    for (const [key,item] of data.deliveries) deliveries.set(key, item);
    $('chapter').selectedIndex = report.chapters.findIndex(entry => entry.id === data.chapterId);
    $('format').value = data.format;
    selection = data.selection || null;
    adoptedBallot = data.ballot?.projectId === getProjectId?.() ? data.ballot || null : null;
    prepareChoices();
    if (data.passage) chooseRange(data.passage,t('已保存选段','Saved passage'));
    $('rights').value = 'pending';
    displayReply();
    overseas.restore(data.overseas);
    setMaterial(data.material);
    onEdit();
    return true;
  }
  $('form').addEventListener('submit', e => e.preventDefault());
  $('form').addEventListener('input', e => {
    dirty = true;
    onEdit();
    if ([$('chapter'), $('quote'), $('buyer'), $('format'), $('author')].includes(e.target) || e.target.closest('#coop-reply')) $('rights').value = 'pending';
    if (e.target === $('chapter')) prepareChoices();
    else if (e.target === $('editor') || e.target === $('audience')) {
      memos.set(memoKey(), {editor: value('editor'), audience: value('audience')});
    }
    if ([$('chapter'),$('quote'),$('format'),$('author')].includes(e.target)) displayReply();
    else if (e.target.closest('#coop-reply')) recordReply();
    render();
  });
  const materialButtons = document.querySelectorAll('[data-material]');
  function setMaterial(type) {
    material = type;
    for (const button of materialButtons) button.setAttribute('aria-pressed', String(button.dataset.material === type));
    render();
  }
  for (const button of materialButtons) button.onclick = () => setMaterial(button.dataset.material);
  function openChapter(index, type, format) {
    sync();
    if (!current?.chapters[index]) return;
    if ($('chapter').selectedIndex !== index) {
      $('chapter').selectedIndex = index;
      $('rights').value = 'pending';
      prepareChoices();
      displayReply();
    }
    if (Object.hasOwn(plans, format) && value('format') !== format) {
      $('format').value = format;
      $('rights').value = 'pending';
      displayReply();
      dirty = true;
      onEdit();
    }
    showDraft();
    setMaterial(type);
    editOnMobile(false);
    location.hash = 'cooperation';
  }
  function openSelection(index, handoff) {
    sync();
    const c = current?.chapters[index];
    if (handoff.chapterId !== c?.id || !inChapter(handoff,c)) return false;
    selection = structuredClone(handoff);
    $('chapter').selectedIndex = index;
    prepareChoices();
    $('quote').selectedIndex = choices.findIndex(q => q.start === selection.start && q.end === selection.end);
    $('rights').value = 'pending';
    displayReply();
    openChapter(index,'buyer');
    dirty = true;
    onEdit();
    return true;
  }
  function openBallot(index, handoff) {
    sync();
    const entry = current?.chapters[index];
    if (!entry || handoff.projectId !== getProjectId?.() || handoff.chapterId !== entry.id || !inChapter(handoff,entry)) return false;
    if (selection && (selection.chapterId !== entry.id || selection.start !== handoff.start || selection.end !== handoff.end)) selection = null;
    adoptedBallot = structuredClone(handoff);
    $('chapter').selectedIndex = index;
    prepareChoices();
    chooseRange(handoff,t('双人选场采纳段','Adopted passage'));
    $('rights').value = 'pending';
    displayReply();
    openChapter(index,'buyer');
    changed();
    return true;
  }
  function proposalCopy() {
    return {locale:t('zh-CN','en'),includesPassage:value('rights') === 'approved',text:lines.join('\n\n')};
  }
  function currentBrief(documentKind,copy) {
    const c = chapter(), range = choices[Number(value('quote'))];
    if (!opened || !range || material !== 'buyer' || !value('buyer')) return null;
    if (selection && (selection.chapterId !== c.id || selection.start !== range.start || selection.end !== range.end)) return null;
    if (!copy?.text.trim()) return null;
    return {projectId:getProjectId?.() || null,chapterId:c.id,chapterTitle:c.title,start:range.start,end:range.end,
      medium:value('format'),recipient:value('buyer'),documentKind,...copy,ballot:matchingBallot(range),
      selection:selection ? {batchId:selection.batchId,projectId:selection.projectId,
        batchName:selection.batchName,kind:selection.kind,fingerprint:selection.fingerprint} : null};
  }
  function rememberExport(kind,copy) {
    const brief = currentBrief(kind,copy);
    if (!brief) return;
    exportedBriefs.set(kind,structuredClone(brief));
    document.dispatchEvent(new CustomEvent('development:exported',{detail:kind}));
  }
  function submissionBrief(kind = 'proposal') {
    const saved = exportedBriefs.get(kind);
    if (!saved || getContext().text !== documentText) return null;
    sync();
    const copy = kind === 'international' ? overseas.recipientCopy() : proposalCopy();
    return JSON.stringify(currentBrief(kind,copy)) === JSON.stringify(saved) ? saved : null;
  }
  function prepareBuyerBrief(index,input,range) {
    const {report,text} = getContext();
    const entry = Number.isSafeInteger(index) && report?.chapters?.[index];
    const brief = proposalRequirements(input);
    if (!brief || !inChapter(range,entry) || !text.slice(range.start,range.end).trim()) return false;
    sync();
    selection = null;
    $('chapter').selectedIndex = index;
    prepareChoices();
    chooseRange(range,t('采购初筛选段','Screening selection'));
    $('format').value = brief.format;
    $('buyer').value = brief.buyer;
    $('rights').value = 'pending';
    displayReply();
    overseas.bindRequest({chapter:entry,range,format:brief.format,buyer:brief.buyer},brief);
    showDraft();
    setMaterial('buyer');
    editOnMobile(false);
    location.hash = 'cooperation';
    changed();
    return true;
  }
  $('export').onclick = () => {
    if (!chapter()) return;
    const copy = proposalCopy();
    const objectURL = URL.createObjectURL(new Blob(['\uFEFF' + copy.text], {type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = objectURL;
    const label = material === 'author' ? t('作者沟通稿', 'Author letter') : t('采购初评', 'Acquisition review');
    const name = [getContext().title || '稿件', chapter().title, label];
    link.download = name.map(s => s.replace(/[\\/:*?"<>|]/gu, '_').slice(0,65)).join('-') + '.txt';
    link.click();
    rememberExport('proposal',copy);
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
    $('note').textContent = t('已导出', 'Exported · ') + label;
  };
  $('print').onclick = () => window.print();
  $('prompt').onclick = () => {
    const text = selected();
    if (!text) return;
    document.dispatchEvent(new CustomEvent('prompt-studio:load-excerpt', {detail:{text, label: chapter().title}}));
  };
  document.addEventListener('prompt-studio:handoff', e => {
    const data = e.detail;
    if (!current || !data?.source || !documentText.includes(data.source)) return;
    deliveries.set(data.source, data);
    dirty = true;
    onEdit();
    render();
  });
  document.addEventListener('scene:attach', event => {
    const {report, index, text} = event.detail;
    const context = getContext();
    const chapter = context.report?.chapters[index];
    if (!chapter || text !== context.text || report.source.start < chapter.start || report.source.end > chapter.end) return;
    sync();
    const oldRange = Number(value('chapter')) === index ? choices[Number(value('quote'))] : null;
    sceneDrafts.set(chapter.id, {source:report.source, draft:report.draft});
    if (oldRange?.start !== report.source.start || oldRange?.end !== report.source.end) $('rights').value = 'pending';
    $('chapter').selectedIndex = index;
    prepareChoices();
    $('quote').selectedIndex = choices.findIndex(q => q.start === report.source.start && q.end === report.source.end);
    displayReply();
    dirty = true;
    onEdit();
    openChapter(index, 'buyer');
  });
  document.addEventListener('desk:view', e => { if (e.detail === 'cooperation') sync(); });
  document.addEventListener('desk:language', () => { if (current) render(); });
  return {sync, clear, snapshot, restore, openSelection, openBallot, prepareBuyerBrief, submissionBrief, hasSelection:() => Boolean(selection), recommendChapter: (index, format) => openChapter(index, 'buyer', format),
    inviteAuthor: index => openChapter(index, 'author'), isDirty: () => dirty,
    markSaved() { dirty = false; onEdit(); }};
}
