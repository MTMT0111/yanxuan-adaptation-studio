import {formats, markets, requestGenres, requestedGenres} from './international-review.mjs';
import {GUIDE_OPTIONS} from './guide-state.mjs';
import {writeBuyerBrief, updateScreening} from './project-store.js';
export {listBuyerBriefs} from './project-store.js';

export {requestGenres as buyerGenres, requestedGenres as briefGenres};
export const buyerMarkets = {...GUIDE_OPTIONS.market,...markets};
export const buyerFormats = {...formats,'长篇或短片':'Long-form drama or short film'};
const sourceTypes = new Set(['unknown','author','platform','agency']);
const replyTypes = new Set(['unknown','open','declined']);
const knownGenre = genre => Object.hasOwn(requestGenres,genre);
const knownFormat = format => Object.hasOwn(formats,format);
const filmFormats = new Set(['剧集试播场','电影或短片概念场']);

function field(value, limit, required = false) {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
    throw new Error('请补齐必填信息，并检查文字长度。');
  }
  return value.trim();
}

export function emptySupply() {
  return {sourceType:'unknown',sourceRef:'',willingness:'unknown',contactRef:'',formats:[],genre:''};
}

export function normalizeSupply(input) {
  const supply = {...emptySupply(),...input};
  if (!sourceTypes.has(supply.sourceType) || !replyTypes.has(supply.willingness)
    || (supply.genre !== '' && !knownGenre(supply.genre))
    || !Array.isArray(supply.formats) || !supply.formats.every(knownFormat)) {
    throw new Error('请核对供给记录的稿源、形态与作者意愿。');
  }
  if (supply.sourceType !== 'unknown' && !supply.sourceRef?.trim()) throw new Error('请记录稿源出处。');
  if (supply.willingness !== 'unknown' && !supply.contactRef?.trim()) throw new Error('请记录作者意愿的沟通依据。');
  return {sourceType:supply.sourceType,sourceRef:field(supply.sourceRef,300),
    willingness:supply.willingness,contactRef:field(supply.contactRef,300),
    formats:[...new Set(supply.formats)],genre:supply.genre};
}

export function normalizeBrief(input) {
  if (!input || !Object.hasOwn(buyerMarkets,input.market) || !Object.hasOwn(buyerFormats,input.format)
    || (input.genre !== 'any' && !knownGenre(input.genre)) || typeof input.requireUnadapted !== 'boolean'
    || (input.genres !== undefined && (input.genre!=='any' || !Array.isArray(input.genres) || !input.genres.every(knownGenre)))) {
    throw new Error('请核对采购需求的市场、题材、形态与改编情况。');
  }
  const genres = [...new Set(input.genres || [])];
  return {buyer:field(input.buyer,100,true),market:input.market,format:input.format,genre:input.genre,
    requireUnadapted:input.requireUnadapted,audience:field(input.audience ?? '',400),constraints:field(input.constraints ?? '',400),
    ...(genres.length > 1 ? {genres} : genres.length ? {genre:genres[0]} : {})};
}

function checkRevision(revision) {
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('请重新加载后保存。');
}

export function saveBuyerBrief(input) {
  const fields = normalizeBrief(input);
  if (!input.id) return writeBuyerBrief(crypto.randomUUID(),0,fields);
  checkRevision(input.revision);
  return writeBuyerBrief(input.id,input.revision,fields);
}

export function deleteBuyerBrief(id,revision) {
  checkRevision(revision);
  return writeBuyerBrief(id,revision,null);
}

export function saveCandidateSupply(projectId,revision,input) {
  checkRevision(revision);
  return updateScreening(projectId,revision,{supply:normalizeSupply(input)});
}

export function assessBuyerFit(brief,candidate) {
  const supply = candidate.supply || emptySupply();
  const reasons = [];
  function record(code,state,zh,en) { reasons.push({code,state,zh,en}); }
  if (candidate.decision === 'hold') record('editor','mismatch','编辑已暂缓此稿。','The intake editor placed the manuscript on hold.');
  else if (candidate.decision === 'shortlist') record('editor','met','已入选编辑复审。','Shortlisted for editorial review.');
  else if (candidate.decision === 'insufficient') record('editor','missing','初筛已完成，编辑正在等候补充材料。','The first read is complete. The editor is awaiting additional material.');
  else record('editor','missing','待编辑完成初筛。','An intake decision is pending.');

  if (sourceTypes.has(supply.sourceType) && supply.sourceType !== 'unknown' && supply.sourceRef?.trim()) {
    record('source','met','编辑已登记稿源及出处。','The editor recorded the source and its reference.');
  } else record('source','missing','补录稿源及出处。','Identify the source and its reference.');

  if (supply.willingness === 'declined' && supply.contactRef?.trim()) record('author','mismatch','作者已表示暂不洽谈。','The author declined discussions.');
  else if (supply.willingness === 'open' && supply.contactRef?.trim()) record('author','met','有记录表明作者愿意洽谈。','The author’s openness to discussions is documented.');
  else record('author','missing','作者意愿仍待核实。','Check whether the author is open to discussions.');

  if (brief.requireUnadapted) {
    if (candidate.adaptationStatus === 'adapted') record('adaptation','mismatch','已有改编，本需求只选尚未改编的作品。','This brief requests unadapted titles; an adaptation is recorded.');
    else if (candidate.adaptationStatus === 'unadapted') record('adaptation','met','编辑记录为尚未改编。','The editor recorded the work as unadapted.');
    else record('adaptation','missing','买方要求尚未改编，需要核实作品记录。','The buyer requires unadapted work; check adaptation history.');
  }
  const requested = requestedGenres(brief);
  if (requested.length) {
    if (knownGenre(supply.genre)) {
      if (requested.includes(supply.genre)) record('genre','met','编辑判定的题材符合需求。','The editor’s genre assessment matches the brief.');
      else record('genre','mismatch','编辑判定为'+supply.genre+'，买方寻找'+requested.join(' / ')+'。','The editor recorded '+requestGenres[supply.genre]+'. The buyer requested '+requested.map(genre=>requestGenres[genre]).join(' / ')+'.');
    } else if (requested.includes(candidate.summary?.genre)) record('genre','manual','规则初筛提示题材相符，复读时确认。','Intake rules suggest the requested genre. Confirm it on reading.');
    else record('genre','missing','需编辑确认作品是否符合此题材。','An editor must confirm the requested genre.');
  }
  if (!supply.formats?.length) record('format','missing','待编辑核对目标制作形态。','An editor must assess the target production format.');
  else if (brief.format==='长篇或短片' ? supply.formats.some(format=>filmFormats.has(format)) : supply.formats.includes(brief.format)) record('format','met','目标形态已列为适用。','The target format is among those assessed as suitable.');
  else record('format','mismatch','目标形态不在编辑判定的适用范围内。','The requested format falls outside the editor’s assessed formats.');

  const target = buyerMarkets[brief.market];
  if (brief.market==='any') record('rights','manual','确定发行市场后，核对语言、地域和向具名买方分享材料的范围。','Identify the market and confirm language, territory and permission to share with this named buyer.');
  else record('rights','manual','核对'+target[0]+'的语言、地域与向具名买方分享材料的范围。',
    'Confirm language, territory and permission to share with this named buyer for '+target[1]+'.');
  if (brief.audience || brief.constraints) record('constraints','manual','对照买方填写的受众和制作条件逐项复核。','Review the buyer’s written audience and production requirements individually.');

  const status = reasons.some(item => item.state === 'mismatch') ? 'excluded'
    : reasons.some(item => item.state === 'missing') ? 'missing' : 'review';
  return {status,reasons};
}
