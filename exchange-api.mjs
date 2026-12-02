const REPO = "MTMT0111/yanxuan-adaptation-studio";
const WEB = "https://github.com/" + REPO;
const API = "https://api.github.com/repos/" + REPO;
const OWNER_ID = 251406356;
const REVIEWED = "exchange-reviewed";
const WITHDRAWN = "exchange-withdrawn";
const ISSUE_TAG = "<!-- adaptation-exchange:v1 -->";
const REVIEW_TAG = "<!-- adaptation-exchange-review:v1 -->";
const FENCE = String.fromCharCode(96).repeat(3);
const AUDIENCES = new Set(["opc", "creator", "producer", "platform"]);

export const exchangeLinks = Object.freeze({
  submissionQueue: WEB + "/issues?q=" + encodeURIComponent('is:issue is:open "[Exchange]" in:title -label:' + REVIEWED + ' -label:' + WITHDRAWN),
  requestQueue: WEB + "/issues?q=" + encodeURIComponent('is:issue is:open "[Sample interest]" in:title -label:' + REVIEWED + ' -label:' + WITHDRAWN),
  reviewedLabel: REVIEWED,
  withdrawnLabel: WITHDRAWN
});

export class ExchangeError extends Error {
  constructor(code, message, retryAt = null) {
    super(message);
    this.code = code;
    this.retryAt = retryAt;
  }
}

function invalid(field) {
  throw new ExchangeError("invalid", "Invalid public field: " + field);
}

function publicText(value, field, max) {
  if (typeof value !== "string") invalid(field);
  const text = value.trim().replace(/\r\n?/g, "\n");
  if (!text || Array.from(text).length > max || /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(text)) invalid(field);
  // Catch obvious contact details. Public disclosure still requires human review.
  if (/\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b|(?:^|\D)1[3-9]\d{9}(?!\d)/i.test(text)) invalid(field);
  return text;
}

function sourceLink(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (typeof value !== "string" || value.length > 400 || url.protocol !== "https:" ||
        url.username || url.password || url.search || url.hash || !url.hostname.includes(".")) invalid("sourceUrl");
    return url.href;
  } catch { return invalid("sourceUrl"); }
}

function issueNumber(value) {
  if (!Number.isSafeInteger(value) || value <= 0) invalid("targetIssue");
  return value;
}

function publicRecord(kind, data) {
  if (data?.shareConsent !== true) invalid("shareConsent");
  if (kind === "submission") return {
    kind, title: publicText(data.title, "title", 80), authorAlias: publicText(data.authorAlias, "authorAlias", 60),
    genre: publicText(data.genre, "genre", 48), format: publicText(data.format, "format", 48),
    synopsis: publicText(data.synopsis, "synopsis", 600), sourceUrl: sourceLink(data.sourceUrl), shareConsent: true
  };
  if (kind === "request") return {
    kind, targetIssue: issueNumber(data.targetIssue), buyerAlias: publicText(data.buyerAlias, "buyerAlias", 60),
    buyerType: publicText(data.buyerType, "buyerType", 48), channel: publicText(data.channel, "channel", 48),
    note: publicText(data.note, "note", 300), shareConsent: true
  };
  return invalid("kind");
}

function envelope(tag, value) {
  return [tag, "", FENCE + "json", JSON.stringify(value, null, 2), FENCE].join("\n");
}

function readEnvelope(tag, body) {
  if (typeof body !== "string" || body.length > 16000) return null;
  const text = body.trim().replace(/\r\n?/g, "\n");
  const prefix = tag + "\n\n" + FENCE + "json\n";
  if (!text.startsWith(prefix) || !text.endsWith("\n" + FENCE)) return null;
  try { return JSON.parse(text.slice(prefix.length, -(FENCE.length + 1))); }
  catch { return null; }
}

function draft(kind, data) {
  const record = publicRecord(kind, data);
  const url = new URL(WEB + "/issues/new");
  url.searchParams.set("title", kind === "submission" ? "[Exchange] " + record.title : "[Sample interest] #" + record.targetIssue + " - " + record.buyerAlias);
  url.searchParams.set("body", envelope(ISSUE_TAG, record));
  return url.href;
}

export const makeSubmissionUrl = data => draft("submission", data);
export const makeRequestUrl = data => draft("request", data);

function readIssue(issue) {
  const value = readEnvelope(ISSUE_TAG, issue?.body);
  if (!value || !Number.isSafeInteger(issue.user?.id) || issue.user.id <= 0) return null;
  try { return publicRecord(value.kind, value); }
  catch { return null; }
}

