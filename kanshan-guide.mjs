const routes = {
  intake: ['#exchange-submit', '作者投稿', 'Author submission'],
  screening: ['#screening', '来稿初筛', 'Manuscript screening'],
  scenes: ['#scene-review', '双人独立选场', 'Independent scene review'],
  brief: ['#cooperation', '采购提案', 'Acquisition proposal'],
  feedback: ['#decisions', '送审与试改', 'Review and trial records'],
  practice: ['#first-review', '样稿初审', 'Sample editorial review'],
  research: ['#resources', '资料与工具', 'Resources and tools'],
  overseas: ['#global-desk', 'AI 出海工作台', 'AI international launch desk'],
};

export const supportTopics = {
  start: {
    question: ['怎么跑完整流程？', 'How do I run the full workflow?'],
    reply: ['作者先下载私下投稿包，编辑在「来稿初筛」导入。需要补章时，在同一投稿下发出请求并接收新版。复核后做双人选场，把采纳段带到采购提案，导出中英文收件人副本，实际交付后登记送审并录入各版反馈。', 'The author downloads a private submission package for the editor to import into Manuscript screening. If more chapters are needed, request and receive them under that submission. After reviewing the new version, adopt a passage from independent scene review, export the Chinese and English recipient copies, and record each delivery and its feedback.'],
    links: ['intake', 'practice'],
    next: 'intake',
  },
  intake: {
    question: ['怎么私下投稿？', 'How do I submit privately?'],
    reply: ['在「作者投稿」填写作品名称和署名，选择原稿，点「下载私下投稿包」。文件包含原稿和投稿编号，请私下交给编辑，由编辑在「来稿初筛」导入。', 'In Author submission, enter the title and byline, select the manuscript, and download the private submission package. It contains the original and submission ID. Share it privately with your editor for import into Manuscript screening.'],
    links: ['intake', 'screening'],
    next: 'screening',
  },
  public: {
    question: ['怎么公开投稿？', 'How do I submit publicly?'],
    reply: ['在「作者投稿」填写可公开的梗概，核对公开权限，再点「准备投稿草稿」并按页面提示操作。仅需要编辑初评时，可以留空直接上架许可。完整原稿、联系方式和许可文件请通过私下渠道交接。', 'In Author submission, provide a public synopsis, confirm your permission to share it, and choose Prepare submission draft. Follow the on-screen instructions. Leave the direct listing permission unchecked for editorial review only. Share the manuscript, contact details, and permission documents privately.'],
    links: ['intake'],
    next: 'screening',
  },
  screening: {
    question: ['编辑怎么接收来稿？', 'How does an editor receive a submission?'],
    reply: ['在「来稿初筛」点「导入并保存来稿」，选择作者交来的私下投稿包。打开来稿，结合原文位置写下判断依据。已有投稿编号的补章请从原稿的索章记录接收。', 'In Manuscript screening, choose Import and save manuscripts and select the author’s private submission package. Open the manuscript and record the evidence for your decision. For supplements with an existing submission ID, use the material request on the original.'],
    links: ['screening'],
    next: 'supplement',
  },
  supplement: {
    question: ['怎么索章和接收补章？', 'How do I request and receive more chapters?'],
    reply: ['在「来稿初筛」打开原来稿，填写需补读的章段和待核问题，保存判断。预览初筛简报，点「下载给作者的补章请求」并私下交给作者。收到文件后，在同一条请求下选择「追加新章段」或「完整新稿」，再点「接收补章并复核」。', 'Open the original in Manuscript screening, fill in the passages and questions, then save the decision. In the screening brief preview, download the request for the author and share it privately. When the file arrives, use the same request, choose appended chapters or a complete manuscript, and select Receive supplement for review.'],
    links: ['screening', 'scenes'],
    next: 'scenes',
  },
  scenes: {
    question: ['怎么做双人选场？', 'How does independent scene review work?'],
    reply: ['在「双人独立选场」选择当前稿件版本，让编辑 A、B 分别提交选段和理由。两份都提交后再对看，采纳一段带到采购提案。可以先用公版样稿练习。', 'Choose the current manuscript version in Independent scene review. Have editors A and B each submit a passage with their rationale. Compare the submissions once both are in, then adopt one for the acquisition proposal. A public-domain sample is available for practice.'],
    links: ['scenes', 'brief'],
    next: 'brief',
  },
  brief: {
    question: ['怎么导出中英文简报？', 'How do I export Chinese and English briefs?'],
    reply: ['打开「采购提案」，逐份核对接收方和选段分享权限。中文稿从采购提案导出，英文稿展开同页「海外采购简报」填写英文内容并下载。需要交给接收方时，请下载对应的收件人副本。', 'Open Acquisition proposal and check the recipient and passage-sharing permissions for each brief. Export the Chinese proposal there. To prepare English, expand International acquisition brief on the same page, fill in the English fields, and download it. Use the corresponding recipient copy for delivery.'],
    links: ['brief', 'feedback'],
    next: 'feedback',
  },
  feedback: {
    question: ['怎么登记送审和反馈？', 'How do I record delivery and feedback?'],
    reply: ['私下交付实际下载的收件人副本后，在「送审与试改」核对对应语言、版本和接收方，登记「确认已送审」。收到制片反馈后，打开对应的送审条目填写。练习请保留「演练」勾选。', 'After privately delivering the downloaded recipient copy, check the language, version, and recipient in Review and trial records, then confirm the delivery. Record the producer’s reply on the matching entry. Keep Practice selected for a rehearsal.'],
    links: ['feedback', 'brief'],
  },
  status: {
    question: ['到哪里查我的进度？', 'Where can I check my progress?'],
    reply: ['编辑可在导入稿件的浏览器里打开「来稿初筛」查稿件版本和补章复核，在「送审与试改」查已登记反馈。作者可凭私下投稿包里的编号向收稿编辑核对。跨浏览器或设备时，请让原操作人核对本机记录或导出的文件。', 'Editors can check manuscript versions and supplement reviews in the browser used for intake, and look up recorded feedback in Review and trial records. Authors can ask their editor to check using the ID in the private package. On another device or browser, ask the original operator to check their local records or exports.'],
    links: ['screening', 'feedback'],
  },
  practice: {
    question: ['哪里能先用样稿试试？', 'Where can I try this with a sample?'],
    reply: ['打开原创样稿《末场放映》选一场戏，展开原文，记录理由，再下载练习初审单。想练习双人选场，可以在选场页选择公版样稿《孔乙己》。', 'Open the original sample The Last Screening, choose a scene, read the source, and record your rationale before downloading the practice review. For independent scene review, try the public-domain sample Kong Yiji.'],
    links: ['practice', 'scenes'],
    next: 'screening',
  },
  research: {
    question: ['去哪查案例和知乎资料？', 'Where can I find case studies and Zhihu research?'],
    reply: ['「资料与工具」可以打开改编研究库、镜头对照和知乎每日线索。如工作台已配置服务端，还可以从资料页进入知乎题材检索，查询可公开的关键词。', 'Resources and tools links to adaptation case studies, shot comparisons, and daily Zhihu leads. When the studio server is configured, the Zhihu research page can search public topic keywords.'],
    links: ['research'],
  },
  overseas: {
    question: ['怎么用 YouTube 或 TikTok 做出海试投？', 'How can I plan an international pilot on YouTube or TikTok?'],
    reply: ['在「AI 出海工作台」选目标市场、原作开发或成片译配，再选试投渠道。下载本地化任务，用同一场戏做两版试读。选定一版后按平台工作单试投，由运营人在 Studio 上传并查看结果。做美国或英国英语的原作开发时，也可以把试投方案应用到当前选段的英文采购简报。', 'In AI international launch desk, choose a target market, a development or localization route, and a pilot channel. Download the localization task and test two versions of the same scene. Select one version, then use the platform worksheet and Studio to publish and review the pilot. For US or UK English development, you can also add the pilot plan to the English brief for your selected passage.'],
    links: ['overseas', 'brief'],
    next: 'brief',
  },
  human: {
    question: ['怎么找人工？', 'How can I get human help?'],
    reply: ['来稿、授权和送审结果请通过已有渠道联系对接编辑或制片人。遇到界面问题，可以把页面名称、操作步骤和报错发给工作台维护者，截图前遮住原稿和个人信息。', 'For manuscript, rights, or review decisions, contact your editor or producer through your existing channel. For a site problem, share the page name, steps, and error with the studio maintainer. Redact your manuscript and personal information before taking screenshots.'],
    links: [],
  },
  unknown: {
    reply: ['我没找到对应的工作台操作。可以说一下你在哪一步、想完成什么，比如「怎么接收补章」或「英文简报在哪里下载」。', 'I couldn’t match that to a studio action. Which step are you on, and what are you trying to do? For example, “How do I receive a supplement?” or “Where can I download the English brief?”'],
    links: [],
  },
};

