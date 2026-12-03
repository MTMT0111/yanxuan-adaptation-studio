import { registerCopy, t } from './language.js';

registerCopy({
  '对照试看片 · A/B': 'Compare test shots · A/B',
  '比较同一场戏的两份样片。文件只在本机打开，刷新页面前请导出记录。': 'Compare two versions of one shot. Files open locally. Export your notes before refreshing.',
  '带入当前两稿': 'Use current prompts',
  '模型及版本': 'Model and version',
  '输入相同的条件': 'Conditions kept the same',
  '本次只改哪一点？': 'One change being tested',
  '例如：参考图、时长、种子': 'e.g. reference image, duration, seed',
  '例如：把紧张写成手部动作': 'e.g. express tension through a hand movement',
  'A 组 · 初稿': 'A · Original',
  'B 组 · 修订稿': 'B · Revision',
  '生成这份样片所用的提示词': 'Prompt used for this sample',
  '选择本地图片或视频': 'Choose a local image or video',
  '看片观察': 'Viewing notes',
  '写下能看见的差异，可标秒数。动作是否符合输入？能否读懂？人物或道具有没有跳变？': 'Note what you can see, with a timestamp if useful. Does the action follow the prompt? Is it readable? Do characters and props stay consistent?',
  '人工判断': 'Reviewer decision',
  '请选择': 'Choose a result',
  'A 更符合目标': 'A better meets the goal',
  'B 更符合目标': 'B better meets the goal',
  '无明显差异': 'No clear difference',
  '需要重试': 'Retest needed',
  '导出试评记录': 'Export review',
});

const sides = ['A', 'B'];

function sideMarkup(side) {
  return '<section class="trial-card"><h3>' + (side === 'A' ? 'A 组 · 初稿' : 'B 组 · 修订稿') + '</h3>' +
    '<label>生成这份样片所用的提示词<textarea rows="3" id="trial-prompt-' + side + '"></textarea></label>' +
    '<label>选择本地图片或视频<input id="trial-file-' + side + '" type="file" accept="image/*,video/*"></label>' +
    '<div class="trial-preview" id="trial-preview-' + side + '" hidden></div>' +
    '<p class="trial-file-status" role="status" id="trial-file-state-' + side + '"></p>' +
    '<label>看片观察<textarea rows="3" id="trial-note-' + side + '" placeholder="写下能看见的差异，可标秒数。动作是否符合输入？能否读懂？人物或道具有没有跳变？"></textarea></label></section>';
}

function mediaKind(file) {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (!file.type && /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(file.name)) return 'image';
  if (!file.type && /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name)) return 'video';
  return '';
}