export function parseExchangeIssue(issue) {
  const record = readIssue(issue);
  if (!record || issue.pull_request || !Number.isSafeInteger(issue.number) || issue.number <= 0) return null;
  const labels = (issue.labels || []).map(label => typeof label === "string" ? label : label.name);
  return { ...record, number: issue.number, url: WEB + "/issues/" + issue.number,
    open: issue.state === "open", withdrawn: labels.includes(WITHDRAWN) };
}

async function digest(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

function issueDigest(issue) {
  // GitHub can change line endings. Any other edit to public issue text or title invalidates approval.
  return digest(JSON.stringify([REPO, issue.number, issue.user.id, issue.title, issue.body.replace(/\r\n?/g, "\n")]));
}

function reviewFields(kind, data = {}) {
  const verdict = data?.verdict || "approved";
  if (!["approved", "withdrawn"].includes(verdict)) invalid("verdict");
  if (verdict === "withdrawn") return { verdict };
  if (kind === "request") {
    const stage = data.stage ?? "interest";
    if (!["interest", "sample-shared", "pilot-started"].includes(stage)) invalid("stage");
    if (stage !== "interest" && data.stageConfirmed !== true) invalid("stageConfirmed");
    return stage === "interest" ? { verdict, stage } : { verdict, stage, stageConfirmed: true };
  }
  const suitableFor = data.suitableFor ?? [];
  if (!Array.isArray(suitableFor) || suitableFor.some(item => !AUDIENCES.has(item))) invalid("suitableFor");
  return { verdict, pilot: publicText(data.pilot, "pilot", 500),
    constraints: publicText(data.constraints, "constraints", 500),
    recommendation: publicText(data.recommendation, "recommendation", 500), suitableFor: [...new Set(suitableFor)] };
}

// Input is GitHub's actual GET /issues/{number} response. Nothing posts to GitHub.
export async function makeReviewComment(issue, data) {
  const record = readIssue(issue);
  if (!record || issue.pull_request) invalid("issue");
  return envelope(REVIEW_TAG, { issue: issueNumber(issue.number), digest: await issueDigest(issue), ...reviewFields(record.kind, data) });
}

// A collaborator's comment can be endorsed by a write to this repository's default branch.
// Binding the comment contents prevents later edits from reusing an earlier endorsement.
export async function makeReviewAttestation(issue, comment) {
  const number = issueNumber(issue.number);
  if (!Number.isSafeInteger(comment?.id) || !Number.isSafeInteger(comment.user?.id) ||
      !["COLLABORATOR", "MEMBER"].includes(comment.author_association) ||
      readEnvelope(REVIEW_TAG, comment.body)?.issue !== number) invalid("comment");
  return { issue: number, comment: comment.id, reviewer: comment.user.id, digest: await digest(comment.body.replace(/\r\n?/g, "\n")) };
}

function reviewPath(number) {
  return "/contents/.github/exchange-reviews/" + number + ".json";
}

function publicReader({ fetchImpl = globalThis.fetch, signal, requestBudget = 50 } = {}) {
  let remaining = requestBudget;
  async function get(path, optional = false, raw = false) {
    if (remaining <= 0) return { exhausted: true };
    remaining--;
    let response;
    try {
      response = await fetchImpl(API + path, { method: "GET", credentials: "omit", cache: "no-store",
        referrerPolicy: "no-referrer", signal, headers: { Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" } });
    } catch (error) {
      if (signal?.aborted || error?.name === "AbortError") throw error;
      throw new ExchangeError("unavailable", "GitHub could not be reached.");
    }
    if (response.status === 404 && optional) return { data: null };
    if (!response.ok) {
      const retry = response.headers.get("retry-after");
      const reset = response.headers.get("x-ratelimit-reset");
      const msg = await response.text();
      if (response.status === 429 || (response.status === 403 && (retry || response.headers.get("x-ratelimit-remaining") === "0" || /rate limit/i.test(msg)))) {
        const next = retry ? (Number.isFinite(Number(retry)) ? Date.now() + Number(retry) * 1000 : Date.parse(retry)) : Number(reset) * 1000;
        throw new ExchangeError("rate_limit", "GitHub public request limit reached.", Number.isFinite(next) && next > 0 ? next : null);
      }
      throw new ExchangeError("unavailable", "GitHub returned HTTP " + response.status);
    }
    let data;
    try { data = await response.json(); }
    catch {
      if (optional && raw) return { data: null };
      throw new ExchangeError("unavailable", "GitHub returned unreadable data.");
    }
    return { data, next: /;\s*rel="next"/.test(response.headers.get("link") || "") };
  }
  async function pages(path) {
    const items = [];
    for (let page = 1; ; page++) {
      const result = await get(path + (path.includes("?") ? "&" : "?") + "per_page=100&page=" + page);
      if (result.exhausted) return { items, partial: true };
      if (!Array.isArray(result.data)) throw new ExchangeError("unavailable", "GitHub returned an invalid list.");
      items.push(...result.data);
      if (!result.next) return { items, partial: false };
    }
  }
  return { get, pages };
}

export async function getReviewIssue(number, options) {
  const result = await publicReader(options).get("/issues/" + issueNumber(number), true);
  if (!result.data) throw new ExchangeError("not_found", "No public issue has this number.");
  return result.data;
}

export async function getReviewProof(number, commentId, options) {
  const reader = publicReader(options);
  const issuePath = "/issues/" + issueNumber(number);
  const issue = (await reader.get(issuePath, true)).data;
  if (!issue || !parseExchangeIssue(issue)) throw new ExchangeError("not_found", "No exchange issue has this number.");
  const comment = (await reader.get("/issues/comments/" + issueNumber(commentId), true)).data;
  if (!comment || comment.issue_url !== API + issuePath || comment.id !== commentId || comment.user?.type !== "User") invalid("comment");
  const review = readEnvelope(REVIEW_TAG, comment.body);
  if (!review || review.digest !== await issueDigest(issue)) invalid("staleReview");
  reviewFields(readIssue(issue).kind, review);
  const proof = await makeReviewAttestation(issue, comment);
  const path = ".github/exchange-reviews/" + number + ".json";
  const content = JSON.stringify(proof, null, 2) + "\n";
  const create = new URL(WEB + "/new/main");
  create.searchParams.set("filename", path);
  create.searchParams.set("value", content);
  return { path, content, createUrl: create.href, editUrl: WEB + "/edit/main/" + path, reviewer: comment.user.login };
}

async function verifiedReview(issue, record, reader) {
  const { items, partial } = await reader.pages("/issues/" + issue.number + "/comments");
  if (partial) return { partial: true };
  const current = await issueDigest(issue);
  let attestation;
  for (const comment of items.sort((a, b) => b.id - a.id)) {
    if (!Number.isSafeInteger(comment.id) || comment.id <= 0 || comment.user?.type !== "User") continue;
    const value = readEnvelope(REVIEW_TAG, comment.body);
    if (value?.issue !== issue.number) continue;
    const assoc = comment.author_association;
    const owner = assoc === "OWNER" && comment.user.id === OWNER_ID;
    if (!owner) {
      if (!["MEMBER", "COLLABORATOR"].includes(assoc)) continue;
      if (attestation === undefined) {
        const result = await reader.get(reviewPath(issue.number), true, true);
        if (result.exhausted) return { partial: true };
        attestation = result.data;
      }
      if (!attestation || attestation.issue !== issue.number || attestation.comment !== comment.id ||
          attestation.reviewer !== comment.user.id || attestation.digest !== (await makeReviewAttestation(issue, comment)).digest) continue;
    }
    // The newest trusted decision supersedes earlier approvals, even if it now describes an old version.
    if (value.verdict !== "approved" || value.digest !== current) return {};
    try {
      const fields = reviewFields(record.kind, value);
      return { review: { ...fields, reviewer: comment.user.login, url: WEB + "/issues/" + issue.number + "#issuecomment-" + comment.id } };
    } catch { return {}; }
  }
  return {};
}

// Loaded on entry to the public catalog. GET only and no access to local manuscripts.
export async function loadExchange(options = {}) {
  const reader = publicReader(options);
  const candidates = await reader.pages("/issues?state=open&sort=created&direction=desc&labels=" + REVIEWED);
  let partial = candidates.partial;
  const entries = [], requests = [], seen = new Set();
  for (const issue of candidates.items) {
    const labels = (issue.labels || []).map(label => typeof label === "string" ? label : label.name);
    if (issue.pull_request || issue.state !== "open" || !labels.includes(REVIEWED) || labels.includes(WITHDRAWN) ||
        !Number.isSafeInteger(issue.number) || issue.number <= 0 || seen.has(issue.number)) continue;
    seen.add(issue.number);
    const record = readIssue(issue);
    if (!record) continue;
    const result = await verifiedReview(issue, record, reader);
    if (result.partial) { partial = true; continue; }
    if (!result.review) continue;
    const item = { ...record, number: issue.number, url: WEB + "/issues/" + issue.number, review: result.review };
    if (record.kind === "submission") entries.push({ ...item, requests: [] });
    else requests.push({ ...item, stage: result.review.stage });
  }
  const byNumber = new Map(entries.map(entry => [entry.number, entry]));
  for (const request of requests) byNumber.get(request.targetIssue)?.requests.push(request);
  return { entries, counts: { entries: entries.length, requests: entries.reduce((sum, entry) => sum + entry.requests.length, 0) }, partial };
}
