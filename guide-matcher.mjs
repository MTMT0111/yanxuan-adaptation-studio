import { GUIDE_OPTIONS, normalizeGuideState } from './guide-state.mjs';

const groups = {
  open: ['开放洽谈来稿', 'Submissions open to inquiries'],
  reference: ['参考对标剧目', 'Reference titles'],
  scouts: ['目标平台拉片', 'Scene studies by platform'],
  methods: ['改编实操方法', 'Adaptation methods'],
  skills: ['制作 Skill', 'Production skills'],
  learning: ['学习与试评', 'Learning and review practice'],
};
const detailLabels = {
  conflict: ['场次冲突', 'Scene conflict'],
  scene: ['场次或试拍处理', 'Scene or pilot treatment'],
  limit: ['制作条件与待核项', 'Production considerations and open questions'],
  evidence: ['现有依据', 'Available evidence'],
};
const genres = {
  古装:'costume', 悬疑:'suspense', 逆袭:'comeback', 甜宠:'romance', 现实:'reality', 奇幻:'fantasy', 家庭:'family', 其他:'other',
};
const formats = {
  真人竖屏短剧:'live-short', 'AIGC 竖屏短剧':'aigc-short', '动画 / 漫剧':'animation',
  已播漫剧:'animation', 漫剧:'animation', 影视短片:'short-film', 长篇剧集:'film-series',
};
const marketTags = { 红果:'hongguo', 红果短剧:'hongguo', 抖音:'douyin', 爱奇艺:'longform', 优酷:'longform', 腾讯:'longform', 腾讯视频:'longform' };
const platformNames = { 红果:'Hongguo', 红果短剧:'Hongguo', 抖音:'Douyin', 爱奇艺:'iQIYI', 优酷:'Youku', 腾讯视频:'Tencent Video',
  番茄小说:'Fanqie Novel', 哔哩哔哩:'Bilibili', 阅文短剧:'Yuewen Short Drama' };
const marketsByHost = {
  'hongguoduanju.com':'hongguo', 'douyin.com':'douyin', 'iqiyi.com':'longform', 'youku.com':'longform', 'v.qq.com':'longform',
};
const safeId = /^[a-z0-9][a-z0-9-]*$/;
const asList = value => Array.isArray(value) ? value : [];
const unique = values => [...new Set(values.filter(Boolean))];
const localized = (zh, en = zh) => [zh, en];
const field = (key, zh, en) => zh ? {label:detailLabels[key], value:localized(zh, en)} : null;
const details = (...items) => items.filter(Boolean);
const option = (field, value) => GUIDE_OPTIONS[field][value];
const issueLink = /^https:\/\/github\.com\/MTMT0111\/yanxuan-adaptation-studio\/issues\/([1-9]\d*)#new_comment_field$/;

