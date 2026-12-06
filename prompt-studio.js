import { arkBody, chapterPassages, example, inspectPrompt, modes, revisePrompt } from './prompt-revision.mjs';
import { registerCopy, t } from './language.js';
import { siteFetch } from './site-runtime.js';
import { mountPromptTrial } from './prompt-trial.js';
import { launchContext, shotTrialGoal } from './platform-playbook.mjs';

registerCopy({
  '提示词修订台': 'Prompt studio',
  '原创演示选段': 'Original demo excerpt',
  '试做选段': 'Test excerpt',
  '选择本章自然段': 'Select a paragraph from this chapter',
  '带入原文选区': 'Use manuscript selection',
  '选取本次想拍的一段': 'Select the passage to stage',
  '试做形式': 'Test format',
  '镜头目的': 'Shot objective',
  '希望观众在这一镜明白什么？': 'What should the viewer learn in this shot?',
  '提示词初稿': 'Prompt draft',
  '填写已有提示词，保留人物、台词及制作要求': 'Enter an existing prompt, preserving characters, dialogue, and requirements',
  '修订这一镜': 'Revise shot prompt',
  '修订稿': 'Revision',
  '修订后可继续修改': 'You can edit the revision',
  '复制定稿': 'Copy final prompt',
  '导出 TXT': 'Export TXT',
  '用作下一稿': 'Use as next draft',
  '本地规则复核与修订记录': 'Local rule checks and revision history',
  '模型复核': 'Model review',
  '复核服务': 'Review provider',
  '发送选段': 'Send excerpt',
  '正在读取服务端配置。': 'Checking server configuration.',
  '模型建议稿': 'Suggested revision',
  '采用建议稿': 'Apply suggestion',
  '前往即梦试做 ↗': 'Test with Jimeng ↗',
  '红果播出案例 ↗': 'Hongguo examples ↗',
  '方舟视频 API 请求体': 'Ark video API request body',
  '已开通的模型或接入点 ID': 'Enabled model or endpoint ID',
  '模型 ID 或 ep-…': 'Model ID or ep-…',
  '导出 JSON': 'Export JSON',
  '官方接口文档 ↗': 'Official API documentation ↗',
  '文件包含当前定稿和模型 ID。账户鉴权、费用与实际生成在方舟端处理。': 'The file includes the final prompt and model ID. Ark handles authorization, billing, and generation.',
  '待重新修订': 'Revision needed',
  '等待回复…': 'Awaiting response…',
  '原文锚点': 'Source anchor',
  '可见动作': 'Visible action',
  '景别机位': 'Framing and camera position',
  '收束点': 'End of shot',
  '连续性': 'Continuity',
  '制作形式': 'Production format',
  '补入可回查的选段原句。': 'Add a verbatim anchor from the excerpt.',
  '写出镜头能直接捕捉的动作。': 'Describe an action the camera can capture.',
  '指定景别、机位或视角。': 'Specify framing, camera position, or viewpoint.',
  '确定本镜在哪个反应或动作处切断。': 'Identify the reaction or action that ends the shot.',
  '写明同一人物或道具跨镜需要保持的细节。': 'Identify character or prop details to keep consistent across shots.',
  '交代本次试做的媒介或交付形式。': 'Specify the medium or test deliverable.',
  'AIGC 竖屏': 'AI vertical video',
  '二维动画': '2D animation',
  '真人短剧': 'Live action',
  '已修订，可继续调整定稿。': 'Revised. You can continue editing the final prompt.',
  '当前规则未发现需要补写的项目。': 'The current rules found no missing items.',
  '请在稿件中选中一段原文。': 'Select a passage in the manuscript.',
  '这个选区超过 3,000 字符。请缩小选区，或从「本章试做」选择自然段。': 'The selection exceeds 3,000 characters. Select a shorter passage or choose a chapter paragraph.',
  '已带入选段，左侧初稿可编辑。': 'Excerpt loaded. You can edit the draft on the left.',
  '选段修订提示词': 'Revise prompt for selection',
  '本章试做': 'Test this chapter',
  '制作形式已更改，修订后可导出。': 'Format changed. Revise the prompt to export.',
  '手动编辑选段': 'Manually edited excerpt',
  '输入已修改，修订后可导出。': 'Input updated. Revise the prompt to export.',
  '定稿已手动编辑。': 'Final prompt edited manually.',
  '无法读取复核服务状态。': 'Unable to read provider status.',
  '已配置。发送内容为当前选段、镜头目的、制作形式和提示词。': 'Configured. The provider receives the excerpt, shot objective, format, and prompt.',
  '模型复核暂未返回可用建议。': 'The model did not return a usable suggestion.',
  '稿件已更改，旧版模型结果已忽略。': 'The manuscript changed, so the older model result was discarded.',
  '上一版定稿已成为新一轮初稿。': 'The previous version is now the next draft.',
  '已复制当前定稿。': 'Final prompt copied.',
  '浏览器未开放剪贴板写入。已选中定稿，可以手动复制。': 'Clipboard access is unavailable. The final prompt is selected for manual copying.',
  '已导出当前定稿。': 'Final prompt exported.',
  '已导出请求体，尚未提交生成任务。': 'Request body exported. No generation job was submitted.',
});

