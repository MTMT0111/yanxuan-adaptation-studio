const modelVersion = 'zh-short-drama-rules-v0.4';
const maxSegments = 150;
const maxSegmentLength = 320;

const genres = [
  {
    id: 'underdog', label: '逆袭',
    cues: /逆袭|打脸|退婚|赶出家门|身价|真千金|假千金|继承权|重生|豪门|身份曝光|卷土重来|上位|家产|看不起|羞辱|翻盘|当众(?:指责|冤枉)|逼[^。！？\r\n]{0,8}(?:辞职|让位|交权)|夺回[^。！？\r\n]{0,8}(?:店铺|股权|署名权)/gu,
    benchmarks: { hooksPerThousand: 5, dialoguePercent: 30, peakGap: 28, firstConflictPosition: 12 },
  },
  {
    id: 'romance', label: '甜宠',
    cues: /甜宠|暗恋|喜欢他|喜欢她|表白|告白|牵手|拥抱|怦然|心动|心跳加速|领证|契约婚姻|闪婚|追妻|约会|示爱|宠爱|男友|女友|壁咚/gu,
    benchmarks: { hooksPerThousand: 4, dialoguePercent: 35, peakGap: 35, firstConflictPosition: 18 },
  },
  {
    id: 'suspense', label: '悬疑',
    cues: /悬疑|命案|尸体|嫌疑人|凶手|绑架|失踪|密室|监控|证据|谜团|线索|脚印|不在场|致死|审讯|案发|报警|调查|密码|匿名短信|陌生号码/gu,
    benchmarks: { hooksPerThousand: 5, dialoguePercent: 25, peakGap: 30, firstConflictPosition: 14 },
  },
  {
    id: 'reality', label: '现实',
    cues: /辞退|加班|失业|工资|工位|同事|裁员|房贷|房租|物业|养老|赔偿|劳动合同|学费|医院|菜市场|住院|社区|母亲|父亲|工资单|拆迁|送外卖|快递员/gu,
    benchmarks: { hooksPerThousand: 3, dialoguePercent: 30, peakGap: 42, firstConflictPosition: 22 },
  },
];

const hookRules = [
  { type: 'reversal', label: '反转线索', cue: /没想到|未曾料到|出乎意料|真相是|身份曝光|竟(?:是|然|不|把|被|敢)|竟[然]?早已|原来[^。！？!?；;]{2,26}(?:早已|就是|正是|才是|并非|根本|一直|根本没有)|实际(?:上)?[^。！？!?；;]{0,18}(?:并非|才是)|证据指向|所谓的[^。！？!?；;]{1,22}(?:却|其实)/u },
  { type: 'conflict', label: '冲突线索', cue: /撕毁|撕碎|摔碎|威胁|逼迫|逼着|逼[我你他她]|拒绝|阻拦|指责|质问|争吵|打断|冲突|撞开|拦住|羞辱|为难|赶出去|赶出家门|辞退|开除|断药|停职|栽赃|背叛|撤资|拖欠|抢走|夺走|扔出|反抗|反对|不许|(?:不|再不)[^，。！？!?；;]{1,12}就[^，。！？!?；;]{1,12}|必须[^，。！？!?；;]{1,14}(?:否则|要不然)|要求[^，。！？!?；;]{0,8}(?:道歉|离开|退回|交出|还钱)|(?:报警|起诉)[前后时]/u },
  { type: 'suspense', label: '悬念线索', cue: /失踪|找不到(?:人|他|她|尸体|证据)|不见了|消失了|陌生号码|匿名短信|未知来电|来电显示|锁着的|奇怪的是|谁[在是]|究竟|真相|谜团|到底是|凶手|门外.{0,8}(?:脚步声|敲门声)|密码|被删掉|不翼而飞|可没人知道|莫名其妙|再也没有/u },
];

