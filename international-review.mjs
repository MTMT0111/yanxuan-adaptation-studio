import { GUIDE_OPTIONS, splitGuideHash } from './guide-state.mjs';
import { channelProfiles } from './platform-playbook-data.mjs';

export const markets = {
  'en-US': ['美国 · 英语', 'United States · English'],
  'en-GB': ['英国 · 英语', 'United Kingdom · English'],
};
export const marketReadbacks = {
  'en-US':'Ask a US English reader to flag ambiguous dates, units and institutional terms. Read the revised line aloud and record which details need an on-screen cue.',
  'en-GB':'Ask a UK English reader to flag imported US wording and unfamiliar roles. Check whether the revised British English dialogue preserves the original relationship and timing.',
};

const pilotMarketIds = {us:'en-US',uk:'en-GB'};

export function platformPilotFromHash(hash) {
  const {route,params} = splitGuideHash(hash);
  if (route !== 'cooperation' || ['market','channel','route'].some(key => params.getAll(key).length !== 1)) return null;
  const marketId = params.get('market');
  const channel = params.get('channel');
  if (!Object.hasOwn(pilotMarketIds,marketId) || !Object.hasOwn(channelProfiles,channel) || params.get('route') !== 'development') return null;
  return {market:pilotMarketIds[marketId],channel,route:'development'};
}

function validPlatformPilot(pilot,market) {
  return pilot && typeof pilot === 'object' && !Array.isArray(pilot) && Object.keys(pilot).length === 3
    && pilot.market === market && typeof pilot.channel === 'string' && Object.hasOwn(channelProfiles,pilot.channel)
    && pilot.route === 'development';
}

function platformPilotLines(pilot,market) {
  if (!validPlatformPilot(pilot,market)) return [];
  const {name,test,signals,docs} = channelProfiles[pilot.channel];
  const source = docs[0];
  return ['', 'Discovery pilot · ' + name + ' · Source adaptation',
    'Status · Proposed test, subject to the current editorial decision. Audience response and publishing rights are pending verification.',
    'Baseline · Use the same localization approved in the target-language reader test for both edits.',
    'Platform test · ' + test[1], 'Measures · ' + signals[0][1],
    'Caption check · Confirm readability in the intended framing on a mobile screen, including with audio muted.',
    'Platform reference · ' + source.label[1] + ' · ' + source.url];
}

