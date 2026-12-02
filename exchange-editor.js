import { t } from "./language.js";
import { exchangeLinks, getReviewIssue, getReviewProof, makeReviewComment, parseExchangeIssue } from "./exchange-api.mjs";

const stages = [
  ["interest", "已表达索样意向", "Sample requested"],
  ["sample-shared", "已向指定接收方交样", "Sample delivered to the named recipient"],
  ["pilot-started", "已实际开工试改", "Pilot adaptation started"]
];
const audiences = [
  ["opc", "一人公司", "One-person company"], ["creator", "独立创作者", "Independent creator"],
  ["producer", "制作公司", "Production company"], ["platform", "内容平台", "Content platform"]
];

export function mountExchangeEditor(root) {
  if (!root || root.dataset.editorMounted) return;
  root.dataset.editorMounted = "true";
  const labels = [];
  function el(tag, zh, en) {
    const item = document.createElement(tag);
    if (zh) { labels.push([item, zh, en]); item.textContent = t(zh, en); }
    return item;
  }
  function button(zh, en, type = "button") {
    const item = el("button", zh, en);
    item.type = type;
    return item;
  }
  function link(zh, en, url) {
    const item = el("a", zh, en);
    item.target = "_blank";
    item.rel = "noopener noreferrer";
    if (url) item.href = url;
    return item;
  }
  function row(...children) {
    const item = el("div");
    item.className = "exchange-editor-actions";
    item.append(...children);
    return item;
  }
  function field(zh, en, input) {
    const label = el("label");
    label.className = "exchange-editor-field";
    label.append(el("span", zh, en), input);
    return label;
  }
  function check(zh, en) {
    const input = el("input");
    input.type = "checkbox";
    const wrapper = el("label");
    wrapper.className = "exchange-editor-check";
    wrapper.append(input, el("span", zh, en));
    return { input, wrapper };
  }
  function textArea(max) {
    const box = el("textarea");
    box.rows = 2;
    box.required = true;
    box.maxLength = max;
    return box;
  }
  function identifier() {
    const input = el("input");
    input.type = "number";
    input.min = "1";
    input.step = "1";
    input.required = true;
    return input;
  }
  function output() {
    const area = el("textarea");
    area.className = "exchange-editor-output";
    area.readOnly = true;
    area.spellcheck = false;
    area.rows = 5;
    return area;
  }

  const intake = el("form"), number = identifier();
  const load = button("读取投稿", "Open issue", "submit");
  intake.append(row(field("投稿或索样编号", "Submission or request number", number), load));
  const status = el("p");
  status.className = "exchange-editor-status";
  status.setAttribute("role", "status");
  const original = link("在 GitHub 查看原记录", "View original GitHub issue");
  const title = el("h4"), description = el("p"), metadata = el("p"), preview = el("section");
  for (const item of [title,description,metadata]) item.setAttribute("translate", "no");
  preview.append(title, metadata, description, original);
  const editing = el("form"), submissionFields = el("fieldset"), requestFields = el("fieldset");
  submissionFields.className = requestFields.className = "exchange-editor-fields";
  const pilot = textArea(500), constraints = textArea(500), recommendation = textArea(500);
  const suitability = el("div");
  suitability.className = "exchange-editor-checks";
  const audienceChecks = audiences.map(([value,zh,en]) => {
    const control = check(zh, en);
    control.input.value = value;
    suitability.append(control.wrapper);
    return control.input;
  });
  submissionFields.append(el("legend", "作品初评", "Editorial assessment"),
    field("建议试拍哪一场", "Suggested pilot scene", pilot),
    field("成本与制作条件", "Production constraints and cost drivers", constraints),
    field("编辑建议与依据", "Editorial recommendation and rationale", recommendation),
    el("span", "适合的团队（可多选）", "Suitable teams (optional)"), suitability);
  const stage = el("select");
  for (const [value, zh, en] of stages) {
    const option = el("option", zh, en);
    option.value = value;
    stage.append(option);
  }
  const confirmation = check("我已核实这一步实际发生，并可公开登记。", "I verified that this event occurred and can be recorded publicly.");
  requestFields.append(el("legend", "具名索样跟进", "Named buyer follow-up"), field("已核实的阶段", "Verified stage", stage), confirmation.wrapper);
  const generate = button("生成审核评论", "Prepare review comment", "submit");
  editing.append(submissionFields, requestFields, generate);
  const generated = el("section"), commentBody = output(), copyReview = button("复制评论", "Copy comment");
  generated.append(field("待发布的审核评论", "Review comment to publish", commentBody), row(copyReview, link("打开评论区", "Open issue comments")),
    el("p", "在原记录用编辑账号发表评论，并添加 exchange-reviewed 标签。关闭原记录或添加 exchange-withdrawn 标签即可撤回。",
      "Post the comment from your editorial account and apply the exchange-reviewed label. Close the issue or apply exchange-withdrawn to withdraw."));
  const discussion = generated.querySelector("a");
  const proofDetails = el("details"), proofForm = el("form"), proofNumber = identifier();
  const verify = button("生成提交凭据", "Prepare endorsement", "submit");
  const proofOut = el("section"), proofText = output(), copyProof = button("复制凭据", "Copy endorsement");
  const createProof = link("新建凭据文件", "Create endorsement file"), editProof = link("更新已有文件", "Update existing file");
  proofForm.append(row(field("GitHub 评论编号", "GitHub comment ID", proofNumber), verify));
  proofOut.append(field("默认分支上的审核凭据", "Endorsement for the default branch", proofText), row(copyProof,createProof,editProof));
  proofDetails.append(el("summary", "协作者审核凭据", "Collaborator endorsement"),
    el("p", "仓库所有者可直接审核。协作者发布评论后，复制评论链接中 issuecomment- 后的编号，将凭据提交到默认分支。",
      "The repository owner can review directly. Collaborators can use the number after issuecomment- in their comment link and commit the endorsement to the default branch."),
    proofForm, proofOut);
  root.replaceChildren(row(link("可补充初评的作品", "Stories available for editorial review", exchangeLinks.submissionQueue), link("待核实的索样记录", "Sample requests to verify", exchangeLinks.requestQueue)),
    intake,status,preview,editing,generated,proofDetails);
  let raw, record, sequence = 0, proofSequence = 0, outputSequence = 0, pending, message = [];
  function announce(zh, en) {
    message = [zh,en];
    status.textContent = t(zh,en);
  }
  function clearProof() {
    proofSequence++;
    proofOut.hidden = true;
    proofText.value = "";
    createProof.removeAttribute("href");
    editProof.removeAttribute("href");
  }
  function clearOutput() {
    outputSequence++;
    generated.hidden = true;
    commentBody.value = "";
    discussion.removeAttribute("href");
  }
  function updateStage() {
    confirmation.wrapper.hidden = stage.value === "interest";
    confirmation.input.disabled = confirmation.wrapper.hidden;
    confirmation.input.required = !confirmation.wrapper.hidden && !requestFields.disabled;
  }
  function clearRecord() {
    sequence++;
    pending?.abort();
    raw = record = undefined;
    load.disabled = false;
    preview.hidden = editing.hidden = proofDetails.hidden = true;
    original.removeAttribute("href");
    editing.reset();
    proofForm.reset();
    clearProof();
    clearOutput();
    updateStage();
    announce("", "");
  }
  function errors(error) {
    if (error?.code === "rate_limit") return announce("GitHub 请求额度暂时用完，请稍后重试。", "GitHub's public request limit was reached. Try again later.");
    if (error?.code === "not_found") return announce("未找到该公开投稿。", "This public issue could not be found.");
    if (error?.code === "invalid") return announce("请复核公开字段、评论编号及对应版本。", "Check the public fields, comment ID and issue version.");
    announce("未能读取 GitHub，请重试。", "GitHub could not be reached. Try again.");
  }
  function renderMeta() {
    if (!record) return;
    title.textContent = record.kind === "submission" ? record.title : "#" + record.targetIssue + " · " + record.buyerAlias;
    metadata.textContent = record.kind === "submission" ? [record.authorAlias,record.genre,record.format].join(" · ") :
      [record.buyerType,record.channel].join(" · ");
    description.textContent = record.synopsis || record.note;
  }
  clearRecord();
  number.addEventListener("input", clearRecord);
  intake.addEventListener("submit", async event => {
    event.preventDefault();
    clearRecord();
    const ticket = sequence;
    const controller = new AbortController();
    pending = controller;
    load.disabled = true;
    announce("正在读取公开记录…", "Loading public issue…");
    try {
      const result = await getReviewIssue(number.valueAsNumber, {signal:controller.signal});
      if (ticket !== sequence) return;
      const data = parseExchangeIssue(result);
      if (!data) return announce("这条记录不符合征稿或索样格式。", "This issue has no recognized submission or request.");
      raw = result; record = data;
      renderMeta();
      preview.hidden = false;
      original.href = record.url;
      if (!record.open || record.withdrawn) return announce("记录已关闭或撤回。", "This record was closed or withdrawn.");
      editing.hidden = proofDetails.hidden = false;
      submissionFields.disabled = submissionFields.hidden = record.kind !== "submission";
      requestFields.disabled = requestFields.hidden = record.kind !== "request";
      updateStage();
      announce("", "");
    } catch (error) { if (ticket === sequence) errors(error); }
    finally { if (ticket === sequence) load.disabled = false; }
  });
  editing.addEventListener("input", clearOutput);
  stage.addEventListener("change", () => { confirmation.input.checked = false; updateStage(); clearOutput(); });
  editing.addEventListener("submit", async event => {
    event.preventDefault();
    if (!record || editing.hidden) return;
    clearOutput();
    const ticket = sequence, outputTicket = outputSequence;
    const data = record.kind === "request" ? { stage:stage.value, stageConfirmed:confirmation.input.checked } :
      { pilot:pilot.value, constraints:constraints.value, recommendation:recommendation.value,
        suitableFor:audienceChecks.filter(item => item.checked).map(item => item.value) };
    try {
      const body = await makeReviewComment(raw,data);
      if (ticket !== sequence || outputTicket !== outputSequence) return;
      commentBody.value = body;
      discussion.href = record.url + "#issuecomment-new";
      generated.hidden = false;
      announce("审核评论已准备好，待编辑发布。", "Review comment prepared for the editor to publish.");
    } catch (error) { if (ticket === sequence) errors(error); }
  });
  proofNumber.addEventListener("input", clearProof);
  proofForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!record || proofDetails.hidden) return;
    clearProof();
    const ticket = proofSequence;
    try {
      const proof = await getReviewProof(record.number, proofNumber.valueAsNumber);
      if (ticket !== proofSequence) return;
      proofText.value = proof.content;
      createProof.href = proof.createUrl;
      editProof.href = proof.editUrl;
      proofOut.hidden = false;
      announce("审核凭据已准备好。", "Endorsement prepared.");
    } catch (error) { if (ticket === proofSequence) errors(error); }
  });
  function copy(button, text) {
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text.value);
        announce("已复制。", "Copied.");
      } catch {
        text.focus(); text.select();
        announce("已选中内容，可手动复制。", "Text selected for manual copying.");
      }
    });
  }
  copy(copyReview,commentBody);
  copy(copyProof,proofText);
  document.addEventListener("desk:language", () => {
    for (const [item, zh, en] of labels) item.textContent = t(zh,en);
    if (message.length) status.textContent = t(...message);
    renderMeta();
  });
}