// These are available small-scale pilot setups, independent of a whole production's budget.
const compactPilot = {
  'scorpion-house': ['试拍可围绕爬宠缸门组织两个角色的动作。','The pilot can stage two performers’ actions around the reptile enclosure door.'],
  'spring-for-ayu': ['试拍建议在同一扇门前复用固定机位。','The pilot suggests reusing one locked camera position at a single doorway.'],
  'kong-yiji': ['试评可在同一柜台比较两次付钱的动作。','The exercise compares two payments at the same counter.'],
};
// Supplement the shelf's narrower fields with documented frames and research tags.
const shelfEvidence = {
  'lock-gold-palace': {format:'live-short'},
  'sumeimei-shop': {format:'live-short'},
  biscuit: {format:'animation'},
  'spring-for-ayu': {markets:['hongguo','douyin']},
  'consorts-diary': {markets:['longform'],yanxuan:true},
  'author-of-fate': {yanxuan:true},
};
const workEvidence = {
  'case-jieningan': {book:'consorts-diary', genre:'costume'},
  'case-red-march-store': {book:'sumeimei-shop', format:'live-short'},
  'case-summer-rose': {title:'《盛夏芬德拉》 · A denial and a glove', note:['媒体描述祠堂戏用纸上的名字和男主留下的手套表现女主的情意。','A news report describes how a name on paper and a glove convey the heroine’s feelings in the ancestral hall.'], limit:'The corresponding source passage and screen timecode are unavailable. Whether the adaptation added the glove remains open.'},
  'case-sichuan-family': {title:'《家里家外》 · A sibling argument in a blended family', note:['父亲想按长幼处理姐弟争执，母亲坚持先弄清谁做错了。','The father wants to settle the argument by seniority. The mother insists on finding out who was at fault.'], limit:'The director described medium shots as a series-wide practice. The report leaves the shot sizes in this particular argument unverified.'},
  'case-peach-blossom': {title:'《桃花马上请长缨》 · A prop that marks a change of identity', note:['女主重新拿起桃花枪，动作连起婚前与婚后的身份。','The heroine takes up her spear again, connecting her identities before and after marriage.'], limit:'The sources establish the plot and adaptation. The dialogue, camera position and episode are unverified.'},
  'case-spring-jade': {book:'spring-for-ayu', genre:'family', format:'animation'},
  'case-sanxingdui-future': {title:'《三星堆：未来启示录》 · Continuity tests', note:['创作访谈记录人物外观、画面衔接和动作控制问题。','The production interview documents issues with character appearance, continuity and motion.'], limit:'The editorial experiment builds on those production challenges. The creators’ actual prompts remain unavailable.'},
  'case-shortmax-japan': {format:'live-short', title:'A Japanese live-action remake on ShortMax', note:['已上线的日语竖屏重拍用上下级与夫妻双重关系组织误会。','The released Japanese vertical remake builds its misunderstanding around office rank and marriage.']},
  'case-forbidden-alpha': {title:'Fated to My Forbidden Alpha', note:['ReelShort 剧集页可核对女主在配对安排前的选择。','The ReelShort listing documents the protagonist’s choice about her assigned mate.']},
};
const methodCopy = {
  'method-narrator': ['决定谁先知道秘密','Decide who learns the secret first','并读两版开场，标出观众第一次确定秘密的台词或画面。','Compare two openings and mark the first line or shot where the viewer learns the secret.'],
  'method-chapter-to-scenes': ['把一章拆成能取舍的几场戏','Break a chapter into scenes you can evaluate','按人物目标、地点或谈判条件改变划场，再检查删场后下一场是否成立。','Mark changes of goal, location or bargaining terms, then check whether removing a scene breaks the next one.'],
  'method-interiority': ['把内心话变成演员做得出的选择','Make an internal decision playable','优先用原文已有道具，把决定和代价写成动作，请初读者复述。','Use a prop from the source, then ask first-time readers to identify the decision and its cost from the action.'],
  'method-episode-cut': ['为集尾找到下一集接得住的悬念','Find an episode ending the next episode can answer','对照相邻两章，核对观众的问题是否在后文得到回答或推进。','Compare adjoining chapters to check that the next episode addresses the question viewers are left asking.'],
  'method-shot-motion': ['用首帧和一个动作设计漫剧试镜','Build an animation test around a first frame and one action','固定机位先试一个动作，逐镜检查人物衣着、手和道具。','Test one action with a fixed camera and check costume, hands and props across shots.'],
  'method-dialogue-localize': ['把中文对白改成角色说得出口的英语','Make translated dialogue speakable','同场对读中文与英语版本，核对关系、目的和可口述性。','Read the Chinese and English scenes side by side and check the relationship, intent and speakability.'],
};
const skillCopy = {
  'adapt-scene': ['Identify a scene worth piloting','删去候选场，检查后续哪个选择失去依据。','Remove the candidate scene and check which later choice loses its support.'],
  'board-short-drama': ['Turn a reversal into shootable shots','把转折拆成能逐格检查的镜头。','Break the reversal into shots you can check frame by frame.'],
  'review-proof-shot': ['Revise prompts and verify test footage','用起止画面和样片验收提示词。','Verify the prompt against start and end frames and test footage.'],
  'screen-source-check': ['Match a source passage to a released scene','把原著段落和成片时码并排核对。','Compare source passages with timecodes from the released scene.'],
  'acquisition-scene-brief': ['Write a one-scene acquisition brief','把原文依据、试拍条件和待核权限写成单场初评。','Summarize source evidence, pilot conditions and open rights questions in a one-scene brief.'],
  'develop-adaptation-scene': ['Turn a passage into a draft scene','从原文动作和改编增写得到可试排的单场。','Use source actions and clearly marked adaptation additions to draft one scene for rehearsal.'],
};

function host(value) {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./,''); } catch { return ''; }
}

