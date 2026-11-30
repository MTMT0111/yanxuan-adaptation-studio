export const modes = {
  synthetic: { name: 'AIGC 竖屏', camera: '中近景平视，固定机位，把主要动作留在竖幅中央。', continuity: '保持同一角色的衣着、面貌和道具位置连续。', medium: '竖幅 9:16，写实材质和自然光，先试做一个连续镜头。' },
  animation: { name: '二维动画', camera: '中景固定机位，以剪影轮廓和两个关键姿势交代动作。', continuity: '保持角色造型、服装色块和道具尺寸连续。', medium: '二维分层绘制，以前景动作和静止背景分层，先出一条动态分镜。' },
  live: { name: '真人短剧', camera: '平视中近景拍表演，先排视线和走位，再拍反应近景。', continuity: '跟场记核对人物视线、手持道具的位置与动作衔接。', medium: '真人现场试拍，竖幅 9:16，收一条现场环境声作剪辑参考。' },
};

export const example = {
  source: '林禾在停运的候车室里捡起一张车票。她将背面的日期转向灯下，原本要走的脚步停在门槛上。门外的广播又响了一遍。',
  draft: '一个女孩发现车票，画面要有电影感，气氛紧张。',
  goal: '让观众从她突然停步看出，她认出了车票上的日期。',
};

const verbs = /转向|停在|回头|抬起|翻开|递给|放下|拿起|拉开|推开|收回|捡起|走进|站起|退后|抓住|摊开|撕开|打开|攥住|关上|松开|取出|抬眼|敲|交给|藏起|擦掉|举起|伸手|握住|转身|抬头|低头|翻过|按下|关掉|抱住|拦住|起身|撞开|递出|看向|转过/u;
const dimensions = [
  { id: 'source', label: '原文锚点', tip: '补入可回查的选段原句。' },
  { id: 'action', label: '可见动作', tip: '写出镜头能直接捕捉的动作。' },
  { id: 'camera', label: '景别机位', tip: '指定景别、机位或视角。', pattern: /特写|[远全中近]景|机位|长镜头|手持|俯拍|仰拍|跟拍|肩上|过肩|平视|广角|侧拍/u },
  { id: 'end', label: '收束点', tip: '确定本镜在哪个反应或动作处切断。', pattern: /最后|落幅|结束在|收束|停在|结尾|停留|切出|切在|止于|定格/u },
  { id: 'continuity', label: '连续性', tip: '写明同一人物或道具跨镜需要保持的细节。', pattern: /连续|一致|衔接|保持同一|接戏|场记|轴线|不变/u },
  { id: 'medium', label: '制作形式', tip: '交代本次试做的媒介或交付形式。' },
];
const mediumCues = { synthetic: /9\s*[:：]\s*16|竖幅|竖屏|写实视频|AI[Gg][Cc]/u, animation: /手绘|分层|二维|动画|关键帧|动态分镜|赛璐珞/u, live: /实拍|真人|试拍|场记|现场收音|排练/u };

function units(source) {
  return String(source).split(/(?<=[。！？!?；;])|[\r\n]+/u).map(s => s.trim()).filter(Boolean);
}

function anchorFor(source) {
  const sentences = units(source);
  const sentence = sentences.find(s => verbs.test(s)) || sentences[0] || '';
  return [...sentence].slice(0, 64).join('');
}

export function inspectPrompt(text, source, mode) {
  const anchor = anchorFor(source);
  const fragments = units(source).flatMap(s => s.split(/[，,：:]/u)).map(s => s.replace(/[。！？；!?;」”]$/u, '').trim()).filter(s => s.length >= 4);
  const anchored = [anchor, ...fragments].some(fragment => fragment && text.includes(fragment));
  return dimensions.map(row => {
    let present;
    if (row.id === 'source') present = anchored;
    else if (row.id === 'action') present = verbs.test(text);
    else if (row.id === 'medium') present = mediumCues[mode].test(text);
    else present = row.pattern.test(text);
    return { id: row.id, label: row.label, tip: row.tip, present };
  });
}

