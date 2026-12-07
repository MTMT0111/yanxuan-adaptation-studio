import { registerCopy } from './language.js';

function addPairs(copy, source, translation) {
  for (const [field, english] of Object.entries(translation || {})) {
    const chinese = source[field];
    if (typeof chinese === 'string' && typeof english === 'string' && chinese !== english) {
      copy[chinese] = english;
    }
  }
}

export function studyCredit(study, english = false) {
  const item = english && study.en ? study.en : study;
  const series = item.title.split('｜')[0];
  return item.original + ' → ' + (english ? series : '《' + series + '》') + (item.format ? ' · ' + item.format : '');
}

export function registerStudyCopy(studies, menuLabel) {
  const copy = {};
  for (const study of studies) {
    if (!study.en) continue;
    addPairs(copy, study, study.en);
    copy[studyCredit(study)] = studyCredit(study, true);
    const [series, subject] = study.title.split('｜');
    const [englishSeries, englishSubject] = study.en.title.split('｜');
    if (series !== englishSeries) copy[series] = englishSeries;
    copy[subject] = englishSubject;
    if (study.beat) copy[study.beat.replace(/^项目试写\s*/u, '')] = study.en.beat;
    if (menuLabel) copy[menuLabel(study)] = study.en.menuLabel || englishSeries;
    study.frames.forEach((frame, index) => addPairs(copy, frame, study.en.frames[index]));
  }
  registerCopy(copy);
}

export function registerBookshelfCopy(books) {
  const copy = {};
  for (const book of books) addPairs(copy, book, book.en);
  registerCopy(copy);
}