function exactMarket(value) {
  return Object.hasOwn(marketTags,value) ? marketTags[value] : ['hongguo','douyin','longform','en-US','en-GB'].find(key => key === value);
}

function urlMarket(url) {
  const name = host(url);
  return Object.entries(marketsByHost).find(([suffix]) => name === suffix || name.endsWith('.'+suffix))?.[1];
}

function workTags(row) {
  const tags = asList(row.tags);
  return {genres:unique(tags.map(tag => genres[tag])), markets:unique(tags.map(exactMarket)),
    sources:unique([...tags.map(tag => tag === '知乎盐言' ? 'yanxuan' : exactMarket(tag))])};
}

export function guideReferenceFacets(row) {
  const urls = asList(row.sources).map(source => source.url);
  const known = shelfEvidence[row.id] || {};
  const markets = unique([...urls.map(urlMarket), ...asList(known.markets)]);
  return {genres:unique([genres[row.genre]]), formats:unique([formats[row.format],known.format]), markets,
    sources:unique([...markets,(known.yanxuan || urls.some(url => host(url) === 'story.zhihu.com')) && 'yanxuan']), compact:compactPilot[row.id]};
}

/** A snapshot row must explicitly permit direct listing and public conversation. */
export function isOpenGuideListing(row) {
  const number = row?.number;
  return Number.isSafeInteger(number) && number > 0 && row.kind === 'submission' && typeof row.title === 'string' && Boolean(row.title.trim()) &&
    row.shareConsent === true && row.directListingConsent === true && row.discussionConsent === true && row.listingMode === 'author-direct' &&
    row.open !== false && row.withdrawn !== true && row.locked !== true &&
    typeof row.authorLogin === 'string' && /^[a-z0-9](?:[a-z0-9_-]{0,37}[a-z0-9])?$/i.test(row.authorLogin) &&
    typeof row.contactUrl === 'string' && Number(issueLink.exec(row.contactUrl)?.[1]) === number;
}

export function guideListingFacets(row) {
  return {genres:unique([genres[row.genre]]), formats:unique([formats[row.format]]),
    markets:unique([...asList(row.markets),row.market].map(exactMarket)), open:isOpenGuideListing(row)};
}

function sameFormat(values, requested) {
  if (requested === 'film-series') return values.some(value => ['film-series','short-film'].includes(value));
  return requested && requested !== 'undecided' && values.includes(requested);
}

function scoring(state, facets) {
  const matchedGenres = state.genre?.filter(value => facets.genres?.includes(value)) || [];
  const matchesFormat = sameFormat(facets.formats || [], state.format);
  const matchesMarket = Boolean(state.market && state.market !== 'any' && facets.markets?.includes(state.market));
  const reasons = matchedGenres.map(genre => {
    const [zh,en] = option('genre',genre);
    return [`题材一致（${zh}）`,`Matching genre (${en})`];
  });
  if (matchesFormat) {
    const [zh,en] = option('format',state.format);
    reasons.push([`形态契合（${zh}）`,`Matching format (${en})`]);
  }
  if (matchesMarket) {
    const [zh,en] = option('market',state.market);
    reasons.push([`符合平台或市场偏好（${zh}）`,`Matches the platform or market preference (${en})`]);
  }
  if (state.limit === 'low-cost' && facets.compact) reasons.push(facets.compact);
  if (state.limit === 'open' && facets.open) reasons.push(['快照中有作者公开洽谈授权。','The snapshot records the author’s permission for public inquiries.']);
  return {score:(matchedGenres.length ? 40 : 0)+(matchesFormat ? 30 : 0)+(matchesMarket ? 20 : 0)+
    (((state.limit === 'low-cost' && facets.compact) || (state.limit === 'open' && facets.open)) ? 10 : 0),
  matchedGenres,matchesFormat,matchesMarket,reasons};
}

function rank(rows, limit) {
  return rows.filter(Boolean).sort((a,b) => b.score-a.score).slice(0,limit).map(({score,...row}) => row);
}

function shelfTitle(row) {
  if (!row.screenTitle && row.id === 'lock-gold-palace') return ['《锁金宫》 → 《千金谋》','Suo Jin Gong → Qian Jin Mou'];
  return row.screenTitle ? [`《${row.title}》 → 《${row.screenTitle[0]}》`,`${row.title} → ${row.screenTitle[1]}`] : localized(row.title);
}