const studio = document.querySelector('#prompt-studio');
const story = document.querySelector('#story');
const icon = name => '<svg class="tool-icon" aria-hidden="true"><use href="/vendor/review-tools.svg#' + name + '"></use></svg>';

function mount() {
  studio.innerHTML = `
    <header class="prompt-top"><h2 tabindex="-1">提示词修订台</h2><span id="prompt-origin">原创演示选段</span></header>
    <section id="prompt-global-goal" class="prompt-global-goal" aria-labelledby="prompt-global-heading" hidden>
      <h3 id="prompt-global-heading"></h3><p id="prompt-global-copy"></p>
      <button type="button" id="prompt-global-apply"></button><p id="prompt-global-status" role="status"></p>
    </section>
    <div class="prompt-brief">
      <div class="prompt-source-head"><label for="prompt-source">试做选段</label>
        <select id="prompt-paragraphs" aria-label="选择本章自然段" hidden></select>
        <button type="button" id="prompt-pull">带入原文选区</button></div>
      <textarea id="prompt-source" rows="2" maxlength="3000" placeholder="选取本次想拍的一段"></textarea>
      <div class="prompt-options"><fieldset><legend>试做形式</legend><div class="prompt-modes"></div></fieldset>
        <label for="prompt-goal">镜头目的<input id="prompt-goal" maxlength="250" placeholder="希望观众在这一镜明白什么？"></label></div>
    </div>
    <div class="prompt-editors">
      <section><header><label for="prompt-before">提示词初稿</label><span id="prompt-before-count"></span></header>
        <textarea id="prompt-before" rows="7" placeholder="填写已有提示词，保留人物、台词及制作要求"></textarea>
        <div class="prompt-actions"><button type="button" class="primary" id="prompt-revise">修订这一镜 ${icon('ArrowRight')}</button></div></section>
      <section><header><label for="prompt-after">修订稿</label><span id="prompt-after-count"></span></header>
        <textarea id="prompt-after" rows="7" placeholder="修订后可继续修改"></textarea>
        <div class="prompt-actions"><button type="button" id="prompt-copy">复制定稿</button>
          <button type="button" id="prompt-export">${icon('FileDown')} 导出 TXT</button>
          <button type="button" id="prompt-round">用作下一稿</button></div></section>
    </div>
    <details class="prompt-trial" id="prompt-compare"></details>
    <details class="prompt-checks" open><summary>本地规则复核与修订记录</summary><div id="prompt-check-grid"></div><ul id="prompt-changes"></ul></details>
    <details class="prompt-provider"><summary>模型复核</summary>
      <div><label for="prompt-provider">复核服务</label><select id="prompt-provider" disabled></select>
      <button type="button" id="prompt-provider-run" disabled>发送选段</button></div>
      <p id="prompt-provider-status" role="status">正在读取服务端配置。</p>
      <section id="prompt-proposal" hidden><label for="prompt-proposed" id="prompt-proposal-label">模型建议稿</label>
      <textarea id="prompt-proposed" readonly rows="4"></textarea><ul id="prompt-model-notes"></ul>
      <button id="prompt-adopt-model" type="button">采用建议稿</button></section></details>
    <div class="prompt-handoff"><a href="https://jimeng.jianying.com/ai-tool/home" target="_blank" rel="noopener noreferrer">前往即梦试做 ↗</a>
      <a href="https://hongguoduanju.com/" target="_blank" rel="noopener noreferrer">红果播出案例 ↗</a>
      <details><summary>方舟视频 API 请求体</summary><div><label for="prompt-model">已开通的模型或接入点 ID</label>
        <input id="prompt-model" spellcheck="false" autocomplete="off" placeholder="模型 ID 或 ep-…">
        <button type="button" id="prompt-ark">${icon('FileDown')} 导出 JSON</button>
        <a href="https://docs.volcengine.com/docs/ark/create-video-generation-task-api?lang=zh" target="_blank" rel="noopener noreferrer">官方接口文档 ↗</a></div>
        <p>文件包含当前定稿和模型 ID。账户鉴权、费用与实际生成在方舟端处理。</p></details></div>
    <p id="prompt-message" role="status" aria-live="polite"></p>`;
  const ui = id => studio.querySelector('#prompt-' + id);
  const source = ui('source');
  const before = ui('before');
  const after = ui('after');
  const goal = ui('goal');
  let addedGoal = '';
  function currentLaunchGoal() {
    const hash = window.location.hash;
    return hash.startsWith('#prompt-studio?') ? launchContext(hash) : null;
  }
  function showLaunchGoal() {
    const plan = currentLaunchGoal();
    ui('global-goal').hidden = !plan;
    if (!plan) return;
    ui('global-heading').textContent = t('出海试验的镜头目的', 'Shot goal for the international pilot');
    ui('global-copy').textContent = t(...shotTrialGoal(plan));
    ui('global-apply').textContent = t('带入镜头目的', 'Add to shot goal');
    ui('global-status').textContent = '';
  }
  ui('global-apply').addEventListener('click', () => {
    const plan = currentLaunchGoal();
    if (!plan) return;
    const selectedGoal = t(...shotTrialGoal(plan));
    const current = goal.value.trim();
    const suffix = ' / ' + addedGoal;
    let original = current;
    if (current === addedGoal) original = '';
    else if (addedGoal && current.endsWith(suffix)) original = current.slice(0, -suffix.length);
    const updated = [original, selectedGoal].filter(Boolean).join(' / ');
    if (updated.length > goal.maxLength) {
      ui('global-status').textContent = t('镜头目的空间不足。请先缩短现有文字，再添加出海目标。', 'Shorten the existing shot goal before adding this pilot goal.');
      return;
    }
    goal.value = updated;
    addedGoal = selectedGoal;
    goal.dispatchEvent(new Event('input', { bubbles: true }));
    ui('global-status').textContent = t('镜头目的已更新。原文选段保持原样。', 'Shot goal updated. The selected source passage is unchanged.');
  });
  const paragraphs = ui('paragraphs');
  const status = text => { ui('message').textContent = text; };
  let mode = 'synthetic';
  let label = '原创演示选段';
  let parts = [];
  let activePart = 0;
  let dirty = false;
  let editedOutput = false;
  let snapshot;
  let providers = [];
  const selectedProvider = () => providers.find(item => item.id === ui('provider').value);
  let pendingReview = false;
  let proposal;
  const values = () => ({ draft: before.value, source: source.value, mode, goal: goal.value });
  const current = () => snapshot === JSON.stringify(values());
  const revisionState = () => JSON.stringify([values(), after.value, ui('provider').value]);

  function repaint() {
    const ready = Boolean(after.value.trim()) && current();
    for (const id of ['copy', 'export', 'ark']) ui(id).disabled = !ready;
    ui('round').disabled = !after.value.trim();
    const checks = inspectPrompt(before.value, source.value, mode);
    const evaluated = ready ? inspectPrompt(after.value, source.value, mode) : [];
    function checkCount(rows) {
      const count = rows.filter(c => c.present).length + ' / ' + checks.length;
      return t('已识别 ' + count + ' 项', count + ' checks found');
    }
    ui('before-count').textContent = checkCount(checks);
    ui('after-count').textContent = ready ? checkCount(evaluated) : (after.value ? '待重新修订' : '');
    const grid = ui('check-grid');
    grid.replaceChildren(...checks.map((check, i) => {
      const cell = document.createElement('div');
      const title = document.createElement('strong');
      const state = document.createElement('span');
      title.textContent = check.label;
      const found = present => present ? t('已识别', 'Found') : t('待补', 'Missing');
      state.textContent = found(check.present) + (ready ? ' → ' + found(evaluated[i].present) : '');
      cell.dataset.state = evaluated[i]?.present || (!ready && check.present) ? 'pass' : 'missing';
      cell.title = check.tip;
      cell.append(title, state);
      return cell;
    }));
    ui('revise').disabled = !before.value.trim() || !source.value.trim();
    if (proposal && proposal.state !== revisionState()) {
      proposal = undefined;
      ui('proposal').hidden = true;
      ui('proposed').value = '';
    }
    const outgoing = ready ? after.value : before.value;
    const provider = selectedProvider();
    ui('provider-run').disabled = !provider?.configured || pendingReview || !source.value.trim() || !outgoing.trim() || outgoing.length > 10000;
    ui('provider-run').textContent = pendingReview ? '等待回复…' : provider ? t('发送至' + provider.label, 'Send to ' + provider.label) : '发送选段';
  }
  function setHistory(changes) {
    ui('changes').replaceChildren(...changes.map(change => {
      const item = document.createElement('li');
      const heading = document.createElement('strong');
      heading.textContent = change.label;
      item.append(heading, document.createTextNode(change.text));
      return item;
    }));
  }
  function revise(userInitiated) {
    if (editedOutput && !window.confirm(t('重新修订将替换右侧的手动修改。保留这些修改可选择「用作下一稿」。继续替换？',
      'Revising replaces manual edits on the right. To keep them, choose “Use as next draft.” Replace these edits?'))) return;
    const result = revisePrompt(values());
    after.value = result.text;
    snapshot = JSON.stringify(values());
    setHistory(result.changes);
    editedOutput = false;
    if (userInitiated) dirty = true;
    repaint();
    if (userInitiated) status(result.changes.length ? '已修订，可继续调整定稿。' : '当前规则未发现需要补写的项目。');
  }
  function replaceSource(text, name, chapterParts = [], index = 0) {
    if (!text?.trim()) { status('请在稿件中选中一段原文。'); return false; }
    if (text.length > 3000) { status('这个选区超过 3,000 字符。请缩小选区，或从「本章试做」选择自然段。'); return false; }
    if (dirty && !window.confirm(t('替换选段将清空本次未导出的修订。继续？', 'Replacing this excerpt clears the unexported revision. Continue?'))) return false;
    source.value = text;
    label = name || '原文选段';
    ui('origin').textContent = label;
    goal.value = '';
    before.value = '';
    after.value = '';
    editedOutput = false;
    snapshot = undefined;
    dirty = false;
    parts = chapterParts;
    activePart = index;
    paragraphs.hidden = parts.length < 2;
    showParagraphs();
    setHistory([]);
    status('已带入选段，左侧初稿可编辑。');
    before.value = text;
    repaint();
    return true;
  }
  function openSource(text, name, byChapter = false) {
    const chapter = byChapter ? chapterPassages(text) : [];
    const accepted = replaceSource(byChapter ? chapter[0] : text, name, chapter);
    if (!accepted && text?.trim() && text.length <= 3000) return;
    location.hash = 'prompt-studio';
    requestAnimationFrame(() => {
      studio.scrollIntoView({ block: 'start' });
      studio.querySelector('h2').focus({ preventScroll: true });
    });
  }
  const sourceShortcut = document.createElement('button');
  sourceShortcut.className = 'review-export';
  sourceShortcut.type = 'button';
  sourceShortcut.textContent = '选段修订提示词';
  document.querySelector('#direction-selection')?.after(sourceShortcut);
  function selectFromStory() {
    openSource(story?.value.slice(story.selectionStart, story.selectionEnd), document.querySelector('#manuscript-title')?.value.trim() || '原文选段');
  }
  sourceShortcut.addEventListener('click', selectFromStory);
  ui('pull').addEventListener('click', selectFromStory);
  function selectionState() {
    sourceShortcut.disabled = ui('pull').disabled = !story || story.selectionEnd <= story.selectionStart;
  }
  for (const type of ['select', 'input', 'selectionchange', 'keyup', 'pointerup']) story?.addEventListener(type, selectionState);
  document.addEventListener('selectionchange', selectionState);
  selectionState();
  const chapterShortcut = document.createElement('button');
  chapterShortcut.className = 'direction-trigger';
  chapterShortcut.type = 'button';
  chapterShortcut.textContent = '本章试做';
  document.querySelector('#direction-chapter')?.after(chapterShortcut);
  chapterShortcut.addEventListener('click', () => {
    document.querySelector('#chapter-source')?.click();
    openSource(story.value.slice(story.selectionStart, story.selectionEnd), document.querySelector('#chapter-title').textContent, true);
  });
  document.addEventListener('prompt-studio:load-excerpt', event => {
    if (typeof event.detail?.text === 'string') openSource(event.detail.text, event.detail.label);
  });
  paragraphs.addEventListener('change', () => {
    const i = paragraphs.selectedIndex;
    if (!replaceSource(parts[i], label, parts, i)) paragraphs.selectedIndex = activePart;
  });
  for (const [id, profile] of Object.entries(modes)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = profile.name;
    button.setAttribute('aria-pressed', String(mode === id));
    button.addEventListener('click', () => {
      if (mode === id) return;
      mode = id;
      dirty = true;
      for (const sibling of button.parentElement.children) sibling.setAttribute('aria-pressed', String(sibling === button));
      repaint();
      status('制作形式已更改，修订后可导出。');
    });
    studio.querySelector('.prompt-modes').append(button);
  }
  for (const field of [before, goal, source]) field.addEventListener('input', () => {
    dirty = true;
    if (field === source) { label = '手动编辑选段'; ui('origin').textContent = label; paragraphs.hidden = true; }
    repaint();
    status(after.value ? '输入已修改，修订后可导出。' : '');
  });
  after.addEventListener('input', () => { editedOutput = dirty = true; repaint(); status('定稿已手动编辑。'); });
  ui('revise').addEventListener('click', () => revise(true));
  function showParagraphs() {
    paragraphs.replaceChildren(...parts.map((part, i) => new Option(t('段 ', 'Paragraph ') + (i + 1) + ' · ' + [...part].slice(0, 12).join(''), String(i))));
    paragraphs.selectedIndex = activePart;
  }
  function showProviderOptions() {
    const previous = ui('provider').value;
    ui('provider').replaceChildren(...providers.map(item => new Option([item.label, item.model, !item.configured && t('未配置','Not configured')].filter(Boolean).join(' · '), item.id)));
    ui('provider').value = providers.some(item => item.id === previous)
      ? previous : (providers.find(item => item.configured) ?? providers[0])?.id ?? '';
  }
  function showProvider() {
    const provider = selectedProvider();
    ui('provider-status').textContent = !provider ? '无法读取复核服务状态。'
      : provider.configured ? '已配置。发送内容为当前选段、镜头目的、制作形式和提示词。' : t(provider.hint, 'Configure ' + provider.label + ' on the server.');
    repaint();
  }
  ui('provider').addEventListener('change', () => { status(''); showProvider(); });
  async function checkProvider() {
    try {
      const response = await siteFetch('/api/prompt/providers');
      if (response.ok) {
        providers = (await response.json()).providers;
        showProviderOptions();
        ui('provider').disabled = false;
      }
    } catch { providers = []; }
    showProvider();
  }
  ui('provider-run').addEventListener('click', async () => {
    const provider = selectedProvider();
    if (!provider?.configured || pendingReview) return;
    const state = revisionState();
    const payload = { source: source.value, prompt: current() && after.value.trim() ? after.value : before.value, mode, goal: goal.value };
    proposal = undefined;
    ui('proposal').hidden = true;
    pendingReview = true;
    ui('provider').disabled = true;
    repaint();
    try {
      const response = await siteFetch('/api/prompt/review?provider=' + encodeURIComponent(provider.id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok || typeof data.revision !== 'string' || !data.revision.trim()) throw new Error(data?.error?.message || '模型复核暂未返回可用建议。');
      if (state !== revisionState()) { status('稿件已更改，旧版模型结果已忽略。'); return; }
      proposal = { state, text: data.revision, notes: Array.isArray(data.notes) ? data.notes.filter(n => typeof n === 'string') : [] };
      ui('proposed').value = proposal.text;
      ui('model-notes').replaceChildren(...proposal.notes.map(note => {
        const li = document.createElement('li');
        li.textContent = note;
        return li;
      }));
      ui('proposal').hidden = false;
      ui('proposal-label').textContent = t(provider.label + '建议稿', provider.label + ' suggestion');
      ui('provider-status').textContent = t(provider.label + '已返回建议稿。', provider.label + ' returned a suggestion.');
    } catch (error) { ui('provider-status').textContent = error.message; }
    finally { pendingReview = false; ui('provider').disabled = false; repaint(); }
  });
  ui('adopt-model').addEventListener('click', () => {
    if (!proposal || proposal.state !== revisionState()) return;
    after.value = proposal.text;
    snapshot = JSON.stringify(values());
    const provider = selectedProvider();
    setHistory(proposal.notes.map(note => ({ label: provider.label + '复核', text: note })));
    editedOutput = dirty = true;
    proposal = undefined;
    ui('proposal').hidden = true;
    ui('proposed').value = '';
    repaint();
    status(t('已采用' + provider.label + '建议稿，可继续编辑或导出。', provider.label + ' suggestion applied. You can edit or export it.'));
  });
  ui('round').addEventListener('click', () => {
    before.value = after.value;
    after.value = '';
    editedOutput = false;
    dirty = true;
    setHistory([]);
    repaint();
    before.focus();
    status('上一版定稿已成为新一轮初稿。');
  });
  function delivered(message) {
    dirty = false;
    document.dispatchEvent(new CustomEvent('prompt-studio:handoff', { detail: { prompt: after.value, mode, modeLabel: modes[mode].name, source: source.value, label } }));
    status(message);
  }
  ui('copy').addEventListener('click', async () => {
    try {
      const original = after.value;
      await navigator.clipboard.writeText(original);
      if (after.value === original && current()) delivered('已复制当前定稿。');
    } catch {
      after.focus(); after.select(); status('浏览器未开放剪贴板写入。已选中定稿，可以手动复制。');
    }
  });
  function save(text, type, name) {
    const blob = new Blob([text], { type });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = name;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 2000);
  }
  ui('export').addEventListener('click', () => {
    save(after.value, 'text/plain;charset=utf-8', '镜头提示词-' + modes[mode].name + '.txt');
    delivered('已导出当前定稿。');
  });
  ui('ark').addEventListener('click', () => {
    try {
      const body = arkBody(ui('model').value, after.value);
      save(JSON.stringify(body, null, 2), 'application/json', '方舟视频任务.json');
      delivered('已导出请求体，尚未提交生成任务。');
    } catch (error) { status(error.message); }
  });
  source.value = example.source;
  before.value = example.draft;
  goal.value = example.goal;
  revise(false);
  mountPromptTrial(ui('compare'), () => ({ A: before.value, B: current() ? after.value : '' }), save);
  checkProvider();
  showLaunchGoal();
  document.addEventListener('desk:view', event => { if (event.detail === 'prompt-studio') showLaunchGoal(); });
  document.addEventListener('desk:language', () => {
    showLaunchGoal();
    showParagraphs();
    showProviderOptions();
    if (proposal) {
      const provider = selectedProvider();
      ui('proposal-label').textContent = t(provider.label + '建议稿', provider.label + ' suggestion');
      ui('provider-status').textContent = t(provider.label + '已返回建议稿。', provider.label + ' returned a suggestion.');
      repaint();
    } else showProvider();
  });
}
if (studio) mount();
