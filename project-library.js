import { listProjects, getProject, saveProject, deleteProject } from './project-store.js';
import { makeReviewFile } from './review-file.mjs';
import { registerCopy, t } from './language.js';

registerCopy({
  '项目库':'Projects', '项目':'Project', '方案':'Plan', '名称':'Name',
  '存为项目':'Save as project', '保存项目':'Save project', '新增方案':'New plan',
  '确认保存':'Save', '打开项目':'Open project', '选择已保存项目':'Choose a saved project',
  '当前稿件未保存':'Unsaved manuscript', '暂无已保存项目。':'No saved projects yet.',
  '稿件分析后即可存为项目。':'Analyze the manuscript before saving.',
  '项目已保存在此浏览器。':'Project saved in this browser.',
  '项目已在其他标签页更新，请重新打开后编辑。':'This project changed in another tab. Reopen it before editing.',
  '暂时无法读取项目库。':'The project library is unavailable.',
  '移除项目':'Remove project',
});

const byId = id => document.getElementById(id);
const label = (name, text) => Object.assign(document.createElement(name), {textContent:text});
const firstPlan = () => ({id:crypto.randomUUID(), name:t('初始方案','Initial plan'), snapshot:null});

export function setupProjects({context, prepare, cooperation}) {
  const projectSelect = byId('project-select');
  const planSelect = byId('project-plan');
  const dialog = byId('project-dialog');
  const name = byId('project-name');
  let active, catalog = [], working = false, mode;
  let message = '';
  let baseline;
  const actions = [...document.querySelectorAll('[data-project-action]')];
  const editable = ['manuscript-editor','report','coop-content'].map(byId);

  function showStatus(text) {
    message = text;
    for (const item of document.querySelectorAll('[data-project-status]')) item.textContent = text;
  }
  function showControls() {
    const hasReport = Boolean(context().report);
    projectSelect.replaceChildren(new Option(active ? '选择已保存项目' : '当前稿件未保存', ''),
      ...catalog.map(item => {
        const option = new Option(item.name, item.id); option.translate = false; return option;
      }));
    projectSelect.value = active?.id || '';
    projectSelect.disabled = working || !catalog.length;
    planSelect.replaceChildren(...(active?.plans || []).map(plan => {
      const option = new Option(plan.name, plan.id); option.translate = false; return option;
    }));
    planSelect.value = active?.activePlanId || '';
    planSelect.disabled = working || !active;
    for (const button of actions) {
      const action = button.dataset.projectAction;
      button.hidden = ['plan','save'].includes(action) && !active;
      button.disabled = working || !hasReport;
    }
    dialog.querySelector('button[type="submit"]').disabled = working;
  }
  function renderList() {
    const list = byId('project-list');
    list.replaceChildren();
    if (!catalog.length) { list.append(label('li','暂无已保存项目。')); return; }
    for (const record of catalog) {
      const row = label('li',''), body = label('div',''), title = label('strong',record.name);
      title.translate = false;
      body.append(title);
      const meta = label('p', (record.title === record.name ? '' : record.title + ' · ') + record.planCount + t(' 份方案',' plans'));
      meta.className = 'field-status'; meta.translate = false;
      body.append(meta);
      const button = label('button','打开项目'); button.type = 'button'; button.className = 'import-action';
      button.onclick = () => openProject(record.id, true);
      const remove = label('button','移除项目'); remove.type = 'button'; remove.className = 'review-export';
      remove.onclick = () => run(async () => {
        if (!window.confirm(t('从此浏览器移除「' + record.name + '」及其中所有方案？','Remove “' + record.name + '” and its plans from this browser?'))) return;
        await deleteProject(record.id, record.revision);
        if (active?.id === record.id) { active = undefined; baseline = undefined; }
        await refresh();
        showStatus(t('已移除项目。','Project removed.'));
      });
      const options = label('div',''); options.className = 'project-save-actions';
      options.append(button,remove); row.append(body,options); list.append(row);
    }
  }
  async function refresh() {
    catalog = await listProjects();
    showControls(); renderList();
  }
  async function run(action, forwardError = false) {
    if (working) return;
    working = true;
    for (const panel of editable) panel.inert = true;
    showControls();
    byId('project-dialog-status').textContent = '';
    try { return await action(); }
    catch (error) {
      const text = error.name === 'ProjectConflictError'
        ? '项目已在其他标签页更新，请重新打开后编辑。'
        : error.message || '暂时无法读取项目库。';
      showStatus(text);
      if (dialog.open) byId('project-dialog-status').textContent = text;
      if (forwardError) throw error;
    } finally {
      working = false;
      for (const panel of editable) panel.inert = false;
      showControls();
    }
  }
  async function capture() {
    const ctx = context();
    const notes = ctx.report && ctx.notes.size ? await makeReviewFile(ctx.text,ctx.report.chapters,new Map(ctx.notes)) : null;
    const snapshot = await cooperation.snapshot();
    return {...ctx, notes, snapshot};
  }
  function stamp(data) {
    return JSON.stringify([data.text,data.title,data.notes,data.spec,data.snapshot]);
  }
  function withSnapshot(record, snapshot) {
    return record.plans.map(plan => plan.id === record.activePlanId ? {...plan, snapshot} : plan);
  }
  function projectStamp(record, data) {
    return JSON.stringify([stamp(data),record.activePlanId,withSnapshot(record,data.snapshot)]);
  }
  async function updateBaseline() {
    baseline = projectStamp(active,await capture());
  }
  function openProject(id, leaveLibrary = false, forwardError = false) {
    if (!id) { showControls(); return; }
    return run(async () => {
      const before = await capture();
      const edited = active ? projectStamp(active,before) !== baseline : before.notes || before.spec || cooperation.isDirty() || (before.text.trim() && !before.sample);
      if (edited && !window.confirm(t('当前稿件或方案还有未保存的编辑。切换项目会放弃这次编辑，继续吗？','Switch projects and discard unsaved edits?'))) return;
      const record = await getProject(id);
      if (!record) { await refresh(); throw new Error(t('项目已不存在。','This project no longer exists.')); }
      const apply = await prepare(record);
      const now = await capture();
      if (stamp(now) !== stamp(before)) throw new Error(t('稿件已变化，请重新打开项目。','The manuscript changed. Reopen the project.'));
      await apply();
      active = record;
      const plan = record.plans.find(item => item.id === record.activePlanId);
      if (!await cooperation.restore(plan.snapshot)) {
        await cooperation.restore(null);
        showStatus(t('已打开稿件。旧方案无法对应此版本，请重新选择选段。','Manuscript opened. The saved plan no longer matches this version.'));
      } else showStatus('');
      await updateBaseline();
      await refresh();
      if (leaveLibrary) location.hash = 'cooperation';
      return record;
    }, forwardError);
  }
  function save(currentName) {
    return run(async () => {
      const data = await capture();
      if (!data.report) throw new Error('稿件分析后即可存为项目。');
      const original = currentName ? {name:currentName, plans:[firstPlan()]} : active;
      if (!original) return;
      const activePlanId = original.activePlanId || original.plans[0].id;
      const saved = await saveProject({...original,title:data.title,text:data.text,sample:data.sample,
        notes:data.notes,spec:data.spec,activePlanId,plans:withSnapshot({...original,activePlanId},data.snapshot)});
      if (context().text === data.text) {
        active = saved;
        baseline = projectStamp(saved,data);
        if (projectStamp(saved,await capture()) === baseline) cooperation.markSaved();
      }
      if (dialog.open) dialog.close();
      await refresh();
      showStatus('项目已保存在此浏览器。');
    });
  }
  function addPlan(planName) {
    return run(async () => {
      if (!active) return;
      if (active.plans.some(plan => plan.name === planName)) throw new Error(t('该项目已有同名方案。','A plan with that name already exists.'));
      const data = await capture();
      if (!data.report) return;
      const plan = {id:crypto.randomUUID(), name:planName, snapshot:null};
      const saved = await saveProject({...active,title:data.title,text:data.text,sample:data.sample,notes:data.notes,
        spec:data.spec, plans:[...withSnapshot(active,data.snapshot),plan], activePlanId:plan.id});
      if (context().text === data.text) {
        active = saved; await cooperation.restore(null); await updateBaseline();
      }
      dialog.close(); await refresh(); showStatus('项目已保存在此浏览器。');
    });
  }
  function selectPlan(id) {
    return run(async () => {
      if (!active || active.activePlanId === id) return;
      const destination = active.plans.find(plan => plan.id === id);
      if (!destination) return;
      const data = await capture();
      if (!await cooperation.restore(destination.snapshot)) throw new Error(t('该方案与当前原稿不匹配。','This plan does not match the current manuscript.'));
      active = {...active, plans:withSnapshot(active,data.snapshot),activePlanId:id};
      showStatus(t('已切换方案。保存项目后可继续使用。','Plan switched. Save the project to keep this selection and any edits.'));
    });
  }
  for (const button of actions) button.onclick = () => {
    if (working || !context().report) return;
    mode = button.dataset.projectAction;
    if (mode === 'save') { save(); return; }
    byId('project-dialog-title').textContent = mode === 'new' ? '存为项目' : '新增方案';
    byId('project-dialog-status').textContent = '';
    name.value = mode === 'new' ? context().title.slice(0,100) : '';
    dialog.showModal();
    name.select();
  };
  byId('project-cancel').onclick = () => dialog.close();
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const title = name.value.trim();
    if (!title) return;
    if (mode === 'new') save(title);
    else addPlan(title);
  };
  projectSelect.onchange = () => openProject(projectSelect.value);
  planSelect.onchange = () => selectPlan(planSelect.value);
  document.addEventListener('desk:view', event => {
    if (['projects','cooperation'].includes(event.detail) && !working) refresh().catch(() => showStatus('暂时无法读取项目库。'));
  });
  document.addEventListener('desk:language', () => { showControls(); renderList(); if (message) showStatus(message); });
  refresh().catch(() => showStatus('暂时无法读取项目库。'));
  return {
    update: showControls,
    sourceProjectId() { return active?.text === context().text ? active?.id : undefined; },
    async openForReview(id) {
      if (active?.id === id && active.text === context().text) {
        const saved = await getProject(id);
        if (saved?.revision === active.revision) return saved;
      }
      return openProject(id,false,true);
    },
    sourceChanged() {
      if (active && active.text !== context().text) { active = undefined; baseline = undefined; showStatus(''); }
      showControls();
    },
  };
}