function shelfResult(row, score, reasons) {
  return {id:row.id,title:shelfTitle(row),badge:'reference',href:row.detailHref || '#exchange-ref-'+row.id,pickId:'ref:'+row.id,score,
    matchReasons:[...reasons,localized(row.evidence,row.en?.evidence)].filter(reason => reason[0]),
    details:details(field('conflict',row.hook,row.en?.hook),field('scene',row.scene,row.en?.scene),field('limit',row.limit,row.en?.limit))};
}

function shelfMatches(state, rows) {
  return rows.map(row => {
    const facets = guideReferenceFacets(row);
    const {score,reasons,matchedGenres,matchesFormat,matchesMarket} = scoring(state,facets);
    if (state.role === 'author' && (state.genre.length || state.format !== 'undecided') && !matchedGenres.length && !matchesFormat) return null;
    if (state.role === 'buyer') {
      if (state.genre.length && !matchedGenres.length || state.market !== 'any' && !matchesMarket) return null;
      if (!matchesFormat && (facets.formats.length || !matchedGenres.length && !matchesMarket)) return null;
    }
    return shelfResult(row,score,reasons);
  });
}

function referenceCases(state, rows, shelf) {
  return rows.map(row => {
    const metadata = workEvidence[row.id] || {};
    if (shelf.some(book => (book.detailHref && book.detailHref === row.study) || book.id === metadata.book)) return null;
    const facets = workTags(row);
    const {score,reasons,matchedGenres,matchesFormat} = scoring(state,{
      ...facets, genres:unique([...facets.genres,metadata.genre]), formats:unique([metadata.format,...asList(row.tags).map(tag => formats[tag])]),
    });
    if (!score || (!matchedGenres.length && !matchesFormat)) return null;
    const evidence = metadata.note || ['研究条目对照已公开的改编处理和出处。','The research record compares a documented screen adaptation with its sources.'];
    return {id:row.id,title:localized(row.title,metadata.title),badge:'reference',href:'#editorial-library/'+row.id,score,
      details:details(field('scene',row.summary,evidence[1]),field('limit',row.limit,metadata.limit)),matchReasons:[...reasons,evidence]};
  });
}

function publicMatches(state, rows) {
  return rank(rows.filter(isOpenGuideListing).map(row => {
    const facets = guideListingFacets(row);
    const {score,reasons,matchedGenres,matchesFormat,matchesMarket} = scoring(state,facets);
    if (!matchesFormat || (state.genre.length && !matchedGenres.length) || (state.market !== 'any' && !matchesMarket)) return null;
    if (state.limit !== 'open') reasons.push(['快照中有作者公开洽谈授权。','The snapshot records the author’s permission for public inquiries.']);
    return {id:'issue-'+row.number,title:localized(row.title),badge:'open',href:'#exchange-title-'+row.number,pickId:'issue:'+row.number,score,
      matchReasons:reasons,details:details(field('scene',row.review?.pilot || row.scenePitch),field('limit',row.review?.constraints))};
  }),3);
}

function scoutFacets(row) {
  const name = row.format || '';
  const match = [
    ['奇幻|玄幻','fantasy'],['悬疑','suspense'],['家庭|亲情','family'],['现实','reality'],['古装','costume'],
  ];
  return {genres:match.filter(([pattern]) => new RegExp(pattern).test(name)).map(([,genre]) => genre),
    formats:unique([/真人竖屏/.test(name) && 'live-short', /AIGC.*竖屏/.test(name) && 'aigc-short', /短片/.test(name) && 'short-film', /长剧/.test(name) && 'film-series']),
    markets:unique(String(row.platform).split(' / ').map(exactMarket))};
}

function scoutMatches(state, rows) {
  return rank(rows.map(row => {
    const facets = scoutFacets(row);
    const {score,reasons,matchesFormat,matchesMarket} = scoring(state,facets);
    const relatedFormat = state.format === 'aigc-short' && row.format?.includes('AIGC');
    if (state.market === 'any' ? !matchesFormat && !relatedFormat : !matchesMarket) return null;
    if (relatedFormat && !matchesFormat) reasons.push(['这条研究可用于比较 AIGC 制作。','This study provides a comparison for AI-assisted production.']);
    const platforms = String(row.platform).split(' / ').map(name => platformNames[name] || name).join(' / ');
    return {id:row.id,title:localized(row.title),badge:'research',href:'#editorial-library/'+row.id,score,
      matchReasons:[...reasons,localized(`研究记录列出${row.platform}的场次与出处。`,`The study lists a scene and identifies sources for ${platforms}.`)],
      details:details(field('scene',row.scene,'Open the study to inspect the documented scene and evidence.'))};
  }),3);
}