const matchers = [
  ['human', /人工|联系客服|维护者|human (?:help|support|agent)|contact (?:the )?(?:support|editor)|talk to (?:a person|someone)/iu],
  ['start', /全流程|完整流程|全程|闭环|从(?:私下)?(?:投稿|来稿).{0,6}(?:到|开始)|(?:full|whole|entire) (?:workflow|process)|end.to.end/iu],
  ['status', /(?:我|哪|查|看|什么)[^。！？]{0,12}(?:进度|状态)|到哪一步|审到哪|(?:投稿|稿件|来稿).*(?:收到了|通过了|找不到|没收到)|换(?:了)?(?:台|个)?(?:电脑|浏览器|设备)|刷新.*(?:看不到|找不到|还在|没有|丢)|(?:check|where).*?(?:progress|status)|(?:my|submission|review) (?:progress|status)|another (?:browser|device)|lost .*after refresh/iu],
  ['practice', /样稿|孔乙己|末场放映|\bsample\b|\bpractice\b|\brehearse\b/iu],
  ['supplement', /补[章稿交]|索章|追加章|新增章|补充章节|\bsupplements?\b|(?:more|missing|additional) chapters?|request chapters?/iu],
  ['feedback', /反馈|登记送审|确认已送审|送审(?:记录|台账)|制片.{0,4}回[复信]|\bfeedback\b|record (?:a |the )?delivery|review (?:and trial )?records/iu],
  ['overseas', /出海|\byou\s*tube\b|\btik\s*tok\b|(?:international|overseas) (?:launch|pilots?)|(?:墨西哥|巴西).{0,8}(?:试读|字幕|本地化|短剧)/iu],
  ['brief', /简报|英文[版稿]|中英文|采购提案|本地化|(?:acquisition|english|chinese|recipient|bilingual) (?:proposal|copy|brief)s?|\bbriefs?\b|\blocali[sz]ation\b/iu],
  ['scenes', /选场|两(?:位|个)编辑|采纳.*(?:段|场)|选(?:取)?段落|\bballots?\b|(?:choose|pick|adopt|select|compare).*?(?:scenes?|passages?)|scene review/iu],
  ['public', /公开.*(?:投稿|上架|发布)|发布投稿|直接上架|submit publicly|public (?:listing|submission)|publish (?:my|a|the) (?:work|submission)/iu],
  ['screening', /初筛|入库|导入.*(?:稿|文件)|(?:投稿包|来稿|文件).*导入|接收.*(?:投稿|来稿)|编辑.*(?:接收|收稿)|(?:receive|import).*?(?:submission|manuscript|package)|manuscript screening/iu],
  ['intake', /投稿|投[个一]?稿|提交.*(?:原稿|小说|故事)|(?:下载|导出).*投稿包|\bsubmit\b|submission package|send (?:my|the) manuscript/iu],
  ['research', /知乎.*(?:检索|搜索|资料)|查.*(?:案例|资料)|镜头对照|题材检索|case studies|zhihu (?:research|search)|resources and tools/iu],
  ['feedback', /送审|\bdelivery\b|send .*for review/iu],
];

