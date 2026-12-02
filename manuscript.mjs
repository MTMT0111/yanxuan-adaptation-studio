import { analyzeStory, characterCount } from './analysis.mjs';

const rangeLength = 6_000;
const chapterScoreMinimum = 300;
const chapterLimit = 2_000;
const ordinal = '[0-9０-９零〇一二两兩三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾仟]+';
const indexedHeading = new RegExp(`^第[ \\t　]*${ordinal}[ \\t　]*([章节卷集幕场部篇])(.*)$`, 'u');
const sceneHeading = new RegExp(`^(?:场景[ \\t　]*${ordinal}|幕[ \\t　]*${ordinal}|场[ \\t　]*${ordinal}|[0-9０-９]{1,3}[-–][0-9０-９]{1,3})(.*)$`, 'u');
const episodeScene = /^[0-9０-９]{1,3}[-–][0-9０-９]{1,3}/u;
const locationHeading = /^(?:(?:INT\.?\/EXT|EXT\.?\/INT|I\/E|INT|EXT)\.[ \t]+\S|(?:场景|场次)[：:]\s*\S|(?:内景|外景)[\s：:·-]+\S|(?:白天|夜晚|日|夜|凌晨|黄昏)[\s/／·-]*(?:内|外)[\s：:·/-]+\S)/iu;
const bareNumber = new RegExp(`^([0-9０-９]{1,4}|[一二两兩三四五六七八九十百零〇]{1,6})$`, 'u');
const titledNumber = new RegExp(`^(?:([0-9０-９]{1,4}|[一二两兩三四五六七八九十百零〇]{1,6})[.．、：:]\\s*(.+)|[（(](${ordinal})[）)]\\s*(.*))$`, 'u');
const specialHeading = /^(序章|序言|楔子|前言|引言|引子|开场|终章|尾声|后记|番外)(.*)$/u;
const sentenceBoundary = /[。！？!?；;\r\n]/u;
const plotAction = /走进|走出|走到|回到|离开|转身|起身|站起|坐下|拿起|夺走|掏出|带走|抓住|放下|推开|拉开|打开|关上|撕开|交给|藏起|送进|送来|签字|拒绝|同意|承认|追问|决定|赶去|逃出|跑向|冲进|拦下|喊来|报警|传来|接到|揭开|拆开|\b(?:takes?|grabs?|leaves?|opens?|sends?|calls?|runs?|finds?|enters?|walks?|reveals?|returns?)\b/iu;
const plotInformation = /才知|才看清|发现|认出|查出|认定|查到|得到消息|真相|结果是|原来|竟然|目击|证据|留了|不见了|失踪|信里|短信|清单|录音|被删|秘密|承诺|(?:有人|被人)[^，。！？]{0,6}(?:擦|碰|动|换|翻|打开)过|\b(?:discovers?|learns?|realiz(?:e|es)|a note|a clue|a message)\b/iu;
const documentaryClue = /(?:才|终于)(?:想起|看见|明白)|(?:记录|账本|日志|名单|票据|证词).{0,10}(?:对齐|吻合|对不上|缺|慢|快)|(?:镜中|屏幕上|玻璃上|倒影里).{0,8}(?:出现|映出|照出)|(?:只有|唯独).{1,18}(?:没有|空着|干净|少了|不同)|(?:停过|漏掉|少了).{0,4}(?:分钟|小时|一页)/u;
const plotZones = ['开端', '推进', '章末'];

export class ManuscriptStructureError extends Error {
  constructor() {
    super('识别出的章节超过 2,000 个。请按卷、集或章分批分析。');
    this.name = 'ManuscriptStructureError';
    this.status = 422;
    this.code = 'TOO_MANY_CHAPTERS';
  }
}

function titleTail(value) {
  if (!value) return true;
  if (/[。！？!?；;，,]/u.test(value) || value.length > 60) return false;
  if (/^[\s:：、.．—–·\-]/u.test(value)) return true;
  return !/^(?:的|里|中|写|就是|是|为|还|开始|结束)/u.test(value) && value.length <= 28;
}