function formatAdvice(state) {
  if (state.format !== 'undecided') return null;
  if (state.genre.includes('fantasy')) return [
    '奇幻题材可先试 AIGC 或漫剧。如果转折依赖奇观，先测一处视觉变化与人物连续性；若靠对话和少数场景推进，也可试真人。',
    'For fantasy, consider an AI-generated or animated test. If the turning point depends on spectacle, test one visual change and character continuity. Dialogue in a few locations may also suit live action.',
  ];
  if (state.genre.length) return [
    '如果冲突靠对话和少数场景推进，可先试真人短剧；如果转折依赖奇观或视觉变化，可同场比较 AIGC 或漫剧。',
    'If conflict comes through dialogue in a few locations, try live action first. If the turning point depends on spectacle or a visual change, compare an AI-generated or animated treatment of the same scene.',
  ];
  return ['先选一处转折。对话与少数场景可试真人；奇观与视觉变化可试 AIGC 或漫剧。','Choose one turning point. Try live action for dialogue in a few locations, or AI-generated and animated tests for spectacle and visual changes.'];
}

function methodMatches(rows, ids) {
  return ids.map(id => rows.find(row => row.id === id)).filter(Boolean).map(row => {
    const [zh,en,reasonZh,reasonEn] = methodCopy[row.id];
    return {id:row.id,title:[zh,en],badge:'research',href:'#editorial-library/'+row.id,matchReasons:[[reasonZh,reasonEn]]};
  });
}

function skillMatches(rows, ids) {
  return ids.map(id => rows.find(row => row.id === id)).filter(Boolean).map(row => {
    if (!safeId.test(row.id) || !Object.hasOwn(skillCopy,row.id) || !String(row.path).endsWith(`/skills/${row.id}/SKILL.md`)) return null;
    const [en,reasonZh,reasonEn] = skillCopy[row.id];
    const location = './skills/'+row.id+'/SKILL.md';
    return {id:row.id,title:localized(row.title,en),badge:'research',href:'#craft-skills/'+row.id,download:location,matchReasons:[[reasonZh,reasonEn]]};
  }).filter(Boolean);
}

function appendGroup(output, id, items) {
  if (items.length) output.groups.push({id,label:groups[id],items});
}

function authorMatches(state, assets, output) {
  const shelf = asList(assets.shelf);
  appendGroup(output,'reference',rank([...shelfMatches(state,shelf),...referenceCases(state,asList(assets.cases),shelf)],3));
  const method = state.genre.includes('suspense') ? 'method-narrator' : ['animation','aigc-short'].includes(state.format) ? 'method-shot-motion' : 'method-interiority';
  const structure = state.stage === 'serial' ? 'method-episode-cut' : 'method-chapter-to-scenes';
  appendGroup(output,'methods',methodMatches(asList(assets.craft),[structure,method]));
  const skill = ['animation','aigc-short'].includes(state.format) ? 'review-proof-shot' : 'develop-adaptation-scene';
  appendGroup(output,'skills',skillMatches(asList(assets.skills),['adapt-scene',skill]));
  output.formatAdvice = formatAdvice(state);
}

function buyerMatches(state, assets, output) {
  const publicRows = assets.catalog?.entries;
  const open = publicMatches(state,asList(publicRows));
  output.catalogPartial = assets.catalog?.partial === true;
  output.publicStatus = open.length ? 'matched' : Array.isArray(publicRows) && !output.catalogPartial ? 'empty' : 'unavailable';
  appendGroup(output,'open',open);
  appendGroup(output,'reference',rank(shelfMatches(state,asList(assets.shelf)),3));
  appendGroup(output,'scouts',scoutMatches(state,asList(assets.scouts)));
}

