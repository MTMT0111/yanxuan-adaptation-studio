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
const prompts = {
  '悬疑': '试读者能否说清人物刚刚发现了什么，并区分线索与已确定的事实？',
  '逆袭': '观众能否指出主角第一次改变局面的动作，以及为此付出的代价？',
  '甜宠': '观众能否仅凭两人的举动，说出关系在这场戏前后有什么变化？',
  '现实': '观众是否理解角色当下能做的选择，并相信这个选择在现实中成立？',
};

export function createCooperation(getContext, onEdit) {
  let current;
  let documentText;
  let material = 'buyer';
  let lines = [];
  let choices = [];
  const deliveries = new Map();
  const sceneDrafts = new Map();
  const memos = new Map();
  let dirty = false;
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
  function selected() { return choices[Number(value('quote'))]?.text || ''; }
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
    if (scene && !choices.some(q => q.start === scene.start && q.end === scene.end)) {
      choices.push({label:'试改剧本选段', start:scene.start, end:scene.end, text:text.slice(scene.start,scene.end)});
    }
    $('quote').replaceChildren(...choices.map((c, i) => new Option(c.label + ' · ' + excerpt(c.text, 24), i)));
    displayMemo();
  }
  function render() {
    const c = chapter();
    if (!c) return;
    const context = getContext();
    const title = context.title || '未命名稿件';
    const quote = selected();
    const rights = value('rights') === 'approved';
    const author = material === 'author';
    $('content').dataset.materialView = material;
    $('recipient').textContent = '致 ' + (author ? value('author') || '作者老师' : value('buyer') || '内容采购团队');
    $('scope').textContent = author ? '附试读选段' : rights ? '已确认可附选段' : '仅附编辑意见';
    $('note').textContent = '';
    const note = context.notes.get(c.id);
    const assessment = context.notes.get(null)?.assessment;
    const invitedForAssessment = author && assessment?.decision === 'pilot' && assessment.chapterId === c.id && assessment.reason.trim();
    const direction = note?.direction || context.notes.get(null)?.direction;
    const target = value('format');
    const draft = $('letter');
    draft.replaceChildren();
    lines = [];
    function write(tag, text) {
      draft.append(part(tag, text));
      lines.push(text);
    }
    write('small', author ? '作者沟通草稿' : '采购初评草稿');
    write('h2', author ? '《' + title + '》改编试读邀请' : '《' + title + '》改编项目推荐');
    write('p', (author ? value('author') || '作者老师' : value('buyer') || '内容采购团队') + '，您好。');
    if (author) {
      write('p', '我们读了您的作品，想邀请您一起讨论能否把「' + c.title + '」试改成一场' + target + '。先从这一场看改编效果，再由您决定是否继续。');
    } else {
      write('p', '提请贵团队初评一部' + current.genre.label + '题材作品。建议从「' + c.title + '」试做' + target + '，以单场效果决定是否进入整稿评估。');
    }
    write('h3', author ? '我们想和您一起打磨的场面' : '选片依据与待验卖点');
    if (author || rights) write('blockquote', excerpt(quote));
    write('p', value('editor') || (invitedForAssessment ? '全稿初评依据 · ' + assessment.reason
      : '结构初筛提示 · ' + (c.recommendations?.[0]?.detail || '先从一个能看见结果的动作开始试读。')));
    if (note?.text) write('p', '编辑批注 · ' + note.text);
    if (!author) {
      write('p', (value('audience') ? '受众假设 · ' + value('audience') : '受众待验证 · ' + (prompts[current.genre.label] || '让试读者复述主角目标、阻力和这一场的变化。')));
      write('p', '结构规则初筛为 ' + current.score + '/100。成本待按演员、场景、镜头返工和授权范围询价。');
    }
    write('h3', author ? '第一轮会交付什么' : '试做与验收');
    if (invitedForAssessment) write('p', '我们可提供单场试改剧本、真人与 AIGC 的试做条件，并请您核对最希望保留的情节。您确认可分享的范围后，我们再商议是否向制作方或播出平台推荐。');
    write('p', plans[target]);
    const candidate = sceneDrafts.get(c.id);
    const selectedRange = choices[Number(value('quote'))];
    const scene = candidate?.source.start === selectedRange?.start && candidate?.source.end === selectedRange?.end ? candidate?.draft : null;
    const plan = target === '真人竖屏短剧' ? scene?.live : target === 'AIGC 竖屏短剧' ? scene?.aigc : null;
    if (!author && scene) {
      write('p', '本章已附试改计划 · 待编辑复核。');
      if (plan) write('p', rights ? '看片问题 · ' + excerpt(plan.test, 160) : '可在确认材料分享范围后附上试改验收问题。');
    }
    if (direction) write('p', '已选艺术方向 · ' + direction.label + '。' + direction.tradeoff);
    const delivery = deliveries.get(quote);
    if (delivery) {
      write('p', '已整理试做提示词 · ' + delivery.modeLabel + '。' + (author || rights ? excerpt(delivery.prompt, 200) : '可在确认材料分享范围后提供。'));
    }
    write('h3', '下一步沟通');
    write('p', author ? '如您愿意试读，请告诉我们最希望保留的情节、希望参与的环节，以及可以向谁展示试做材料。我们据此约一次选段讨论。'
      : '建议安排一次选片会，先核对故事受众、试做预算和可评审的时间，再决定是否联系权利方推进授权。');
    write('p', '当前进展 · ' + value('stage') + '。选段对外展示 · ' + (rights ? '编辑已确认本次接收范围' : '待权利方确认') + '。');
    write('footer', value('team') || '项目开发组');
  }
  function clear() {
    $('form').reset();
    $('empty').hidden = false;
    $('content').hidden = true;
    $('letter').replaceChildren();
    $('note').textContent = '';
    $('quote').replaceChildren();
    $('chapter').replaceChildren();
    dirty = false;
    current = documentText = undefined;
    deliveries.clear();
    sceneDrafts.clear();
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
      const match = index < 0 || !previousQuote ? -1 : choices.findIndex(q => q.start === previousQuote.start && q.end === previousQuote.end);
      if (match >= 0) $('quote').selectedIndex = match;
      else $('rights').value = 'pending';
    }
    $('empty').hidden = true;
    $('content').hidden = false;
    render();
  }
  $('form').addEventListener('submit', e => e.preventDefault());
  $('form').addEventListener('input', e => {
    dirty = true;
    onEdit();
    if ([$('chapter'), $('quote'), $('buyer')].includes(e.target)) $('rights').value = 'pending';
    if (e.target === $('chapter')) prepareChoices();
    else if (e.target === $('editor') || e.target === $('audience')) {
      memos.set(memoKey(), {editor: value('editor'), audience: value('audience')});
    }
    render();
  });
  const materialButtons = document.querySelectorAll('[data-material]');
  function setMaterial(type) {
    material = type;
    for (const button of materialButtons) button.setAttribute('aria-pressed', String(button.dataset.material === type));
    render();
  }
  for (const button of materialButtons) button.onclick = () => setMaterial(button.dataset.material);
  function openChapter(index, type) {
    sync();
    if (!current?.chapters[index]) return;
    if ($('chapter').selectedIndex !== index) {
      $('chapter').selectedIndex = index;
      $('rights').value = 'pending';
      prepareChoices();
    }
    setMaterial(type);
    editOnMobile(false);
    location.hash = 'cooperation';
  }
  $('export').onclick = () => {
    if (!chapter()) return;
    const objectURL = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n\n')], {type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = objectURL;
    const name = [getContext().title || '稿件', chapter().title, material === 'author' ? '邀请函' : '采购推荐稿'];
    link.download = name.map(s => s.replace(/[\\/:*?"<>|]/gu, '_').slice(0,65)).join('-') + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
    $('note').textContent = '已导出' + (material === 'author' ? '作者邀请函' : '采购推荐稿');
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
    dirty = true;
    onEdit();
    recommendChapter(index);
  });
  document.addEventListener('desk:view', e => { if (e.detail === 'cooperation') sync(); });
  return {sync, clear, recommendChapter: index => openChapter(index, 'buyer'),
    inviteAuthor: index => openChapter(index, 'author'), isDirty: () => dirty};
}