const positive = /释然|欣喜|兴奋|喜悦|高兴|开心|喜出望外|终于笑了|大笑|笑了|轻笑|笑意|松了口气|如释重负|希望|庆幸|重逢|拥抱|温柔|感动|悸动|心动|甜蜜|安慰|惊喜|安心|踏实|原谅|胜利|感谢|暖意|喜欢|幸福|爱上|成功/gu;
const negative = /绝望|崩溃|恐惧|害怕|惊恐|惊慌|惊呆|惊醒|愤怒|委屈|难过|恨意|痛苦|伤心|慌张|紧张|不安|担心|羞辱|失望|无助|悔恨|苦笑|泪水|眼泪|哭了|大哭|哭喊|攥紧|发抖|心一沉|僵住|窒息|颤抖|愣住|心疼|难受|背叛|恼火|厌恶|担忧|焦虑|发怒/gu;
const emphasis = /死死|猛地|几乎|难以置信|失声|大声|狠狠|剧烈|眼眶发红|拍桌|猛然|一下子|[！!]|撕毁|骤然/gu;
const negation = /(?:并非|从未|不再|没有|没那么|并不|不|没)(?:太|很|怎么|再)?$/u;
const speechCue = /[说问喊答道骂叫吼念嘟囔嘀咕笑哭](?:着|了(?:一声|一句)?|道)?[：:]?\s*$/u;
const quotes = /“([^”\r\n]+)”|「([^」\r\n]+)」|『([^』\r\n]+)』|"([^"\r\n]+)"/gu;
const namedLine = /^\s*((?:[\p{Script=Han}]{1,6}|[A-Za-z][A-Za-z .'-]{0,23})(?:[（(][^）)\r\n]{1,12}[）)])?)\s*[：:]\s*(\S.*)$/u;
const screenplayCue = /^(?:第[0-9０-９零〇一二三四五六七八九十百千]+[集幕场]|(?:[日夜]|凌晨|黄昏)[\/／·\s-]*(?:[内外]|景)|(?:INT|EXT|I\/E)\.|[内外]景|场景[：:一二三四五六七八九十\d]|[△▲])/iu;
const actionLabel = /^(?:动作|环境|镜头|场景|音效|字幕|画面|特写|淡入|转场|地点|人物|时间|提示|那一刻|这时候|这一点|结果|注意|说明|原因|备注|记录|结论|于是)$/u;
const familiarSpeaker = /^(?:旁白|画外音|独白|母亲|父亲|妈妈|爸爸|护士|医生|警察|保安|老板|店长|经理|助理|同事|老师|学生|服务员|店员|[王李张刘陈杨黄赵周吴徐孙马朱胡林何高罗郑梁宋唐许韩邓曹彭萧叶苏蒋蔡谢陆沈顾程方钟傅姜夏白简贺江孟温江许夏赵叶顾莫姚崔阿小老][\p{Script=Han}]{1,3})$/u;
const conditionalThreat = /(?:再不|如果你不|要是你不)[^，,。！？!?；;]{1,25}[，,]\s*(?:我们|他们|[你我他她])?就(?:见不到|再也|别想|取消|开除|撤回|拿走|砸|断|停|毁|发|报警|告诉|让|把|抓|打|退|失去)/u;

const clamp = (number, min = 0, max = 1) => Math.min(max, Math.max(min, number));
const round = (number, precision = 1) => Number(number.toFixed(precision));

export function characterCount(text) {
  return [...text.replace(/\s/gu, '')].length;
}

function sourceSegment(text, start, end) {
  const source = text.slice(start, end);
  return { text: source.trim(), start: start + source.length - source.trimStart().length };
}

function splitStory(text) {
  const paragraphs = [];
  for (const line of text.matchAll(/[^\r\n]+/gu)) {
    const end = line.index + line[0].length;
    let start = line.index;
    while (end - start > maxSegmentLength) {
      const portion = text.slice(start, start + maxSegmentLength);
      let cut = 0;
      for (const boundary of portion.matchAll(/[。！？!?；;…]+(?:[”』」"])?|[，、,]+/gu)) {
        const afterMark = boundary.index + boundary[0].length;
        if (afterMark >= maxSegmentLength / 2) cut = afterMark;
      }
      if (!cut) {
        const last = portion.charCodeAt(portion.length - 1);
        cut = portion.length - Number(last >= 0xd800 && last <= 0xdbff);
      }
      paragraphs.push(sourceSegment(text, start, start + cut));
      start += cut;
    }
    paragraphs.push(sourceSegment(text, start, end));
  }

  const usable = paragraphs.filter((part) => part.text);
  if (usable.length <= maxSegments) return usable;
  // Keep a contiguous original excerpt even when many short source paragraphs are grouped.
  return Array.from({ length: maxSegments }, (_, index) => {
    const first = usable[Math.floor(index * usable.length / maxSegments)];
    const last = usable[Math.floor((index + 1) * usable.length / maxSegments) - 1];
    return sourceSegment(text, first.start, last.start + last.text.length);
  });
}

function detectGenre(text) {
  const ranked = genres.map((genre) => ({
    genre,
    matches: new Set(text.match(genre.cues)).size,
  })).sort((current, next) => next.matches - current.matches);
  const [first, second] = ranked;
  const selected = first.matches ? first.genre : genres.at(-1);
  const confidence = clamp((first.matches - second.matches) / 6 + first.matches / 16, 0, 0.95);
  return { id: selected.id, label: selected.label, confidence: round(confidence, 2) };
}

function segmentHooks(text) {
  const hooks = [];
  for (const sentence of text.matchAll(/[^。！？!?；;\r\n]+/gu)) {
    const matches = [];
    for (const clause of sentence[0].matchAll(/[^，,]+/gu)) {
      for (const { type, label, cue } of hookRules) {
        const result = cue.exec(clause[0]);
        if (result) matches.push({ type, label, offset: sentence.index + clause.index + result.index });
      }
    }
    const threat = conditionalThreat.exec(sentence[0]);
    if (threat && !matches.some(({ type }) => type === 'conflict')) {
      matches.push({ type: 'conflict', label: '冲突线索', offset: sentence.index + threat.index });
    }
    hooks.push(...matches.sort((left, right) => left.offset - right.offset));
  }
  return hooks;
}

function segmentEmotion(text, hookCount) {
  let positiveCount = 0;
  let negativeCount = 0;
  for (const match of text.matchAll(positive)) {
    const before = text.slice(Math.max(0, match.index - 5), match.index);
    if (negation.test(before)) negativeCount++;
    else positiveCount++;
  }
  for (const match of text.matchAll(negative)) {
    const before = text.slice(Math.max(0, match.index - 5), match.index);
    if (!negation.test(before)) negativeCount++;
  }

  const feelings = positiveCount + negativeCount;
  const emphasisCount = Math.min(3, (text.match(emphasis) ?? []).length);
  const evidence = feelings + Math.min(3, hookCount) * 0.5 + emphasisCount * 0.4;
  return {
    emotion: round((positiveCount - negativeCount) / (feelings + 1), 2),
    intensity: round(1 - Math.exp(-evidence / 2.8), 2),
  };
}

function dialogueSpans(text) {
  const spans = [];
  for (const match of text.matchAll(quotes)) {
    const speech = match.slice(1).find((value) => value !== undefined);
    const nearOpening = text.slice(Math.max(0, match.index - 15), match.index);
    const nearClosing = text.slice(match.index + match[0].length, match.index + match[0].length + 12);
    const line = /(?:^|[\r\n：:])\s*$/u.test(nearOpening);
    const spokenPunctuation = /[，。！？!?]/u.test(speech);
    const attributed = speechCue.test(nearOpening) || /^(?:[，,]\s*)?[^，。！？\r\n]{0,5}[说问喊答道骂叫吼]/u.test(nearClosing);
    if (line || attributed || spokenPunctuation) {
      spans.push({ start: match.index + 1, end: match.index + 1 + speech.length });
    }
  }

  const candidates = [];
  const speakerCounts = new Map();
  let isScript = false;
  let detachedSpeaker = null;
  let pendingStageDirection = false;
  for (const line of text.matchAll(/[^\r\n]+/gu)) {
    const source = line[0].trim();
    if (screenplayCue.test(source)) {
      isScript = true;
      detachedSpeaker = null;
      continue;
    }

    const inline = namedLine.exec(line[0]);
    if (inline) {
      const name = inline[1].split(/[（(]/u, 1)[0].trim();
      if (!actionLabel.test(name)) {
        candidates.push({ name, start: line.index + line[0].lastIndexOf(inline[2]), end: line.index + line[0].length });
        speakerCounts.set(name, (speakerCounts.get(name) ?? 0) + 1);
      }
      detachedSpeaker = null;
      continue;
    }

    const spec = /^\s*([A-Z][A-Z .'-]{1,23}|[\p{Script=Han}]{2,4})(?:\s*[（(][^）)\r\n]{1,15}[）)])?\s*$/u.exec(line[0]);
    if (spec && (/^[A-Z]{2,}/u.test(spec[1]) || (isScript && familiarSpeaker.test(spec[1])))) {
      detachedSpeaker = spec[1].trim();
      pendingStageDirection = true;
      continue;
    }
    if (detachedSpeaker && source) {
      if (pendingStageDirection && /^[（(][^）)]+[）)]$/u.test(source)) {
        pendingStageDirection = false;
        continue;
      }
      candidates.push({ name: detachedSpeaker, start: line.index + line[0].indexOf(source), end: line.index + line[0].length });
      speakerCounts.set(detachedSpeaker, (speakerCounts.get(detachedSpeaker) ?? 0) + 1);
      detachedSpeaker = null;
    }
  }

  for (const { name, start: originalStart, end: originalEnd } of candidates) {
    if (!isScript && !familiarSpeaker.test(name) && (speakerCounts.get(name) ?? 0) < 2 && !/^[A-Z]{2,}/u.test(name)) continue;
    let start = originalStart;
    let end = originalEnd;
    while (end > start && /\s/u.test(text[end - 1])) end--;
    if (/^[“「『"]/u.test(text[start]) && /[”」』"]$/u.test(text.slice(end - 1, end))) {
      start++;
      end--;
    }
    if (end > start) spans.push({ start, end });
  }

  const merged = [];
  for (const span of spans.sort((left, right) => left.start - right.start)) {
    const preceding = merged.at(-1);
    if (preceding && preceding.end >= span.start) preceding.end = Math.max(preceding.end, span.end);
    else merged.push(span);
  }
  return merged;
}

function widestPeakInterval(segments) {
  const peaks = segments.filter((segment, index) => (
    segment.intensity >= 0.42
    && segment.intensity > (segments[index - 1]?.intensity ?? 0)
    && segment.intensity >= (segments[index + 1]?.intensity ?? 0)
  ));
  let widest = null;
  for (let index = 1; index < peaks.length; index++) {
    const from = peaks[index - 1];
    const to = peaks[index];
    const gap = to.middle - from.middle;
    if (!widest || gap > widest.gap) widest = { gap, from, to };
  }
  return widest;
}

function scoreDraft(metrics, benchmarks, segments, emotionRhythm) {
  const hookSegments = segments.filter((segment) => segment.hooks.length).length;
  const pace = clamp(metrics.hooksPerThousand / benchmarks.hooksPerThousand)
    * (0.45 + 0.55 * clamp(hookSegments / 3));
  const setup = metrics.firstConflictPosition === null ? 0 : clamp(
    1 - Math.max(0, metrics.firstConflictPosition - benchmarks.firstConflictPosition) / 55,
  );
  const dialogue = clamp(metrics.dialoguePercent / benchmarks.dialoguePercent)
    * clamp(1 - Math.max(0, metrics.dialoguePercent - benchmarks.dialoguePercent - 20) / 75);
  const evidence = 0.70 + 0.30 * clamp((hookSegments + segments.filter((segment) => segment.intensity >= 0.42).length) / 6);
  const weighted = pace * 0.35 + setup * 0.30 + emotionRhythm * 0.20 + dialogue * 0.15;
  return {
    total: Math.round(100 * weighted * evidence),
    dimensions: [
      { label: '节奏钩子', score: Math.round(pace * 100), detail: `${metrics.hooksPerThousand} 处/千字，原型参考 ${benchmarks.hooksPerThousand}；本项同时考虑钩子的段落分布。` },
      { label: '开篇冲突', score: Math.round(setup * 100), detail: metrics.firstConflictPosition === null ? '尚未标出明确的冲突线索。' : `首个线索位于分析范围约 ${metrics.firstConflictPosition}% 处，原型参考前 ${benchmarks.firstConflictPosition}%。` },
      { label: '情绪推进', score: Math.round(emotionRhythm * 100), detail: metrics.peakGap === null ? '已识别的情绪峰不足两个，无法比较峰间距。' : `规则识别的最大峰间距约占分析范围 ${metrics.peakGap}%，原型参考 ${benchmarks.peakGap}%。` },
      { label: '对白占比', score: Math.round(dialogue * 100), detail: `可识别对白占 ${metrics.dialoguePercent}%，原型参考 ${benchmarks.dialoguePercent}%。` },
    ],
  };
}

function draftRecommendations(segments, metrics, benchmarks, conflict, widest) {
  const peak = segments.reduce((highest, part) => part.intensity > highest.intensity ? part : highest, segments[0]);
  const slow = segments.filter((part) => part.hooks.length === 0)
    .reduce((longest, part) => !longest || part.count > longest.count ? part : longest, null);
  const opening = metrics.firstConflictPosition;
  const recommendations = [];
  if (opening === null) {
    recommendations.push({ title: '写清开篇阻力', detail: '规则尚未找到明确冲突。可以从开篇检查谁想做什么、谁阻止了这件事，以及失败的后果。', segmentId: segments[0]?.id ?? null });
  } else if (opening > benchmarks.firstConflictPosition) {
    recommendations.push({ title: '考虑前移冲突', detail: `首个冲突线索出现在全文约 ${opening}% 处。可以让前面的场景更早写出角色的目标和阻力。`, segmentId: conflict.id });
  } else {
    recommendations.push({ title: '保留开篇冲突', detail: `首个冲突线索出现在全文约 ${opening}% 处。试改时先保住当事人之间的矛盾及即时后果。`, segmentId: conflict.id });
  }

  if (widest && metrics.peakGap > benchmarks.peakGap) {
    const middle = (widest.from.middle + widest.to.middle) / 2;
    const inside = segments.find((part) => part.middle >= middle) ?? widest.from;
    recommendations.push({ title: '复核情绪峰之间的推进', detail: `两处情绪峰最远相隔全文约 ${metrics.peakGap}%。可以检查这段间隔内是否发生了会改变人物处境的行动。`, segmentId: inside.id });
  } else if (!widest) {
    recommendations.push({ title: '核对情绪转折', detail: '规则尚未识别到两个可比较的情绪峰。可以检查原文中是否有一个具体动作让人物的情绪发生转折。', segmentId: peak?.id ?? null });
  } else {
    recommendations.push({ title: '把高情绪段落变成动作', detail: '先从原文中规则标出的高强度段落复核。试改时让人物的情绪变化落实到一个可见动作或一段对质。', segmentId: peak.id });
  }

  if (slow && metrics.hooksPerThousand < benchmarks.hooksPerThousand) {
    recommendations.push({ title: '复核缺少节奏标记的段落', detail: '该段在未标出冲突、反转或悬念的段落里最长。读稿时检查它是否提供不可省略的新信息或行动。', segmentId: slow.id });
  }

  const speech = segments.reduce((highest, part) => part.spoken > highest.spoken ? part : highest, segments[0]);
  recommendations.push({
    title: '检查对白的推进作用',
    detail: metrics.dialoguePercent === 0
      ? '规则尚未从常见对白格式识别到对白。试改时检查这段人物意图能否通过可听见的对白或可见动作呈现。'
      : `可识别对白约占分析范围 ${metrics.dialoguePercent}%。试改时复核这段对白是否推动行动、暴露信息或改变关系。`,
    segmentId: (metrics.dialoguePercent ? speech : slow ?? segments[0])?.id ?? null,
  });
  const motive = segments.find(part => /以为|心里清楚|心里知道|心想|我知道|我明白|我只想|我以为|他以为|她以为|暗自|假装|装作/u.test(part.text));
  if (motive) {
    recommendations.push({
      title: '把只有读者知道的动机拍出来',
      detail: '对照《千金谋》的原著《锁金宫》：旁人把送饭当作爱意，女主自己盘算的是报偿。试着去掉这段心理说明，圈出角色做的动作，再补一个能让观众看出真实意图的细节。',
      segmentId: motive.id,
    });
  }
  return recommendations;
}

export function analyzeStory(text, { includeEvidence = false, referenceGenre = null } = {}) {
  const total = characterCount(text);
  const genre = referenceGenre ?? detectGenre(text);
  const { benchmarks } = genres.find(({ id }) => id === genre.id);
  const segments = [];
  const speech = dialogueSpans(text);
  let speechIndex = 0;
  let offset = 0;
  let conflict = null;
  let firstConflictPosition = null;

  for (const part of splitStory(text)) {
    const id = `segment-${segments.length + 1}`;
    const hooks = segmentHooks(part.text);
    const count = characterCount(part.text);
    const end = part.start + part.text.length;
    let spoken = 0;
    while (speechIndex < speech.length && speech[speechIndex].end <= part.start) speechIndex++;
    for (let index = speechIndex; index < speech.length && speech[index].start < end; index++) {
      const range = speech[index];
      spoken += characterCount(text.slice(Math.max(range.start, part.start), Math.min(range.end, end)));
    }
    const segment = {
      id, ...part, ...segmentEmotion(part.text, hooks.length),
      hooks: hooks.map(({ type, label }) => ({ type, label })),
      middle: (offset + count / 2) / total * 100,
      count, spoken,
    };
    if (includeEvidence) segment.hookPositions = hooks.map(hook => ({ ...hook, start: part.start + hook.offset }));
    const first = hooks.find((hook) => hook.type === 'conflict');
    if (first && !conflict) {
      conflict = segment;
      firstConflictPosition = round((offset + characterCount(part.text.slice(0, first.offset))) / total * 100);
    }
    segments.push(segment);
    offset += count;
  }

  const widest = widestPeakInterval(segments);
  const hookCount = segments.reduce((totalHooks, part) => totalHooks + part.hooks.length, 0);
  const spoken = segments.reduce((totalSpoken, part) => totalSpoken + part.spoken, 0);
  const metrics = {
    characterCount: total,
    hookCount,
    hooksPerThousand: total ? round(hookCount * 1000 / total) : 0,
    dialoguePercent: total ? round(spoken * 100 / total) : 0,
    firstConflictPosition,
    peakGap: widest ? round(widest.gap) : null,
  };
  const expressive = segments.filter((part) => part.intensity >= 0.42).length;
  const emotionRhythm = 0.40 * clamp(expressive / 3) + (widest ? 0.60 * clamp(benchmarks.peakGap / widest.gap) : 0);
  const score = scoreDraft(metrics, benchmarks, segments, emotionRhythm);
  const opening = firstConflictPosition === null ? '尚未标出明确冲突' : `首个冲突线索位于全文约 ${firstConflictPosition}% 处`;
  const summary = `规则识别出 ${hookCount} 处节奏线索，${opening}。评分供短剧读稿初筛。`;

  const report = {
    genre, modelVersion, summary, score: score.total,
    metrics, benchmarks: { ...benchmarks },
    segments: segments.map(({ id, text: source, start, emotion, intensity, hooks }) => ({ id, text: source, start, emotion, intensity, hooks })),
    recommendations: segments.length ? draftRecommendations(segments, metrics, benchmarks, conflict, widest) : [],
  };
  if (includeEvidence) {
    report.dimensions = score.dimensions;
    report.hookPositions = segments.flatMap(part => part.hookPositions);
  }
  return report;
}
