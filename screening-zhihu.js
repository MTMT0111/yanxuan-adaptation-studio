import {t} from './language.js';
import {citationNoteLimit, describeZhihuCitation, readZhihuCitation, zhihuCitationLabels} from './zhihu-citation.mjs';

const screeningRoute = /^#screening(?:\/with\/[a-z0-9-]+)?$/u;

export function readScreeningZhihuLookup() {
  const lookup = history.state?.screeningZhihuLookup;
  if (typeof lookup?.title !== 'string' || !lookup.title.trim()) return null;
  if (typeof lookup.returnTo !== 'string' || !screeningRoute.test(lookup.returnTo)) return null;
  return lookup;
}

function element(tag,id) {
  const node = document.createElement(tag);
  if (id) node.id = 'screening-zhihu-'+id;
  return node;
}

function button(id) {
  const action = element('button',id);
  action.type = 'button';
  action.className = 'import-action';
  return action;
}

function link(id) {
  const anchor = element('a',id);
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.translate = false;
  return anchor;
}

export function mountScreeningZhihu(root, workspace, editorAnchor, {onEdit,onBrowse}) {
  const tray = element('section','staged');
  const instruction = element('p','pending');
  instruction.setAttribute('role','status');
  instruction.tabIndex = -1;
  const stagedLink = link('staged-link');
  const attach = button('attach');
  const cancel = button('cancel');
  tray.setAttribute('aria-labelledby',instruction.id);
  tray.append(instruction,stagedLink,attach,cancel);
  workspace.before(tray);

  const region = element('section','reference');
  const heading = element('h3','heading');
  region.setAttribute('aria-labelledby',heading.id);
  const browse = button();
  browse.id = 'screening-browse-zhihu';
  const detail = element('div','citation');
  const citationLink = link('link');
  const provenance = element('small','provenance');
  const remove = button('remove');
  const notes = ['supports','verify'].map(key => {
    const label = element('label');
    const caption = element('span');
    const input = element('textarea',key);
    input.rows = 2;
    input.maxLength = citationNoteLimit;
    label.append(caption,input);
    return {key,label,caption,input};
  });
  detail.append(citationLink,provenance,...notes.map(note => note.label),remove);
  region.append(heading,browse,detail);
  editorAnchor.after(region);

  let record, citation, staged, busy, focusStaged = false;
  function paint() {
    const labels = zhihuCitationLabels(t);
    tray.hidden = !staged;
    if (staged) {
      instruction.textContent = record ? t('确认引用到当前来稿，或先在下方选择另一篇。','Confirm this manuscript, or choose a different one below.')
        : t('请先导入或选择要引用此来源的来稿。','Import or select the manuscript that should cite this source.');
      stagedLink.href = staged.url;
      stagedLink.textContent = staged.title;
    }
    attach.hidden = !record;
    attach.disabled = busy;
    attach.textContent = record ? t((citation && citation.url !== staged?.url ? '替换《' : '引用到《')+record.title+'》',
      (citation && citation.url !== staged?.url ? 'Replace reference in ' : 'Cite in ')+record.title) : '';
    cancel.textContent = t('取消带入','Cancel transfer');
    heading.textContent = labels.heading;
    browse.textContent = t('按本稿查知乎资料','Look up this manuscript on Zhihu');
    browse.disabled = busy || !record;
    detail.hidden = !citation;
    remove.textContent = t('移除知乎参考','Remove Zhihu reference');
    remove.disabled = busy;
    if (citation) {
      citationLink.href = citation.url;
      citationLink.textContent = citation.title;
      provenance.textContent = describeZhihuCitation(citation,t);
      for (const {key,caption,input} of notes) {
        caption.textContent = labels[key];
        input.disabled = busy;
        if (input.value !== citation[key]) input.value = citation[key];
      }
    }
    if (focusStaged && staged && !root.hidden) {
      focusStaged = false;
      if (record && !busy) attach.focus();
      else instruction.focus();
    }
  }

  browse.onclick = () => {
    if (!record || busy) return;
    onBrowse(record.projectId);
    const oldURL = location.href;
    const url = new URL(oldURL);
    const screeningZhihuLookup = {title:record.title,returnTo:url.hash};
    url.hash = '#exchange-source-tools';
    history.pushState({screeningZhihuLookup},'',url);
    window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:url.href}));
  };
  cancel.onclick = () => {
    staged = null;
    paint();
    if (record) browse.focus();
    else root.querySelector('input[type="file"]')?.focus();
  };
  attach.onclick = () => {
    if (!staged || !record || busy) return;
    const notesForSameSource = citation?.url === staged.url ? {supports:citation.supports,verify:citation.verify} : {};
    const next = {...staged,...notesForSameSource};
    staged = null;
    onEdit(next);
    notes[0].input.focus();
  };
  remove.onclick = () => { onEdit(null); browse.focus(); };
  for (const {key,input} of notes) input.oninput = () => {
    input.setCustomValidity('');
    if (citation && !busy) onEdit({...citation,[key]:input.value});
  };

  return {
    stage(value) {
      const source = readZhihuCitation(value);
      if (!source) return;
      staged = {...source,supports:'',verify:''};
      focusStaged = true;
      paint();
    },
    set(nextRecord,nextCitation,working) {
      record = nextRecord;
      citation = readZhihuCitation(nextCitation);
      busy = working;
      for (const {input} of notes) input.setCustomValidity('');
      paint();
    },
    validate() {
      const blank = notes.find(({input})=>!input.value.trim());
      if (!citation || !blank) return true;
      blank.input.setCustomValidity(t('请填写这项引用说明。','Complete this source note.'));
      blank.input.reportValidity();
      return false;
    }
  };
}