export function revisePrompt({ draft, source, mode, goal = '' }) {
  const profile = modes[mode];
  if (!profile || !source.trim() || !draft.trim()) throw new Error('请先填写选段与提示词初稿。');
  const checks = inspectPrompt(draft, source, mode);
  const changes = [];
  const anchor = anchorFor(source);
  const action = verbs.exec(anchor)?.[0];
  const add = (label, text) => changes.push({ label, text });
  if (goal.trim() && !draft.includes(goal.trim())) add('镜头目的', goal.trim());
  const treatments = [
    ['气氛紧张', '省去过渡镜头，让关键动作后的环境声多留一个节拍。'],
    ['治愈感', '把光线落在手边的日常物件上，让动作从头到尾完成。'],
    ['电影感', '用明暗层次分开主体和背景，把最亮的区域留给叙事主体。'],
  ];
  for (const [cue, treatment] of treatments) {
    if (draft.includes(cue) && !draft.includes(treatment)) add('落实「' + cue + '」', treatment);
  }
  for (const check of checks.filter(check => !check.present)) {
    if (check.id === 'source') add(check.label, '取材原句「' + anchor + '」');
    if (check.id === 'action') add(check.label, action ? '完整拍到「' + action + '」的起手与落点。' : '试拍设想：人物先停步，再抬眼。核对角色处境后决定是否保留这个动作。');
    if (check.id === 'camera') add(check.label, profile.camera);
    if (check.id === 'end') {
      const ending = units(source).at(-1);
      add(check.label, ending && ending !== anchor && [...ending].length <= 64
        ? '用「' + ending + '」交代结尾，留下一个节拍再切出。'
        : '落幅停在主体的最后一个反应，停留一个节拍再切出。');
    }
    if (check.id === 'continuity') add(check.label, profile.continuity);
    if (check.id === 'medium') {
      const existingRatio = draft.match(/\b(?:16\s*[:：]\s*9|4\s*[:：]\s*3|3\s*[:：]\s*4|1\s*[:：]\s*1|21\s*[:：]\s*9)\b/u);
      add(check.label, existingRatio || /横屏|横幅/u.test(draft)
        ? profile.medium.replace('竖幅 9:16', '沿用初稿画幅') + (mode === 'synthetic' ? ' 供 AIGC 动态样片试做。' : '')
        : profile.medium);
    }
  }
  const additions = changes.map(change => change.text).join('\n');
  return { text: additions ? draft.trimEnd() + '\n\n' + additions : draft, changes, checks };
}

export function arkBody(model, finalText) {
  const id = model.trim();
  if (!/^[a-z\d][a-z\d._-]{1,120}$/iu.test(id)) throw new Error('请填写方舟控制台显示的模型 ID 或接入点 ID。');
  if (!finalText.trim()) throw new Error('请先定稿提示词。');
  const ratios = new Set(Array.from(finalText.matchAll(/\b(9\s*[:：]\s*16|16\s*[:：]\s*9|1\s*[:：]\s*1|4\s*[:：]\s*3|3\s*[:：]\s*4|21\s*[:：]\s*9)\b/gu), m => m[1].replace(/\s/g, '').replace('：', ':')));
  if (ratios.size > 1) throw new Error('定稿含有多个画幅，请确定一个输出画幅后再导出方舟请求。');
  const result = { model: id, content: [{ type: 'text', text: finalText }] };
  if (ratios.size === 1) result.ratio = [...ratios][0];
  return result;
}

export function chapterPassages(text) {
  const blocks = [];
  for (const line of text.split(/\r?\n/u).map(s => s.trim()).filter(Boolean)) {
    if (/^(?:#{1,6}\s+|第[一二三四五六七八九十百千万零〇两\d]+[章回节集幕场])/u.test(line) && line.length < 40) continue;
    const chars = [...line];
    for (let n = 0; n < chars.length; n += 850) blocks.push(chars.slice(n, n + 850).join(''));
  }
  return blocks.length ? blocks : [text.trim()].filter(Boolean);
}
