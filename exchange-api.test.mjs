import test from "node:test";
import assert from "node:assert/strict";
import {
  loadExchange, makeRequestUrl, makeSubmissionUrl, makeReviewAttestation, makeReviewComment,
  getReviewProof, getReviewIssue, parseExchangeIssue, exchangeLinks
} from "./exchange-api.mjs";

const base = "https://api.github.com/repos/MTMT0111/yanxuan-adaptation-studio";
const author = { title: "Manuscript A", authorAlias: "Author A", genre: "mystery", format: "vertical",
  synopsis: "A sealed envelope is delivered one day early.", sourceUrl: "https://example.org/work/123", shareConsent: true };
const buyer = { targetIssue: 8, buyerAlias: "Studio B", buyerType: "OPC", channel: "TikTok",
  note: "I'd like to discuss testing one scene.", shareConsent: true };
const editorial = { pilot: "Test the first delivery.", constraints: "One interior and two actors.",
  recommendation: "Request an authorized scene for editorial review." };

function issue(number, data, isRequest = false) {
  const url = new URL((isRequest ? makeRequestUrl : makeSubmissionUrl)(data));
  return { number, user: { id: 20421 }, title: url.searchParams.get("title"), body: url.searchParams.get("body"),
    state: "open", labels: [{ name: "exchange-reviewed" }] };
}

async function comment(target, id = 17, association = "OWNER", data = editorial) {
  return { id, body: await makeReviewComment(target, data), author_association: association,
    user: { login: association === "OWNER" ? "MTMT0111" : "Editor", id: association === "OWNER" ? 251406356 : 907, type: "User" } };
}

function transport(issues, comments = {}, attest = {}, { issuePage, commentPage } = {}) {
  const calls = [];
  const reply = (data, next) => Response.json(data, { headers: next ? { link: '<https://untrusted.example/>; rel="next"' } : {} });
  const fetchImpl = async (url, options) => {
    assert.ok(url.startsWith(base + "/"));
    assert.equal(options.method, "GET");
    assert.equal(options.credentials, "omit");
    const path = url.slice(base.length);
    calls.push(path);
    const page = Number(new URL(url).searchParams.get("page"));
    if (path.startsWith("/issues?")) return reply(page === 2 ? issuePage : issues, issuePage && page === 1);
    const number = Number(/^\/issues\/(\d+)\/comments/.exec(path)?.[1]);
    if (number) return reply(page === 2 ? commentPage : (comments[number] || []), commentPage && page === 1);
    const file = Number(/^\/contents\/\.github\/exchange-reviews\/(\d+)\.json$/.exec(path)?.[1]);
    if (file) return attest[file] ? reply(attest[file]) : new Response("", { status: 404 });
    assert.fail("Unexpected call " + path);
  };
  return { fetchImpl, calls };
}

test("only explicitly public inputs enter the draft and the issue is never published automatically", () => {
  const draft = new URL(makeSubmissionUrl({ ...author, manuscript: "UNPUBLISHED PRIVATE MATERIAL" }));
  assert.equal(draft.origin + draft.pathname, "https://github.com/MTMT0111/yanxuan-adaptation-studio/issues/new");
  assert.match(draft.searchParams.get("body"), /sealed envelope/);
  assert.doesNotMatch(draft.searchParams.get("body"), /UNPUBLISHED/);
  for (const bad of [{ shareConsent: false }, { sourceUrl: "javascript:alert(1)" },
    { sourceUrl: "https://example.org/?private=secret" }, { synopsis: "assistance@example.org" }, { title: "x".repeat(81) }]) {
    assert.throws(() => makeSubmissionUrl({ ...author, ...bad }), { code: "invalid" });
  }
  assert.throws(() => makeRequestUrl({ ...buyer, targetIssue: "8" }), { code: "invalid" });
});

