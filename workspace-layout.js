import {registerCopy} from './language.js';

registerCopy({
  '稿件审阅':'Manuscript review', '打开项目库':'Open projects', '打开任务模板':'Open task templates',
  '作者投稿':'Submit a story',
  '素材分类':'Browse collections', '研究与开发工具':'Research and development tools',
  '试做方案与制作规格':'Pilot format and production setup', '评估依据与规则指数':'Evidence and scoring methods',
  '复审与选片会':'Second reads and selection meetings', '导出':'Export',
  '初筛校准':'Screening calibration','登记整稿盲评':'Log a blind manuscript review',
  '直接输入正文':'Enter text manually',
});

const editor=document.getElementById('manuscript-editor');
const manual=document.getElementById('manuscript-manual');
editor.classList.add('has-entry-choice');
manual.onclick=()=>{
  editor.classList.add('manual-entry');
  document.getElementById('story').focus();
};

// Opening an existing batch from a producer decision also opens the surrounding tools.
document.addEventListener('selection:return',()=>{
  document.getElementById('screening-more').open=true;
});