export function mountPromptTrial(root, getDrafts, save) {
  root.innerHTML = '<summary>对照试看片 · A/B</summary><div class="trial-body">' +
    '<div class="trial-intro"><p>比较同一场戏的两份样片。文件只在本机打开，刷新页面前请导出记录。</p><button type="button" id="trial-sync">带入当前两稿</button></div>' +
    '<div class="trial-conditions"><label>模型及版本<input id="trial-model" maxlength="200"></label>' +
    '<label>输入相同的条件<input id="trial-controls" maxlength="600" placeholder="例如：参考图、时长、种子"></label>' +
    '<label>本次只改哪一点？<input id="trial-change" maxlength="600" placeholder="例如：把紧张写成手部动作"></label></div>' +
    '<div class="trial-variants">' + sides.map(sideMarkup).join('') + '</div>' +
    '<div class="trial-footer"><label>人工判断<select id="trial-verdict"><option value="">请选择</option>' +
    '<option value="A">A 更符合目标</option><option value="B">B 更符合目标</option><option value="tie">无明显差异</option>' +
    '<option value="retry">需要重试</option></select></label><button type="button" id="trial-export" disabled>导出试评记录</button></div>' +
    '<p id="trial-status" role="status"></p></div>';
  const el = id => root.querySelector('#trial-' + id);
  const value = id => el(id).value.trim();
  const samples = { A: { state: 'empty' }, B: { state: 'empty' } };
  let exported = false;
  const changedPrompt = side => samples[side].prompt && samples[side].prompt !== value('prompt-' + side);

  function waitingFor() {
    if (!value('prompt-A') || !value('prompt-B')) return t('请带入或填写两组实际使用的提示词。', 'Enter or import the actual prompts for both samples.');
    if (value('prompt-A') === value('prompt-B')) return t('两稿相同，请填写本次改动后的版本。', 'The prompts match. Enter the changed version.');
    if (!value('model') || !value('controls') || !value('change')) return t('请填写模型版本、固定条件和本次改动。', 'Enter the model version, fixed conditions and one change.');
    if (sides.some(side => !samples[side].metadata)) return t('请在两组各打开一份可预览的样片。', 'Open a decodable sample on each side.');
    const stale = sides.find(changedPrompt);
    if (stale) return stale + t(' 组提示词已改。请还原对应稿件，或重新选择这稿生成的样片。', ' prompt changed. Restore its original prompt or select the sample generated from this one.');
    if (sides.some(side => !value('note-' + side))) return t('请为两份样片分别记录观察。', 'Add viewing notes for both samples.');
    return '';
  }

  function paint() {
    const pending = waitingFor();
    el('verdict').disabled = Boolean(pending);
    el('export').disabled = Boolean(pending || !value('verdict'));
    const state = pending ? t('未完成试评 · ', 'Review pending · ') + pending
      : !value('verdict') ? t('样片与观察已齐，请选择人工判断。', 'Samples and notes are ready. Choose your assessment.')
      : exported ? t('试评记录已导出。', 'Review exported.') : t('可以导出本次人工看片记录。', 'Ready to export this human review.');
    if (el('status').textContent !== state) el('status').textContent = state;
    for (const side of sides) {
      const { state, metadata } = samples[side];
      const info = metadata ? metadata.filename + ' · ' + metadata.width + ' × ' + metadata.height +
        (metadata.durationSeconds ? ' · ' + metadata.durationSeconds.toFixed(2) + ' s' : '')
        : state === 'invalid' ? t('无法解码这个文件。请换用浏览器可预览的图片或视频。', 'Cannot decode this file. Choose a browser-supported image or video.')
        : state === 'loading' ? t('正在解码样片…', 'Decoding sample…') : t('尚未导入样片', 'No sample selected');
      const message = el('file-state-' + side);
      if (message.textContent !== info) message.textContent = info;
    }
  }

  function invalidateVerdict() { el('verdict').value = ''; exported = false; }

  function clearSample(side) {
    const last = samples[side];
    samples[side] = { state: 'empty' };
    const preview = el('preview-' + side);
    const video = preview.querySelector('video');
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    preview.replaceChildren();
    preview.hidden = true;
    if (last.url) URL.revokeObjectURL(last.url);
  }

  function setSample(side, file) {
    clearSample(side);
    invalidateVerdict();
    el('note-' + side).value = '';
    const entry = samples[side];
    if (!file) { paint(); return; }
    const kind = mediaKind(file);
    if (!kind || !file.size) { entry.state = 'invalid'; paint(); return; }
    entry.prompt = value('prompt-' + side);
    entry.state = 'loading';
    const media = document.createElement(kind === 'video' ? 'video' : 'img');
    if (kind === 'video') { media.controls = true; media.playsInline = true; media.preload = 'auto'; }
    else media.alt = t('样片 ', 'Sample ') + side;
    function fail() {
      if (samples[side] !== entry) return;
      clearSample(side);
      samples[side].state = 'invalid';
      invalidateVerdict();
      paint();
    }
    function decoded() {
      if (samples[side] !== entry) return;
      const width = kind === 'video' ? media.videoWidth : media.naturalWidth;
      const height = kind === 'video' ? media.videoHeight : media.naturalHeight;
      if (!width || !height || (kind === 'video' && (!Number.isFinite(media.duration) || media.duration <= 0 || media.readyState < 2))) { fail(); return; }
      entry.metadata = { kind, filename: file.name, mimeType: file.type, bytes: file.size, width, height };
      if (kind === 'video') entry.metadata.durationSeconds = media.duration;
      entry.state = 'ready';
      paint();
    }
    media.addEventListener('error', fail, { once: true });
    media.addEventListener(kind === 'video' ? 'loadeddata' : 'load', decoded, { once: true });
    const preview = el('preview-' + side);
    preview.replaceChildren(media);
    preview.hidden = false;
    entry.url = URL.createObjectURL(file);
    media.src = entry.url;
    paint();
  }

  function importPrompts() {
    const drafts = getDrafts();
    for (const side of sides) {
      const field = el('prompt-' + side);
      if (field.value === drafts[side]) continue;
      field.value = drafts[side];
      clearSample(side);
      el('file-' + side).value = '';
      el('note-' + side).value = '';
      invalidateVerdict();
    }
    paint();
  }
  el('sync').addEventListener('click', () => {
    const drafts = getDrafts();
    const replacing = sides.some(side => el('prompt-' + side).value !== drafts[side] &&
      (samples[side].state === 'ready' || value('note-' + side) || value('prompt-' + side)));
    if (replacing && !window.confirm(t('带入将替换有变化的提示词并清除对应样片和观察。继续？',
      'Replace changed prompts and clear their associated samples and notes?'))) return;
    importPrompts();
  });
  for (const side of sides) {
    el('file-' + side).addEventListener('change', event => setSample(side, event.target.files[0]));
    el('prompt-' + side).addEventListener('input', () => {
      if (changedPrompt(side)) el('file-' + side).value = '';
      invalidateVerdict();
      paint();
    });
  }
  for (const id of ['model', 'controls', 'change', 'note-A', 'note-B']) {
    el(id).addEventListener('input', () => { invalidateVerdict(); paint(); });
  }
  el('verdict').addEventListener('change', () => {
    for (const side of sides) if (!samples[side].prompt) samples[side].prompt = value('prompt-' + side);
    exported = false;
    paint();
  });
  el('export').addEventListener('click', () => {
    if (waitingFor() || !value('verdict')) { paint(); return; }
    const reviewedAt = new Date().toISOString();
    const record = {
      schemaVersion: 1, reviewType: 'human-shot-comparison', reviewedAt,
      modelVersion: value('model'), fixedConditions: value('controls'), singleChange: value('change'),
      variants: sides.map(side => ({ side, prompt: value('prompt-' + side), media: samples[side].metadata, observation: value('note-' + side) })),
      verdict: value('verdict'),
    };
    save(JSON.stringify(record, null, 2), 'application/json;charset=utf-8', 'prompt-review-' + reviewedAt.slice(0, 10) + '.json');
    exported = true;
    paint();
  });
  function openFromRoute() {
    if (location.hash !== '#prompt-studio/compare') return;
    root.open = true;
    requestAnimationFrame(() => {
      if (location.hash !== '#prompt-studio/compare') return;
      root.querySelector('summary').focus({ preventScroll: true });
      root.scrollIntoView({ block: 'start' });
    });
  }
  document.addEventListener('desk:language', paint);
  window.addEventListener('hashchange', openFromRoute);
  root.addEventListener('toggle', () => { if (!root.open) root.querySelectorAll('video').forEach(video => video.pause()); });
  root.addEventListener('toggle', () => {
    if (root.open && !sides.some(side => value('prompt-' + side) || samples[side].state !== 'empty' || value('note-' + side))) importPrompts();
  }, { once: true });
  paint();
  openFromRoute();
}