// The observations are editorial tests. Their status describes the evidence available for this scene.
export const dimensions = [
  {id:'story', label:['场景与钩子','Scene and hook'], test:['请目标市场试读者复述主角的选择、代价，以及看完还想知道什么。','Ask a target-market reader to name the choice, its cost and the question that carries into the next scene.']},
  {id:'culture', label:['跨文化理解','Cultural context'], test:['标出依赖称谓、制度或习俗的转折。请陌生读者复述改写前后的因果。','Identify a turn that depends on a custom, institution or form of address. Ask an unfamiliar reader to explain the cause before and after localization.']},
  {id:'language', label:['台词与字幕','Dialogue and subtitles'], test:['给关键台词做双语对照；用试读或带时码的字幕检查含义、语气和阅读时间。','Compare a key line in both languages. Check meaning, register and reading time in a table read or timed subtitle pass.']},
  {id:'production', label:['制作可行性','Production feasibility'], test:['按所选形式列出本场的人物、场地、道具或生成镜头，标记需要试拍或询价的一项。','List this scene’s cast, locations, props or generated shots for the chosen format. Identify one item to rehearse, test or quote.']},
  {id:'audience', label:['受众与对照作品','Audience and comparables'], test:['记录一个可定位的同类场景及其不同之处；用目标市场试读反馈核对受众假设。','Cite a comparable scene, explain one difference and check the audience hypothesis with a target-market reader.']},
  {id:'rights', label:['地区与使用范围','Territory and usage'], test:['核对权利人记录中的地区、语言、媒介、用途和接收方，逐项列出尚待确认的范围。','Check territory, language, medium, purpose and recipient against the rights holder’s record. List the open items.']},
];
export const statuses = {
  pending:['待核实','Open'],
  supported:['有依据','Supported by editorial evidence'],
  revise:['需调整','Revision needed'],
};
export const anchors = {
  story:['读者能指出一个有后果的选择和一个尚未解决的问题。','The reader names a consequential choice and one unresolved question.'],
  culture:['读者能在没有编辑提示时说明转折为何成立。','The reader can explain the turn without an editor’s prompt.'],
  language:['一次试读后，读者能复述关键台词中的承诺、要求或暗示。','After one pass, the reader can restate a key promise, request or implication.'],
  production:['制作人员能从清单定位一次可执行的测试，并说出测试所需资源。','The producer can identify one executable test and the resources it needs.'],
  audience:['评审能找回对照片段，并区分作品观察和目标观众自己的反馈。','A reviewer can locate the comparison and distinguish observed features from target readers’ feedback.'],
  rights:['接收方能依据记录说清哪种用途已确认、哪种仍需授权。','The recipient can identify the permitted use and the unresolved rights from the record.'],
};
export const decisions = {
  pilot:['Pilot the selected scene','Review the scene-level test and estimate production effort before committing to further development.'],
  hold:['Hold development','Keep development on hold. Revisit only when the editor or rights holder reopens the decision.'],
  revise:['Revise and review','Return the open questions to the editor and request a revised scene assessment.'],
  'other-chapter':['Review the selected chapter','Review this chapter against the editor’s supporting chapter before proposing a pilot.'],
  unreviewed:['Editorial review pending','Request a documented editorial decision on the selected chapter.'],
};
export const formats = {
  'AIGC 竖屏短剧':'AI-assisted vertical drama',
  '真人竖屏短剧':'Live-action vertical drama',
  '二维动画短剧':'2D animated short drama',
  '剧集试播场':'Series pilot scene',
  '电影或短片概念场':'Film or short-film concept scene',
};
export function emptyReview() {
  return {logline:'', rationale:'', localization:'', checks:{}};
}
export function sceneKey(context, market, brief) {
  const parts = [context.chapter.id, context.range.start, context.range.end, context.format, context.buyer, market];
  if (brief) parts.push(brief.id,brief.revision);
  return JSON.stringify(parts);
}
const within = (value, max) => typeof value === 'string' && value.length <= max;
const briefFields = ['id','revision','buyer','market','format','genre','audience','constraints','requireUnadapted'];
export const requestGenres = Object.fromEntries(Object.entries(GUIDE_OPTIONS.genre).filter(([key])=>key!=='any').map(([,pair])=>pair));
export const requestedGenres = brief => brief.genres?.length ? brief.genres : brief.genre==='any' ? [] : [brief.genre];
export function proposalRequirements(brief) {
  if (!brief || !within(brief.id,100) || !brief.id.trim() || !Number.isSafeInteger(brief.revision) || brief.revision < 1
    || !within(brief.buyer,100) || !brief.buyer.trim() || brief.buyer !== brief.buyer.trim()
    || !Object.hasOwn(markets,brief.market) || !Object.hasOwn(formats,brief.format)
    || (brief.genre !== 'any' && !Object.hasOwn(requestGenres,brief.genre)) || typeof brief.requireUnadapted !== 'boolean'
    || !within(brief.audience,400) || !within(brief.constraints,400)) return null;
  const {genres} = brief;
  if (genres !== undefined && (brief.genre !== 'any' || !Array.isArray(genres) || genres.length < 2
    || genres.length > Object.keys(requestGenres).length || new Set(genres).size !== genres.length
    || !Array.from(genres).every(genre => Object.hasOwn(requestGenres,genre)))) return null;
  const requirements = Object.fromEntries(briefFields.map(field => [field,brief[field]]));
  if (genres) requirements.genres = [...genres];
  return requirements;
}
export function validSnapshot(data, chapters) {
  if (data === undefined) return true;
  if (data?.version !== 1 || !Object.hasOwn(markets,data.market) || !Array.isArray(data.records)) return false;
  const knownChapters = new Map(chapters.map(c => [c.id,c]));
  const keys = new Set();
  return data.records.every(pair => {
    if (!Array.isArray(pair) || pair.length !== 2) return false;
    const [key,review] = pair;
    if (typeof key !== 'string' || keys.has(key)) return false;
    keys.add(key);
    let parts;
    try { parts = JSON.parse(key); } catch { return false; }
    if (!Array.isArray(parts) || ![6,8].includes(parts.length) || !review || typeof review !== 'object' || Array.isArray(review)) return false;
    const [id,start,end,format,buyer,market,briefId,revision] = parts;
    if (parts.length === 8) {
      const brief = proposalRequirements(review.brief);
      if (!brief || Object.keys(review.brief).length !== Object.keys(brief).length || brief.market !== market || brief.buyer !== buyer
        || brief.format !== format || brief.id !== briefId || brief.revision !== revision) return false;
    } else if (review.brief !== undefined) return false;
    const chapter = knownChapters.get(id);
    return key === JSON.stringify(parts) && chapter
      && Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= chapter.start && end <= chapter.end && end > start
      && Object.hasOwn(markets,market) && Object.hasOwn(formats,format) && within(buyer,100)
      && (review.platformPilot === undefined || validPlatformPilot(review.platformPilot,market))
      && review && ['logline','rationale','localization'].every(field => within(review[field],800))
      && review.checks && typeof review.checks === 'object' && !Array.isArray(review.checks)
      && Object.entries(review.checks).every(([id,row]) => dimensions.some(d => d.id === id)
        && row && Object.hasOwn(statuses,row.status) && within(row.note,480)
        && (row.include === undefined || typeof row.include === 'boolean'));
  });
}
export function observedStatus(row) {
  if (!row || !Object.hasOwn(statuses,row.status) || !row.note.trim()) return 'pending';
  return row.status;
}
export function shareable(context) {
  return context.rights === true && Boolean(context.buyer?.trim()) && context.material === 'buyer';
}
function locationLabel({chapter, range, sourceText}) {
  const start = range.start;
  const end = range.end;
  let paragraph = '';
  if (typeof sourceText === 'string') {
    const lines = sourceText.slice(chapter.start,chapter.end).matchAll(/[^\r\n]+/gu);
    let index = 0;
    const covered = [];
    for (const line of lines) {
      if (!line[0].trim()) continue;
      index++;
      const offset = chapter.start + line.index;
      if (offset >= end) break;
      if (offset + line[0].length > start) covered.push(index);
    }
    if (covered.length) paragraph = '; nonempty paragraph ' + covered[0] + (covered.length > 1 ? '–' + covered.at(-1) : '') + ' (including heading)';
  }
  return chapter.id + paragraph + '; manuscript UTF-16 offsets [' + start + ', ' + end + ')';
}
export function buildInternationalBrief(context, market, review) {
  const decision = decisions[context.decision] || decisions.unreviewed;
  const allowed = shareable(context);
  const output = [
    'International acquisition brief', '',
    'Original title · ' + context.title,
    'Reader · ' + (context.buyer || 'Internal review'),
    'Target market · ' + markets[market][1],
    'Proposed format · ' + (formats[context.format] || 'To be determined'),
    'Source chapter (original title) · ' + context.chapter.title,
    'Source locator · ' + locationLabel(context),
    '', 'Editorial decision · ' + decision[0],
    'Next step · ' + decision[1],
    'Target-reader check · ' + marketReadbacks[market],
  ];
  output.push(...platformPilotLines(review.platformPilot,market));
  if (allowed) {
    output.push('', 'English pitch', review.logline.trim() || 'English logline pending editorial input.',
      'Editorial rationale · ' + (review.rationale.trim() || 'English rationale pending editorial input.'),
      'Localization approach · ' + (review.localization.trim() || 'English localization note pending editorial input.'));
    const excerpt = Array.from(context.quote || '');
    if (excerpt.length) {
      const displayed = !context.adoptedPassage && excerpt.length > 180 ? excerpt.slice(0,180).join('') + '…' : context.quote;
      output.push('', 'Source excerpt (original language)', displayed);
    }
  } else {
    output.push('', 'Sharing scope · Internal review. The source passage and editorial pitch are withheld pending clearance for the named recipient.');
  }
  output.push('', 'Review evidence');
  for (const dimension of dimensions) {
    const status = observedStatus(review.checks[dimension.id]);
    output.push('• ' + dimension.label[1] + ' · ' + statuses[status][1]);
    const observation = review.checks[dimension.id];
    if (allowed && observation?.include === true && observation.note.trim()) {
      output.push('  Editor note (original language) · ' + observation.note.trim());
    }
    if (status !== 'supported') output.push('  Review task · ' + dimension.test[1]);
  }
  output.push('', allowed ? 'Sharing scope · Passage and editorial summary cleared for this recipient. Territorial adaptation and distribution rights require separate confirmation.' : 'Confirm the intended territory, medium and use with the rights holder.');
  return output.join('\n');
}
export function buildLocalizationTask(context,market,review) {
  const open = dimensions.filter(d => observedStatus(review.checks[d.id]) !== 'supported');
  return [
    'Scene localization assignment', 'Target readership · ' + markets[market][1],
    'Format · ' + (formats[context.format] || 'Pending'), 'Internal source locator · ' + locationLabel(context),
    'Editorial decision · ' + (decisions[context.decision] || decisions.unreviewed)[0],
    '', 'Use the excerpt and editorial rationale supplied separately by the editor. If they are missing, request them before drafting.',
    'Draft a one-sentence English logline, one cultural adaptation note (what to retain and why), and one target-reader test. Preserve the current editorial decision; a hold or revision remains in effect.',
    marketReadbacks[market],
    'Cite the passage supporting each suggestion. Mark assumptions and leave missing rights, metrics and audience evidence open.',
    ...platformPilotLines(review.platformPilot,market),
    '', 'Checks still open', ...open.map(d => '• ' + d.label[1] + ' · ' + d.test[1]),
    ...(open.length ? [] : ['All checks have editorial evidence. Verify the source before drafting.']),
  ].join('\n');
}