function findHeadings(text) {
  const lines = Array.from(text.matchAll(/[^\r\n]+/gu), match => ({
    value: match[0].trim(), start: match.index, end: match.index + match[0].length,
  })).filter(line => line.value);
  const explicit = [];
  const markdown = [];
  const numbered = [];

  for (const [index, line] of lines.entries()) {
    if (line.value.length > 80) continue;
    const styled = /^(#{1,6})[ \t]+(.+?)\s*#*$/u.exec(line.value);
    const title = (styled?.[2] ?? line.value).trim();
    if (!title) continue;
    const heading = { title, start: line.start, bodyStart: line.end };
    const structural = indexedHeading.exec(title);
    if (structural && titleTail(structural[2])) {
      const mark = structural[1];
      explicit.push({ ...heading, kind: mark === '集' ? 'episode' : /[幕场]/u.test(mark) ? 'scene' : 'chapter' });
      continue;
    }
    const special = specialHeading.exec(title);
    if (special && titleTail(special[2])) {
      explicit.push({ ...heading, kind: /^(序|楔|前|引|开)/u.test(special[1]) ? 'prologue' : 'section' });
      continue;
    }
    const scene = sceneHeading.exec(title);
    if (locationHeading.test(title) || (scene && titleTail(scene[1]) && (!episodeScene.test(title) || /\S/u.test(scene[1])))) {
      explicit.push({ ...heading, kind: 'scene' });
      continue;
    }
    if (styled) {
      markdown.push({ ...heading, kind: 'section', level: styled[1].length });
      continue;
    }
    const number = titledNumber.exec(title);
    const bare = bareNumber.exec(title);
    if (number && titleTail(number[2] ?? number[4])) {
      numbered.push({ ...heading, kind: 'section', style: number[3] ? 'bracketed' : 'numbered' });
    } else if (bare) {
      const previous = lines[index - 1];
      const next = lines[index + 1];
      const before = previous ? text.slice(previous.end, line.start) : '';
      const after = next ? text.slice(line.end, next.start) : '';
      const blankBefore = !previous || (before.match(/\r\n?|\n/gu)?.length ?? 0) >= 2;
      const blankAfter = !next || (after.match(/\r\n?|\n/gu)?.length ?? 0) >= 2;
      if (blankBefore && blankAfter) {
        numbered.push({ ...heading, kind: 'section', style: 'bare' });
      }
    }
  }

  if (explicit.some(heading => heading.kind === 'chapter' || heading.kind === 'episode')) {
    return explicit.filter(heading => heading.kind !== 'scene');
  }
  if (explicit.some(heading => heading.kind === 'scene')) return explicit;

  let sectionHeadings = [];
  if (markdown.length) {
    // A lone top-level heading ahead of lower levels is the document title.
    const first = markdown[0];
    const candidates = markdown.length > 1 && first.start === lines[0]?.start
      && markdown.slice(1).every(heading => heading.level > first.level) ? markdown.slice(1) : markdown;
    const level = candidates.reduce((minimum, heading) => Math.min(minimum, heading.level), 6);
    sectionHeadings = candidates.filter(heading => heading.level === level);
  } else {
    // Bare numbers also occur in dialogue, so require a recurring heading style.
    const counts = new Map();
    for (const { style } of numbered) counts.set(style, (counts.get(style) ?? 0) + 1);
    sectionHeadings = numbered.filter(({ style }) => counts.get(style) >= 2);
  }
  return [...explicit, ...sectionHeadings].sort((left, right) => left.start - right.start);
}

function safeBoundary(text, index) {
  const before = text.charCodeAt(index - 1);
  const after = text.charCodeAt(index);
  return (before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff)
    || (before === 13 && after === 10) ? index - 1 : index;
}

function fallbackRanges(text) {
  const ranges = [];
  let start = 0;
  while (start < text.length) {
    let end = text.length;
    if (text.length - start > rangeLength * 1.3) {
      const minimum = start + Math.round(rangeLength * 0.7);
      const window = text.slice(minimum, start + rangeLength);
      const boundaries = [...window.matchAll(/(?:\r\n|\r|\n)+|[。！？!?；;]+/gu)];
      const last = boundaries.findLast(mark => /[\r\n]/u.test(mark[0])) ?? boundaries.at(-1);
      end = safeBoundary(text, last ? minimum + last.index + last[0].length : start + rangeLength);
    }
    ranges.push({ start, end, bodyStart: start, title: `分段 ${ranges.length + 1}`, kind: 'range' });
    start = end;
  }
  return ranges;
}

function manuscriptRanges(text) {
  const headings = findHeadings(text);
  if (!headings.length) return fallbackRanges(text);
  const starts = headings.map((heading, index) => ({ ...heading, end: headings[index + 1]?.start ?? text.length }));
  const first = starts[0];
  if (first.start && text.slice(0, first.start).trim()) {
    starts.unshift({ start: 0, end: first.start, bodyStart: 0, title: '标题前原文', kind: 'prologue' });
  } else {
    first.start = 0;
  }
  return starts;
}

function snippet(text, start, end) {
  const value = text.slice(start, end);
  const leading = value.length - value.trimStart().length;
  const trailing = value.trimEnd().length;
  return { start: start + leading, end: start + Math.max(leading, trailing) };
}

function eventSpan(text, center) {
  let start = center;
  let end = center;
  while (start > Math.max(0, center - 50) && !sentenceBoundary.test(text[start - 1])) start--;
  while (end < Math.min(text.length, center + 70) && !sentenceBoundary.test(text[end])) end++;
  if (/[。！？!?；;]/u.test(text.charAt(end))) end++;
  return snippet(text, safeBoundary(text, start), safeBoundary(text, end));
}

function plotEvents(text, offset, hooks) {
  const first = text.length - text.trimStart().length;
  const last = text.trimEnd().length;
  if (first >= last) return [];

  const candidates = [];
  let hookIndex = 0;
  for (const sentence of text.matchAll(/[^。！？!?；;\r\n]+[。！？!?；;]*/gu)) {
    if (sentence[0].trim().length < 5) continue;
    const start = sentence.index;
    const end = start + sentence[0].length;
    while (hookIndex < hooks.length && hooks[hookIndex].start < start) hookIndex++;
    let strongest;
    for (let index = hookIndex; index < hooks.length && hooks[index].start < end; index++) {
      const hook = hooks[index];
      if (!strongest || hook.type === 'reversal' || (strongest.type === 'suspense' && hook.type === 'conflict')) strongest = hook;
    }

    const action = plotAction.exec(sentence[0]);
    const information = plotInformation.exec(sentence[0]) ?? documentaryClue.exec(sentence[0]);
    if (!strongest && !action && !information) continue;

    const center = strongest?.start ?? start + Math.min(action?.index ?? Infinity, information?.index ?? Infinity);
    const position = ((end - start <= 120 ? (start + end) / 2 : center) - first) / (last - first);
    const zone = Math.min(2, Math.max(0, Math.floor(position * 3)));
    const distance = Math.abs(position - (zone + 0.5) / 3);
    const hookWeight = strongest ? { reversal: 5, conflict: 3, suspense: 2 }[strongest.type] : 0;
    const score = Number(Boolean(action)) * 2 + Number(Boolean(information)) * 3 + hookWeight - distance;
    const span = eventSpan(text, center);
    const excerpt = text.slice(span.start, span.end);
    if (excerpt) candidates.push({ zone, score, excerpt, span, hook: strongest?.label });
  }

  const selected = [];
  const seen = new Set();
  const ranked = candidates.sort((left, right) => right.score - left.score || left.span.start - right.span.start);
  for (const candidate of ranked) {
    const { zone, excerpt, span, hook } = candidate;
    const identity = excerpt.replace(/\s/gu, '');
    if (selected[zone] || seen.has(identity)) continue;
    selected[zone] = {
      label: hook ? `${plotZones[zone]} · ${hook}` : plotZones[zone],
      text: excerpt,
      start: offset + span.start,
      end: offset + span.end,
    };
    seen.add(identity);
  }
  return selected.filter(Boolean);
}

function addSourceOffsets(recommendations, segments, offset, range, keepSegmentId = false) {
  const byId = new Map(segments.map(part => [part.id, part]));
  return recommendations.map(({ segmentId, ...recommendation }) => {
    const segment = byId.get(segmentId);
    const start = segment ? offset + segment.start : range.start;
    const end = segment ? offset + segment.start + safeBoundary(segment.text, Math.min(180, segment.text.length)) : range.end;
    const detail = keepSegmentId ? recommendation.detail : recommendation.detail.replaceAll('全文', '本章');
    return { ...recommendation, detail, ...(keepSegmentId ? { segmentId } : {}), start, end };
  });
}

function analyzeRange(text, range, index, referenceGenre) {
  const { start, end, bodyStart, title, kind } = range;
  const source = text.slice(bodyStart, end);
  const report = analyzeStory(source, { includeEvidence: true, referenceGenre });
  const enoughLength = report.metrics.characterCount >= chapterScoreMinimum;
  const enoughEvidence = enoughLength && report.segments.length >= 2
    && (report.metrics.hookCount > 0 || report.segments.some(part => part.intensity >= 0.42));
  const plot = plotEvents(source, bodyStart, report.hookPositions);
  const plotNotice = plot.length < 3 ? '部分位置缺少可定位的动作、信息或节奏线索。' : null;
  const recommendations = enoughEvidence
    ? addSourceOffsets(report.recommendations, report.segments, bodyStart, range)
    : [{
      title: enoughLength ? '人工复核本章' : '补齐本章再评估',
      detail: enoughLength
        ? '本章篇幅已达到门槛，规则尚无足够线索给分。复核环境变化、沉默和道具细节是否改变人物掌握的信息或下一步行动。'
        : '正文不足 300 个非空白字符，可与相邻内容合并读稿后复核。',
      start: plot.at(-1)?.start ?? start,
      end: plot.at(-1)?.end ?? bodyStart + safeBoundary(source, Math.min(180, source.length)),
    }];
  return {
    id: `chapter-${index + 1}`, title, start, bodyStart, end, characterCount: characterCount(text.slice(start, end)), kind,
    score: enoughEvidence ? report.score : null,
    dimensions: report.dimensions.map(dimension => enoughEvidence ? dimension : { ...dimension, score: null }),
    plot, plotNotice,
    recommendations,
  };
}

export function analyzeManuscript(text) {
  const ranges = manuscriptRanges(text);
  if (ranges.length > chapterLimit) throw new ManuscriptStructureError();
  const report = analyzeStory(text);
  return {
    ...report,
    recommendations: addSourceOffsets(report.recommendations, report.segments, 0, { start: 0, end: text.length }, true),
    chapters: ranges.map((range, index) => analyzeRange(text, range, index, report.genre)),
  };
}
