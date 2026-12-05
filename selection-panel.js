import { t } from './language.js';
import { getProject, listSelectionBatches, saveSelectionBatch } from './project-store.js';
import { newBatch, newEntry, orderedEntries, pilotMetrics, resourceChecks, locateSelection } from './selection-batch.mjs';
import { listSelectionSubmissions, eventLabel } from './development.js';
import { submissionId, submittedCopies } from './submission-history.mjs';

const choices = {
  kind:{practice:['演练','Rehearsal'],live:['真实试点','Live pilot']},
  outcome:{pending:['待比较','Undecided'],pick:['优先复审','Prioritize'],hold:['暂缓','Hold']},
  rights:{unknown:['待核实','Unverified'],internal:['已确认内部审阅范围','Internal review confirmed'],restricted:['存在权利限制','Rights restricted']},
  producer:{pending:['待回复','Awaiting response'],try:['同意试做','Agreed to a trial'],more:['要求补证','Requested evidence'],stop:['暂缓投入','Deferred']},
  reading:{unknown:['未记录','Unrecorded'],independent:['独立阅读','Independent read'],discussed:['会中讨论','Meeting discussion']},
  quoteDecision:{pending:['待确认','Pending'],accepted:['已接受','Accepted'],declined:['已拒绝','Declined']},
};
const errors = {
  selectionHistory:['已有送审历史，须保留对应的记录类型和稿件。请重载批次核对。','This submission has a history. Keep its record type and manuscript or reload the batch.'],
  citation:['请粘贴同一章节中可唯一定位的连续原文，最多 300 字符。','Paste a unique, continuous passage of up to 300 characters from one chapter.'],
  resource:['资源数量须为非负整数，金额最多两位小数，均不超过十亿。','Resources must be whole nonnegative counts or CNY with up to two decimals, at most one billion.'],
  estimateSource:['请注明制作估算的依据或询价出处。','Give the basis for the production estimate.'],
  brief:['请填写批次名和制作需求，真实试点还需客户代号。','Enter a batch name and production brief. Live pilots also need a client code.'],
  slots:['复审名额须为 1 至 999 的整数。','Enter 1–999 review slots.'],
  rank:['优先复审须填写名额内的唯一顺位。','Assign each prioritized title a unique rank within the slot limit.'],
  fit:['请给每篇优先或暂缓稿写下取舍理由。','Enter a rationale for each prioritized or held manuscript.'],
  feedback:['请给每项制片决定记录原话或缺项，以及反馈出处。','Record the producer’s feedback and its source for each decision.'],
  minutes:['工时请填非负整数分钟，上限一千万。','Enter whole minutes between zero and ten million.'],
  baseline:['请补齐两组用时及可比依据，或取消可比勾选。','Enter both times and the comparison basis, or clear comparability.'],
  amount:['金额须为非负数，最多两位小数，上限十亿元。','Enter a nonnegative CNY amount up to one billion with at most two decimal places.'],
  quote:['记录报价答复前请填写实际报价。','Enter the quoted amount before recording the client’s response.'],
  receipt:['登记实收须有候选稿、订单号和收款凭据编号。','A payment requires a manuscript, order ID and receipt reference.'],
  paymentConflict:['此客户的订单号或收款凭据已登记在另一批次。','Another batch already contains this client’s order or receipt.'],
  missing:['新增候选的原稿版本已移除，请重新选择。','The manuscript version is unavailable. Select a current candidate.'],
  superseded:['该稿已有补章版本，请从来稿库选择最新版加入本批。','A supplement has arrived. Add the current version from the manuscript library.'],
  demo:['内置样稿只能用于演练批次。','Built-in samples belong in rehearsal batches.'],
  ProjectConflictError:['另一标签页已保存新版。当前草稿仍在，可复制所需记录后点击「重载已存批次」。','Another tab saved a newer version. Your draft is still here. Copy needed edits before reloading the saved batch.'],
};
const optionText = (key,value) => t(...choices[key][value]);
const none = () => t('待记录','Unrecorded');
function productionLines(batch,entry) {
  const labels = {cast:['演员','Cast'],locations:['场地','Locations'],cost:['预算（元）','Budget (CNY)']};
  const states = {uncapped:['未设上限','No cap'],unknown:['待估','Estimate needed'],over:['超限','Over cap'],within:['限内','Within cap']};
  return resourceChecks(batch,entry).map(({key,estimate,cap,state}) => t(...labels[key]) + ' ' +
    (estimate === '' ? '—' : estimate) + ' / ' + (cap === '' ? '—' : cap) + ' · ' + t(...states[state]));
}
const node = (tag, text) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
};
function command(title, act, primary = false, icon) {
  const button = node('button',title);
  button.type = 'button';
  button.className = primary ? 'primary' : 'import-action';
  button.onclick = act;
  if (icon) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use = document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','/vendor/review-tools.svg' + '#' + icon);
    svg.setAttribute('class','tool-icon'); svg.setAttribute('aria-hidden','true');
    svg.append(use); button.prepend(svg);
  }
  return button;
}
function labelled(label, input) {
  const wrapper = node('label');
  input.setAttribute('aria-label',label);
  wrapper.append(node('span',label),input);
  return wrapper;
}
function row(className,...children) {
  const el = node('div');
  el.className = className;
  el.append(...children);
  return el;
}
function fold(title, open, changed) {
  const element = node('details');
  element.open = open;
  element.append(node('summary',title));
  element.ontoggle = () => { if (element.isConnected) changed(element.open); };
  return element;
}