const pageTopics = {
  exchange: ['intake', 'start', 'overseas'],
  'author-intake': ['intake', 'public', 'screening'],
  screening: ['screening', 'supplement', 'scenes'],
  workbench: ['scenes', 'supplement', 'brief'],
  'scene-review': ['scenes', 'brief', 'supplement'],
  cooperation: ['brief', 'feedback', 'scenes'],
  decisions: ['feedback', 'status', 'brief'],
  'first-review': ['practice', 'screening', 'scenes'],
  'buyer-desk': ['brief', 'scenes', 'feedback'],
  'global-desk': ['overseas', 'brief', 'research'],
  research: ['research', 'practice', 'intake'],
};

export function supportSuggestions(pane) {
  return pageTopics[pane] ?? ['intake', 'start', 'practice'];
}

export function resolveSupport(question, { pane, previous } = {}) {
  const text = question.normalize('NFKC').trim();
  const direct = matchers.find(([, pattern]) => pattern.test(text));
  if (direct) return direct[0];
  if (/^(?:(?:那|请问)[,，\s]*)?(?:然后呢|接下来(?:怎么办|做什么)?|下一步(?:呢|做什么|怎么做)?|what(?:'s| is| comes) next|next step)[?？。!！.]*$/iu.test(text)) {
    return supportTopics[previous]?.next ?? (previous ? 'start' : supportSuggestions(pane)[0]);
  }
  if (/^(?:这里怎么(?:用|做)|how does this page work)[?？。!！.]*$/iu.test(text)) return supportSuggestions(pane)[0];
  if (/^(?:这(?:个|一步)怎么(?:用|做)|怎么(?:用|做)|how (?:does this work|do i (?:do|use) (?:it|this)))[?？。!！.]*$/iu.test(text)) {
    return previous ?? supportSuggestions(pane)[0];
  }
  return 'unknown';
}

export function supportLinks(topic) {
  return supportTopics[topic].links.map(key => routes[key]);
}