const trial = [
  {id:'last-screening', title:['《末场放映》','The Last Screening'],href:'#first-review',
    matchReasons:[['原创练习样稿可直接试审三个人、一处内景的拒签场。','Review a refusal scene with three characters and one interior using the original practice manuscript.']]},
  {id:'kong-yiji',title:['《孔乙己》','Kong Yiji'],href:'#screening',prefillTarget:'screening',
    matchReasons:[['用鲁迅公版文本试评，观察同一柜台前的两次付酒钱。','Use the public-domain story to compare two payments at the same tavern counter.']]},
];

function learnerMatches(state, assets, output) {
  const sourceMatches = tags => state.source === 'any' || tags.includes(state.source);
  if (state.topic === 'trial' && state.source === 'any') {
    appendGroup(output,'learning',trial.map(row => ({...row,badge:'research'})));
  }
  if (state.topic === 'shots') {
    appendGroup(output,'learning',asList(assets.shelf).filter(row => row.frameLabel && row.detailHref && sourceMatches(guideReferenceFacets(row).sources)).slice(0,3)
      .map(row => ({...shelfResult(row,0,[localized(row.frameLabel,row.en?.frameLabel)]),badge:'research',pickId:undefined})));
  }
  if (state.topic === 'aigc') {
    const prompt = [];
    if (state.source === 'any' && asList(assets.workshop).some(row => row.id === 'workshop-biscuit')) prompt.push({
      id:'workshop-biscuit',title:['《Biscuit》分场提示词','Biscuit scene prompts'],badge:'research',href:'#editorial-library/workshop-biscuit',
      matchReasons:[['制作方公开了剧本和分场提示词，第 4 场的造型变化可对照成片约 00:25。','The creators shared the screenplay and scene prompts. Compare the scene 4 costume changes at around 00:25 in the released film.']],
    });
    for (const [id,title,reason] of [
      ['douyin-paper-phone',['《纸手机》动作提示与道具','《纸手机》 · Action and props'],['导演访谈记录了脚步动作指令和手绘道具处理；逐字指令暂缺。','The director describes the footsteps instruction and hand-drawn prop. The verbatim prompt is unavailable.']],
      ['hongguo-song-expedition',['《持械入宋》制作拆解','《持械入宋》 · Production notes'],['主创访谈记录了人设、光影与多人镜头控制；逐镜提示词暂缺。','Creator interviews cover character design, lighting and group shots. Shot-by-shot prompts are unavailable.']],
    ]) {
      const row = asList(assets.scouts).find(candidate => candidate.id === id && candidate.promptEvidence);
      if (row && sourceMatches(scoutFacets(row).markets)) prompt.push({id,title,badge:'research',href:'#editorial-library/'+id,matchReasons:[reason]});
    }
    appendGroup(output,'learning',prompt);
  }
  if (state.topic === 'methods') {
    if (state.source === 'any') {
      if ([assets.cases,assets.craft,assets.workshop,assets.scouts].some(collection => asList(collection).length)) appendGroup(output,'learning',[{
        id:'research-library',title:['改编研究库','Adaptation research library'],badge:'research',href:'#editorial-library',
        matchReasons:[['可按原作与短剧、改编方法、提示词和平台案例查找带出处的资料。','Browse sourced page-to-screen comparisons, adaptation methods, prompt work and platform case studies.']],
      }]);
      appendGroup(output,'methods',methodMatches(asList(assets.craft),['method-chapter-to-scenes','method-interiority','method-dialogue-localize']));
      appendGroup(output,'skills',skillMatches(asList(assets.skills),Object.keys(skillCopy)));
    } else {
      const records = asList(assets.cases).filter(row => sourceMatches(workTags(row).sources));
      appendGroup(output,'methods',records.slice(0,3).map(row => ({id:row.id,title:localized(row.title,workEvidence[row.id]?.title),badge:'research',href:'#editorial-library/'+row.id,
        matchReasons:[[`条目收录${option('source',state.source)[0]}的改编案例和试做方法。`,`The record covers a ${option('source',state.source)[1]} adaptation and a practice method.`]]})));
    }
  }
}

export function matchGuide(input, assets = {}) {
  const state = normalizeGuideState(input);
  const output = {groups:[],publicStatus:null,catalogPartial:false,formatAdvice:null,count:0};
  if (state?.role === 'author') authorMatches(state,assets,output);
  if (state?.role === 'buyer') buyerMatches(state,assets,output);
  if (state?.role === 'learner') learnerMatches(state,assets,output);
  output.count = output.groups.reduce((count,group) => count+group.items.length,0);
  return output;
}