async function readSourceVersion(entry) {
  const project = await getProject(entry.projectId);
  if (!project) throw new Error('missing');
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(project.text));
  const fingerprint = Array.from(new Uint8Array(digest),byte => byte.toString(16).padStart(2,'0')).join('');
  if (fingerprint !== entry.fingerprint) throw new Error('missing');
  return project;
}

export function setupSelectionDesk(openReview) {
  const root = document.getElementById('selection-desk');
  const controls = document.getElementById('selection-controls');
  const status = document.getElementById('selection-status');
  let saved = [], candidates = new Map(), batch = newBatch(), editing, dirty = false;
  let ready = false, busy = false, pilotOpen = false, limitsOpen = false;
  let submissions = new Map(), requestedSelection;
  const auditOpen = new Set();
  const historyFor = entry => submissions.get(submissionId(entry.fingerprint,batch.kind === 'practice',{batchId:batch.id,projectId:entry.projectId}));
  const batchHistory = () => [...submissions.values()].filter(record=>record.selection.batchId === batch.id);
  const quoteDrafts = new Map();
  let saveButton, exportButton, matrix, editor, ledger, state;
  const selected = () => batch.entries.find(e => e.projectId === editing);
  const current = entry => {
    const manuscript = candidates.get(entry.projectId);
    return manuscript?.fingerprint === entry.fingerprint ? manuscript : null;
  };
  const updateState = () => {
    saveButton.disabled = !dirty;
    exportButton.disabled = dirty || !batch.revision;
    state.textContent = dirty ? t('有未保存修改','Unsaved changes') : batch.revision ?
      t('已保存至本机','Saved locally') : t('新批次','New batch');
  };
  function markDirty() { dirty = true; status.textContent = ''; updateState(); }
  function field(obj,key,zh,en,type = 'text') {
    const select = choices[key];
    const el = node(select ? 'select' : type === 'long' ? 'textarea' : 'input');
    el.dataset.field = key;
    if (select) {
      for (const [value,labels] of Object.entries(select)) el.add(new Option(t(...labels),value));
      if (key === 'kind') {
        const history = batchHistory();
        for (const option of el.options) {
          option.disabled = option.value !== obj.kind && history.some(record=>(record.practice ? 'practice' : 'live') !== option.value);
        }
        el.disabled = [...el.options].every(option=>option.value === obj.kind || option.disabled);
      }
    } else if (type === 'long') { el.rows = 2; el.maxLength = 2500; }
    else {
      el.type = type;
      if (type === 'number') { el.min = '0'; el.step = ['quote','paid','cost','maxCost'].includes(key) ? '0.01' : '1'; }
      else if (type !== 'checkbox') el.maxLength = 160;
    }
    if (type === 'checkbox') el.checked = obj[key];
    else el.value = obj[key];
    const write = () => {
      obj[key] = type === 'checkbox' ? el.checked : el.value;
      markDirty();
    };
    el.oninput = () => {
      write();
      if (!select) { renderMatrix(); renderMetrics(); }
    };
    el.onchange = () => {
      write();
      if (!select) return;
      if (obj === batch) { renderMetrics(); renderMatrix(); }
      else {
        if (key === 'outcome') {
          if (obj.outcome !== 'pick') obj.rank = '';
          else if (!obj.rank) {
            const taken = new Set(batch.entries.filter(e => e !== obj && e.outcome === 'pick').map(e => Number(e.rank)));
            for (let i = 1; i <= Math.min(999,Number(batch.slots)); i++) if (!taken.has(i)) { obj.rank = String(i); break; }
          }
        }
        renderMatrix();
        if (key === 'outcome') renderEditor();
        renderMetrics();
      }
    };
    return labelled(t(zh,en),el);
  }
  function discard() {
    return !dirty || window.confirm(t('放弃此批次未保存的修改？','Discard unsaved changes to this batch?'));
  }
  function switchTo(item) {
    quoteDrafts.clear();
    batch = item ? structuredClone(item) : newBatch();
    editing = orderedEntries(batch)[0]?.projectId;
    dirty = false;
    status.textContent = '';
    render();
  }
  function notify(error) {
    const pair = errors[error.name] || errors[error.message];
    status.textContent = pair ? t(...pair) : t('无法完成操作，请检查本机存储后重试。','Operation failed. Check browser storage and retry.');
  }
  async function load(reset = false) {
    if (busy || (reset && !discard())) return;
    busy = true; controls.inert = true;
    try {
      const [batches,records] = await Promise.all([listSelectionBatches(),listSelectionSubmissions()]);
      saved = batches; submissions = new Map(records.map(record => [record.id,record]));
      if (requestedSelection) {
        const {batchId,projectId} = requestedSelection; requestedSelection = null;
        const target = saved.find(b => b.id === batchId);
        if (target && (target.id === batch.id || discard())) {
          if (batch.id !== target.id || !dirty) switchTo(target);
          editing = projectId;
        }
        render();
      } else if (!ready || reset) switchTo(saved.find(b => b.id === batch.id) || saved[0]);
      else render();
      ready = true;
    } catch (error) { notify(error); }
    finally { busy = false; controls.inert = false; }
  }
  async function save() {
    if (busy) return;
    const invalid = controls.querySelector('input:invalid');
    if (invalid) { invalid.reportValidity(); return; }
    if (quoteDrafts.size) {
      status.textContent = t('请先定位新摘录，或清空未定位的输入。','Locate the edited excerpt or clear its input before saving.');
      return;
    }
    busy = true; controls.inert = true;
    try {
      const stored = await saveSelectionBatch(structuredClone(batch));
      batch = structuredClone(stored);
      dirty = false;
      saved = [stored,...saved.filter(other => other.id !== stored.id)];
      saved = await listSelectionBatches();
      status.textContent = t('已保存选片会批次。','Selection batch saved.');
      return true;
    } catch (error) { notify(error); }
    finally { busy = false; controls.inert = false; render(); }
  }
  function renderMatrix() {
    const columns = [t('稿件与原文线索','Manuscript & source lead'),t('本批判断','Batch decision'),t('取舍理由','Rationale')];
    const table = node('table'), head = table.createTHead().insertRow();
    for (const title of columns) { const th = node('th',title); th.scope = 'col'; head.append(th); }
    const body = table.createTBody();
    for (const entry of orderedEntries(batch)) {
      const tr = body.insertRow(), cell = tr.insertCell(), record = current(entry);
      const s = record && (entry.anchor || record.summary);
      const edit = command(entry.title,() => { editing = entry.projectId; renderMatrix(); renderEditor(); editor.querySelector('h3').focus(); });
      edit.setAttribute('aria-pressed',String(entry.projectId === editing));
      cell.append(edit,node('small',s ? (entry.anchor ? t('编辑选段','Editor excerpt') : t('规则线索','Rule lead')) +
        ' · ' + s.chapterTitle + ' · ' + s.excerpt : t('原稿版本已移除','Source version unavailable')));
      tr.insertCell().textContent = (entry.outcome === 'pick' ? '#' + (entry.rank || '?') + ' · ' : '') + optionText('outcome',entry.outcome);
      tr.insertCell().textContent = entry.fit || '—';
    }
    matrix.replaceChildren(batch.entries.length ? table : node('p',t('本批尚未加入候选稿。','No manuscripts in this batch.')));
  }
  function renderEditor() {
    const entry = selected();
    editor.replaceChildren();
    if (!entry) return;
    const h = node('h3',entry.title); h.tabIndex = -1;
    const source = current(entry);
    const open = command(t('回查原文','Review source'),async () => {
      try {
        await readSourceVersion(entry);
        const s = entry.anchor || source.summary;
        if (!(await openReview(entry.projectId,s.chapterId,{start:s.start,end:s.end},source))) notify(new Error('missing'));
      } catch (error) { notify(error); }
    });
    open.disabled = !source;
    const remove = command(t('移出本批','Remove from batch'),() => {
      if (!window.confirm(t('移除此稿在本批的判断和反馈？','Remove this manuscript and its decisions from this batch?'))) return;
      batch.entries = batch.entries.filter(e => e !== entry);
      quoteDrafts.delete(entry.projectId);
      editing = orderedEntries(batch)[0]?.projectId;
      markDirty(); render();
    });
    const excerpt = node('textarea');
    excerpt.rows = 2; excerpt.maxLength = 300; excerpt.value = quoteDrafts.get(entry.projectId) || '';
    excerpt.oninput = () => {
      if (excerpt.value.trim()) quoteDrafts.set(entry.projectId,excerpt.value);
      else quoteDrafts.delete(entry.projectId);
      markDirty();
    };
    const anchor = command(t('定位并采用摘录','Locate and use excerpt'),async () => {
      if (busy) return;
      busy = true; controls.inert = true;
      try {
        const manuscript = await readSourceVersion(entry);
        entry.anchor = locateSelection(manuscript.text,excerpt.value);
        quoteDrafts.delete(entry.projectId);
        markDirty(); renderMatrix(); renderEditor();
        status.textContent = t('已定位编辑选段，保存批次后生效。','Editor excerpt located. Save the batch to keep it.');
      } catch (error) { notify(error); }
      finally { busy = false; controls.inert = false; }
    });
    anchor.disabled = !source;
    const anchorActions = row('selection-nav',anchor);
    if (entry.anchor) anchorActions.append(command(t('恢复规则线索','Restore rule lead'),() => {
      delete entry.anchor; quoteDrafts.delete(entry.projectId); markDirty(); renderMatrix(); renderEditor();
    }));
    const history = historyFor(entry);
    remove.disabled = Boolean(batchHistory().some(record=>record.selection.projectId === entry.projectId) ||
      entry.producer !== 'pending' || entry.feedback || entry.source);
    editor.append(row('selection-subheading',h,open,remove),
      field(entry,'outcome','本批判断','Batch decision'),field(entry,'fit','取舍理由','Comparative rationale','long'));
    if (entry.outcome === 'pick') {
      const details = row('selection-shortlist',
        field(entry,'rank','复审顺位','Review rank','number'),
        labelled(t('改用编辑选定的连续原文','Replace lead with an editor-selected passage'),excerpt),anchorActions,
        row('selection-fields',field(entry,'cast','试做演员数','Trial cast size','number'),
          field(entry,'locations','试做场地数','Trial location count','number'),field(entry,'cost','试做估价（元）','Trial estimate (CNY)','number')),
        field(entry,'estimateSource','制作估算依据或询价出处','Estimate basis or quote source'),
        field(entry,'rights','权利核实','Rights check'));
      const resources = row('selection-resource');
      const refreshResources = () => resources.replaceChildren(...productionLines(batch,entry).map(line => node('small',line)));
      refreshResources();
      details.addEventListener('input',refreshResources);
      const propose = command(t('用本段起草采购简报','Draft brief from this passage'),async () => {
        if (!source || busy || ((dirty || !batch.revision) && !await save())) return;
        busy = true; controls.inert = true;
        try {
          await readSourceVersion(entry);
          const s = entry.anchor || source.summary;
          const handoff = {batchId:batch.id,batchName:batch.name,kind:batch.kind,projectId:entry.projectId,
            fingerprint:entry.fingerprint,chapterId:s.chapterId,start:s.start,end:s.end,
            fit:entry.fit,brief:batch.brief,rights:entry.rights,estimateSource:entry.estimateSource,
            cast:entry.cast,locations:entry.locations,cost:entry.cost,maxCast:batch.maxCast,maxCost:batch.maxCost,maxLocations:batch.maxLocations};
          if (!await openReview(entry.projectId,s.chapterId,s,source,handoff)) notify(new Error('missing'));
        } catch (error) { notify(error); }
        finally { busy = false; controls.inert = false; }
      },true);
      propose.disabled = !source;
      details.append(resources,propose);
      editor.append(details);
    } else if (quoteDrafts.has(entry.projectId)) editor.append(
      labelled(t('改用编辑选定的连续原文','Replace lead with an editor-selected passage'),excerpt),anchorActions);
    if (entry.outcome !== 'pending' || entry.reviewNote) {
      const audit = fold(t('编辑复核与抽查','Second read and audit'),auditOpen.has(entry.projectId),
        yes => yes ? auditOpen.add(entry.projectId) : auditOpen.delete(entry.projectId));
      audit.append(field(entry,'reviewNote','编辑复核或暂缓稿抽查记录','Second read or held-title audit','long'));
      editor.append(audit);
    }
    if (entry.producer !== 'pending' || entry.feedback || entry.source) editor.append(node('p',
      t('旧反馈（版本及登记时间未知）','Earlier feedback (version and time unknown)') + ' · ' +
      [optionText('producer',entry.producer),optionText('reading',entry.reading),entry.feedback,entry.source].filter(Boolean).join(' · ')));
    if (history) {
      const list = node('ol');
      for (const event of history.events) list.append(node('li',eventLabel(event,history.events)));
      const review = command(t('查看送审正文与登记反馈','Review submissions and record feedback'),() => {
        document.dispatchEvent(new CustomEvent('development:inspect',{detail:history.id}));
      });
      editor.append(node('h4',t('制片反馈','Producer feedback')),list,review);
    }
  }
  function metricsLines() {
    const entries = batch.entries.map(entry => {
      const history = historyFor(entry);
      const version = history && submittedCopies(history).at(-1)?.version;
      const latest = version && history.events.filter(e => e.version === version && (e.stage === 'submitted' || (e.feedback?.trim() && e.reference?.trim()))).at(-1);
      const producer = {submitted:'pending',agreed:'try',started:'try',evidence:'more',held:'stop'}[latest?.stage];
      return {...entry,producer:producer || 'pending'};
    });
    const {counts,minutesDifference,orders} = pilotMetrics({...batch,entries},saved);
    return [
      t('全部候选','All candidates') + ' ' + batch.entries.length + ' · ' + Object.entries(counts).map(([key,n]) =>
        optionText('producer',key) + ' ' + n).join(' / '),
      t('常规减辅助用时（分钟）','Baseline minus assisted time (min)') + ' · ' +
        (minutesDifference ?? t('缺少可比记录','Comparable observations needed')),
      t('客户已登记实付订单','Recorded paid orders for this client') + ' · ' +
        (orders === null ? t('演练不计入','Rehearsal excluded') : orders + ' · ' + t('其中复购','Repeat orders') + ' ' + Math.max(0,orders-1)),
    ];
  }
  function renderMetrics() { ledger.replaceChildren(...metricsLines().map(line => node('p',line))); }
  function exportReport() {
    if (dirty || !batch.revision) return;
    const lines = [t('内部选片会记录','Internal selection meeting record'),batch.name,
      optionText('kind',batch.kind) + ' · ' + batch.client,batch.brief,t('复审名额','Review slots') + ' · ' + batch.slots,''];
    for (const entry of orderedEntries(batch)) {
      const record = current(entry);
      const history = historyFor(entry);
      const s = record && (entry.anchor || record.summary);
      lines.push(entry.title + ' · ' + optionText('outcome',entry.outcome) + (entry.outcome === 'pick' ? ' #' + entry.rank : ''),
        ...productionLines(batch,entry),t('估算依据','Estimate basis') + ' · ' + (entry.estimateSource || none()),
        t('依据','Rationale') + ' · ' + (entry.fit || none()),optionText('rights',entry.rights),
        s ? s.chapterTitle + ' [' + s.start + ', ' + s.end + ')' : t('原稿版本已移除','Source version unavailable'),
        t('复核','Second read') + ' · ' + (entry.reviewNote || none()),
        ...(entry.producer !== 'pending' || entry.feedback || entry.source ? [t('旧反馈（版本及登记时间未知）','Earlier feedback (version and time unknown)'),
          optionText('producer',entry.producer),optionText('reading',entry.reading),entry.feedback,entry.source] : []),
        ...(history?.events.map(event => eventLabel(event,history.events)) || [t('尚无版本化送审记录','No versioned submission recorded')]),'');
    }
    const measured = value => value === '' ? none() : value;
    lines.push(...metricsLines(),
      t('常规 / 辅助 / 团队交付（人分钟）','Baseline / assisted / delivery team (person-min)') + ' · ' +
        [batch.baseline,batch.assisted,batch.support].map(measured).join(' / '),
      t('工时依据','Timing basis') + ' · ' + (batch.timingNote || none()),
      t('报价 / 实收（人民币）','Quote / received (CNY)') + ' · ' + [batch.quote,batch.paid].map(measured).join(' / ') + ' · ' + optionText('quoteDecision',batch.quoteDecision));
    const url = URL.createObjectURL(new Blob(['\uFEFF',lines.join('\n')],{type:'text/plain;charset=utf-8'}));
    const link = node('a'); link.href = url; link.download = batch.name + '.txt'; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  function render() {
    const picker = node('select');
    if (!batch.revision) picker.add(new Option(t('新批次','New batch'),batch.id));
    for (const item of saved) picker.add(new Option([item.name,item.client].filter(Boolean).join(' · '),item.id));
    picker.value = batch.id;
    picker.onchange = () => {
      if (discard()) switchTo(saved.find(item => item.id === picker.value));
      else picker.value = batch.id;
    };
    const nav = row('selection-nav',labelled(t('选择批次','Selection batch'),picker),
      command(t('新建批次','New batch'),() => { if (discard()) switchTo(); }),
      command(t('重载已存批次','Reload saved batch'),() => load(true)));
    const brief = row('selection-fields',field(batch,'name','批次名称','Batch name'),
      field(batch,'slots','复审名额','Review slots','number'));
    const available = [...candidates.values()].filter(r => !r.nextVersionId && !batch.entries.some(e => e.projectId === r.projectId));
    const pick = node('select');
    for (const r of available) pick.add(new Option(r.title,r.projectId));
    if (!available.length) pick.add(new Option(t('暂无可加入的稿件','No available manuscripts'),''));
    const add = items => {
      for (const r of items) batch.entries.push(newEntry(r));
      editing = items[0].projectId; markDirty(); render();
    };
    const addOne = command(t('加入本批','Add to batch'),() => add([candidates.get(pick.value)]));
    addOne.disabled = !available.length;
    const join = row('selection-nav',labelled(t('从来稿库选择','From manuscript library'),pick),addOne);
    matrix = row('selection-matrix'); editor = row('selection-editor');
    const pilot = fold(t('试点工时与收款','Pilot time and payments'),pilotOpen,v => { pilotOpen = v; });
    pilot.append(row('selection-fields',
      field(batch,'client','客户代号（跨批沿用）','Client code (reuse across batches)'),field(batch,'kind','记录类型','Record type')),
      row('selection-fields',
      field(batch,'baseline','常规流程总人分钟','Baseline person-minutes','number'),field(batch,'assisted','辅助流程总人分钟（含返工）','Assisted person-minutes incl. rework','number'),
      field(batch,'support','本团队交付人分钟（单列）','Delivery team person-minutes (separate)','number')),
      field(batch,'timingNote','计时依据（稿量、篇幅、人员及重叠工时）','Timing basis (volume, length, staff and overlapping time)','long'),
      field(batch,'comparable','已核实两组工作量可比','Workloads verified as comparable','checkbox'),
      row('selection-fields',field(batch,'quote','实际报价（元）','Actual quote (CNY)','number'),field(batch,'quoteDecision','客户对报价的答复','Quote response'),
        field(batch,'paid','实际到账（元）','Payment received (CNY)','number')),
      row('selection-fields',field(batch,'order','客户订单号','Client order ID'),field(batch,'receipt','收款凭据编号','Payment receipt reference')));
    saveButton = command(t('保存批次','Save batch'),save,true);
    exportButton = command(t('导出内部会议记录','Export internal meeting record'),exportReport,false,'FileDown');
    state = node('small'); ledger = row('selection-ledger');
    pilot.append(ledger);
    const limits = fold(t('制作资源上限','Production limits'),limitsOpen,v => { limitsOpen = v; });
    limits.append(row('selection-fields',field(batch,'maxCast','演员上限','Cast cap','number'),field(batch,'maxLocations','场地上限','Location cap','number'),
        field(batch,'maxCost','单场试做预算上限（元）','Per-scene trial budget cap (CNY)','number')));
    limits.addEventListener('input',renderEditor);
    controls.replaceChildren(nav,brief,field(batch,'brief','本次制作需求（受众、题材、演员、场地及预算约束）','Production brief (audience, genre, cast, locations and budget)','long'),
      limits,join,matrix,editor,row('selection-nav',saveButton,exportButton,state),pilot);
    renderMatrix(); renderEditor(); renderMetrics(); updateState();
  }
  root.addEventListener('toggle',() => { if (root.open) load(); });
  document.addEventListener('selection:return',event => {
    requestedSelection = event.detail;
    root.open = true;
    location.hash = 'screening';
  });
  document.addEventListener('desk:view',event => { if (event.detail === 'screening' && root.open) load(); });
  document.addEventListener('desk:language',() => { if (ready) { status.textContent = ''; render(); } });
  window.addEventListener('beforeunload',event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  return { setCandidates(rows) {
    candidates = new Map(rows.map(record => [record.projectId,record]));
    if (ready && !busy) render();
  } };
}
