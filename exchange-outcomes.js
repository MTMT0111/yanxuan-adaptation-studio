import {t} from './language.js';
import {catalogueOutcomes} from './exchange-outcomes.mjs';

export function mountOutcomes(root) {
  let snapshot;
  function render() {
    root.replaceChildren();
    const note = document.createElement('p');
    if (snapshot?.state !== 'ready' || !snapshot.result || snapshot.result.partial) {
      note.textContent = snapshot?.state === 'error' || snapshot?.result?.partial
        ? t('完整目录暂不可用，统计待同步。','Metrics are unavailable until the full catalogue is synced.')
        : t('正在同步已审核项目。','Syncing reviewed projects.');
      root.append(note);
      return;
    }
    const counts = catalogueOutcomes(snapshot.result.entries);
    const stats = document.createElement('dl');
    stats.className = 'exchange-metrics';
    for (const [key,zh,en] of [
      ['listed','在展作品','Listed titles'],['requested','有索样意向','Titles with interest'],
      ['shared','当前已交样','At sample delivery'],['started','实际试改开工','Pilots started'],
    ]) {
      const item = document.createElement('div');
      const label = document.createElement('dt');
      const value = document.createElement('dd');
      label.textContent = t(zh,en);
      value.textContent = String(counts[key]);
      item.append(label,value);
      stats.append(item);
    }
    const rate = counts.listed ? (100 * counts.started / counts.listed).toLocaleString(undefined,{maximumFractionDigits:1}) + '%' : '—';
    note.textContent = t('试改启动率 ' + rate + '。按当前在展作品去重，以编辑核实的意向最新阶段计数。作品撤展后移出统计。','Pilot start rate ' + rate + '. Distinct active titles, counted at the latest verified stage of each request. Withdrawn titles leave this cohort.');
    root.append(stats,note);
  }
  document.addEventListener('exchange:catalog',event => {snapshot = event.detail; render();});
  document.addEventListener('desk:language',render);
  render();
}