test("public counts include only verified open works and attached verified interests", async () => {
  const work = issue(8, author), interest = issue(10, buyer, true);
  const orphan = issue(11, { ...buyer, targetIssue: 999 }, true);
  const outsider = issue(18, author);
  const fakeOwner = { ...await comment(outsider), user: { id: 444, type: "User", login: "Other" } };
  const db = transport([
    interest, orphan, outsider, { ...work, number: 90, labels: [] }, { ...work, number: 91, state: "closed" },
    { ...work, number: 92, labels: ["exchange-reviewed", "exchange-withdrawn"] },
    { ...work, number: 93, pull_request: {} }
  ], { 8: [await comment(work)], 10: [await comment(interest)], 11: [await comment(orphan)], 18: [fakeOwner] }, {},
  { issuePage: [work, work] });
  const data = await loadExchange(db);
  assert.deepEqual(data.counts, { entries: 1, requests: 1 });
  assert.equal(data.partial, false);
  assert.equal(data.entries[0].review.pilot, editorial.pilot);
  assert.equal(data.entries[0].requests[0].number, 10);
  assert.equal(data.entries[0].requests[0].buyerAlias, buyer.buyerAlias);
  assert.equal(data.entries[0].review.url, "https://github.com/MTMT0111/yanxuan-adaptation-studio/issues/8#issuecomment-17");
  assert.equal(db.calls.filter(path => path.startsWith("/issues/8/comments")).length, 1);
  assert.ok(!db.calls.some(path => /issues\/9[0-3]\//.test(path)));
});

test("newer official withdrawal, body/title edits, and copied cross-issue endorsements cannot publish a work", async () => {
  const work = issue(8, author);
  const approval = await comment(work);
  const newer = await comment(work, 20, "OWNER", { verdict: "withdrawn" });
  const changed = issue(8, { ...author, synopsis: "Different work." });
  for (const [row, comments, options] of [
    [work, [approval], { commentPage: [newer] }], [changed, [approval]], [{ ...work, title: "Changed" }, [approval]],
    [{ ...work, number: 12 }, [approval]], [work, []]
  ]) {
    const result = await loadExchange(transport([row], { [row.number]: comments }, {}, options));
    assert.equal(result.entries.length, 0);
  }
});

test("follow-up reports the latest verified event; unconfirmed or unknown stages cannot upgrade an interest", async () => {
  const work = issue(8, author), intent = issue(10, buyer, true);
  const first = await comment(intent, 14, "OWNER", {stage:"interest"});
  const legacy = { ...first, body:first.body.replace(/,\n  "stage": "interest"/, "") };
  const options = async comments => transport([work,intent], {8:[await comment(work)],10:comments});
  const currentStage = async comments => (await loadExchange(await options(comments))).entries[0].requests[0]?.stage;
  assert.equal(await currentStage([legacy]), "interest");
  const shared = await comment(intent,15,"OWNER",{stage:"sample-shared",stageConfirmed:true});
  const started = await comment(intent,16,"OWNER",{stage:"pilot-started",stageConfirmed:true});
  assert.equal(await currentStage([first,shared]), "sample-shared");
  assert.equal(await currentStage([first,started]), "pilot-started");
  assert.equal(await currentStage([first,{...started,body:started.body.replace('"stageConfirmed": true','"stageConfirmed": false')}]), undefined);
  await assert.rejects(() => makeReviewComment(intent,{stage:"pilot-started"}), {code:"invalid"});
  await assert.rejects(() => makeReviewComment(intent,{stage:"signed",stageConfirmed:true}), {code:"invalid"});
});

test("collaborator and member approvals require a current byte-bound default-branch endorsement", async () => {
  const work = issue(8, author);
  const approval = await comment(work, 18, "COLLABORATOR");
  const proof = await makeReviewAttestation(work, approval);
  const cases = [
    [approval, undefined, 0], [approval, proof, 1], [approval, { ...proof, reviewer: 123 }, 0],
    [{ ...approval, body: approval.body.replace("first delivery", "last delivery") }, proof, 0],
    [{ ...approval, author_association: "NONE" }, proof, 0]
  ];
  for (const [review, attestation, count] of cases) {
    const result = await loadExchange(transport([work], { 8: [review] }, { 8: attestation }));
    assert.equal(result.entries.length, count);
  }
});

test("permission labels or participant text do not count as verified editorial recommendations", async () => {
  const work = issue(8, author);
  const reviewer = await comment(work);
  await assert.rejects(() => makeReviewComment(work, { ...editorial, constraints: "" }), { code: "invalid" });
  const noContent = { ...reviewer, body: reviewer.body.replace(editorial.pilot, "") };
  const result = await loadExchange(transport([work], { 8: [noContent] }));
  assert.equal(result.entries.length, 0);
});

test("the editor desk can read an open submission, distinguish withdrawal, and prepare a collaborator endorsement for its exact comment", async () => {
  const work = issue(8, author);
  const approval = { ...await comment(work, 18, "COLLABORATOR", { ...editorial, suitableFor: ["opc", "creator", "opc"] }), issue_url: base + "/issues/8" };
  const fetchImpl = async url => Response.json(url.endsWith("/comments/18") ? approval : work);
  assert.equal(parseExchangeIssue(await getReviewIssue(8, { fetchImpl })).synopsis, author.synopsis);
  assert.equal(parseExchangeIssue({ ...work, labels: ["exchange-withdrawn"] }).withdrawn, true);
  assert.equal(parseExchangeIssue({ ...work, pull_request: {} }), null);
  assert.equal(exchangeLinks.reviewedLabel, "exchange-reviewed");
  const form = await getReviewProof(8, 18, { fetchImpl });
  assert.equal(form.path, ".github/exchange-reviews/8.json");
  assert.equal(new URL(form.createUrl).searchParams.get("value"), form.content);
  assert.equal(new URL(form.editUrl).pathname, "/MTMT0111/yanxuan-adaptation-studio/edit/main/.github/exchange-reviews/8.json");
  const list = await loadExchange(transport([work], { 8: [approval] }, { 8: JSON.parse(form.content) }));
  assert.deepEqual(list.entries[0].review.suitableFor, ["opc", "creator"]);
  await assert.rejects(() => makeReviewComment(work, { ...editorial, suitableFor: ["any"] }), { code: "invalid" });
  const wrong = async url => Response.json(url.endsWith("/comments/18") ? { ...approval, issue_url: base + "/issues/9" } : work);
  await assert.rejects(() => getReviewProof(8, 18, { fetchImpl: wrong }), { code: "invalid" });
  const stale = async url => Response.json(url.endsWith("/comments/18") ? approval : { ...work, title: "Changed" });
  await assert.rejects(() => getReviewProof(8, 18, { fetchImpl: stale }), { code: "invalid" });
  await assert.rejects(() => getReviewIssue(8, { fetchImpl: async () => new Response("", { status: 404 }) }), { code: "not_found" });
});

test("request budget explicitly marks the verified subset; no partially read review history can qualify", async () => {
  const work = issue(8, author);
  const alwaysNext = { fetchImpl: async url => url.includes("/comments") ?
    Response.json([await comment(work)], { headers: { link: '<https://ignored.example/>; rel="next"' } }) : Response.json([work]) };
  const result = await loadExchange(alwaysNext);
  assert.equal(result.partial, true);
  assert.deepEqual(result.counts, { entries: 0, requests: 0 });
});

test("rate limits, outages, unreadable responses and user cancellation are distinct from empty listings", async () => {
  for (const [response, code] of [
    [new Response("", { status: 429, headers: { "retry-after": "180" } }), "rate_limit"],
    [new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1893456000" } }), "rate_limit"],
    [new Response("", { status: 503 }), "unavailable"], [new Response("{"), "unavailable"]
  ]) {
    await assert.rejects(() => loadExchange({ fetchImpl: async () => response }), error => {
      assert.equal(error.code, code);
      if (code === "rate_limit") assert.ok(error.retryAt > 0);
      return true;
    });
  }
  await assert.rejects(() => loadExchange({ fetchImpl: async () => { throw new TypeError("network error"); } }), { code: "unavailable" });
  const abort = new DOMException("Cancelled", "AbortError");
  await assert.rejects(() => loadExchange({ fetchImpl: async () => { throw abort; } }), { name: "AbortError" });
  assert.deepEqual(await loadExchange(transport([])), { entries: [], counts: { entries: 0, requests: 0 }, partial: false });
});
