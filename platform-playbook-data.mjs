export const channelProfiles = {
  youtube: {
    name: "YouTube Shorts",
    studio: { label: ["打开 YouTube Studio", "Open YouTube Studio"], url: "https://studio.youtube.com/" },
    summary: [
      "用免费竖屏片段测试故事开场。YouTube 的方形或竖屏 Shorts 最长可达 3 分钟，具体以频道适用规则为准。",
      "Test the story opening with a free vertical clip. Square or vertical YouTube Shorts can run up to three minutes, subject to the rules for the channel."
    ],
    test: [
      "用同一场戏剪两条 20–45 秒、时长相近的样片，只改开场。分别用动作和一句对白引出冲突。",
      "Cut two 20–45 second versions of the same scene at similar lengths. Change only the opening, using an action in one and a line of dialogue in the other."
    ],
    signals: [
      ["在同一频道、同等观测窗口比较继续观看比例和有效观看次数。", "Compare stayed-to-watch rate and engaged views on the same channel over equal observation windows."],
      ["从评论里记录观众把谁当作主角、是否看懂人物目标。", "Use comments to check whom viewers identify as the lead and whether they understand the lead's goal."]
    ],
    docs: [
      { label: ["YouTube 官方 · Shorts 格式与时长", "YouTube Help · Shorts format and length"], url: "https://support.google.com/youtube/answer/15424877?hl=en" },
      { label: ["YouTube 官方 · 观看数据口径", "YouTube Help · Performance metrics"], url: "https://support.google.com/youtube/answer/12220281?hl=en" }
    ]
  },
  tiktok: {
    name: "TikTok",
    distributionPortal: {
      label: ["打开 TikTok 短剧发行后台", "Open TikTok Drama Centre"],
      url: "https://drama.tiktok.com/",
      detail: ["完整剧集发行另有企业认证、审核与签约流程。", "Full series distribution has a separate business verification, review and contracting process."]
    },
    studio: { label: ["打开 TikTok Studio", "Open TikTok Studio"], url: "https://www.tiktok.com/tiktokstudio" },
    summary: [
      "用免费的单场片段测试观众是否看懂冲突、愿意追看下一集。TikTok 官方把完播或划走列为推荐考虑的用户互动。",
      "Use a free single-scene clip to test whether viewers understand the conflict and want another episode. TikTok lists finishing or skipping a video among the viewer interactions that inform its recommendations."
    ],
    test: [
      "让同一版片段在开头几秒就交代矛盾，制作时长相近的两个结尾。一个停在角色的选择前，一个给出选择，但保留后果。",
      "Make the conflict clear within the opening seconds, then cut two endings at similar lengths. Stop before the character's decision in one and show the decision without its consequences in the other."
    ],
    signals: [
      ["在同一账号、同等观测窗口比较可获得的观看时长和完播数据。", "Compare available watch-time and completion metrics on the same account over equal observation windows."],
      ["记录分享以及观众想知道下一集发生什么的真实评论。", "Record shares and actual comments that ask what happens in the next episode."]
    ],
    docs: [
      { label: ["TikTok 官方 · 内容推荐机制", "TikTok Help · Content recommendations"], url: "https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content" },
      { label: ["TikTok 官方 · 评论洞察", "TikTok Help · Comment insights"], url: "https://support.tiktok.com/en/using-tiktok/growing-your-audience/comment-insights-on-tiktok" },
      { label: ["TikTok 官方 · 2026 年《Screen Time》免费剧集案例", "TikTok Newsroom · Screen Time, a free-to-watch series"], url: "https://newsroom.tiktok.com/tiktok-bolsters-micro-series-content-with-first-of-its-kind-partnership-with-hoorae?lang=en" },
      { label: ["TikTok 商业帮助 · 短剧发行资格与方式", "TikTok for Business · How series publishing works"], url: "https://ads.tiktok.com/resources/help/article/how-to-publish-your-mini-drama-content?lang=en-GB" }
    ]
  }
};

export const marketProfiles = {
  us: {
    label: ["美国英语", "U.S. English"],
    locale: "en-US",
    audience: ["初测假设是美国英语观众能从角色的行动直接看懂冲突和代价。", "Test whether U.S. English-speaking viewers can infer the conflict and its stakes from the character's actions."],
    validate: ["请本地读者看片段后用一句话复述主角想要什么、失败会失去什么，再检查对白和字幕是否自然。", "Ask local readers to restate the lead's goal and what failure would cost, then check for natural dialogue and captions."],
    marketDataSource: { label: ["同业上架样本 · ReelShort 美国商店英语页", "Storefront example · ReelShort U.S. English listing"], url: "https://apps.apple.com/us/app/reelshort-stream-drama-tv/id1636235979" }
  },
  uk: {
    label: ["英国英语", "U.K. English"],
    locale: "en-GB",
    audience: ["初测假设是保留原片设定的同时，英国英语措辞能让人物关系和语气更清楚。", "Test whether U.K. English wording makes character relationships and tone clearer while keeping the original setting."],
    validate: ["请英国本地读者对照两个译本，标出容易误听的称呼、语气和与剧情有关的制度术语。", "Ask U.K. readers to compare two translations and flag confusing forms of address, shifts in tone and plot-relevant institutional terms."],
    marketDataSource: { label: ["同业上架样本 · ReelShort 英国商店英语页", "Storefront example · ReelShort U.K. English listing"], url: "https://apps.apple.com/gb/app/reelshort-stream-drama-tv/id1636235979" }
  },
  es: {
    label: ["拉美西语 · 墨西哥试点", "Latin American Spanish · Mexico pilot"],
    locale: "es-MX",
    audience: ["先在墨西哥验证：保留原片人物与设定，解释必要的关系线索后，剧情能否被独立看懂。", "Start in Mexico and test whether viewers can follow the story with its original cast and setting plus a small number of cues about relationships."],
    validate: ["请墨西哥本地读者检查称呼、关系线索和字幕阅读速度，然后复述冲突。把结果记录为墨西哥试点反馈。", "Ask readers in Mexico to check forms of address, relationship cues and subtitle speed, then retell the conflict. Record the findings as Mexico pilot feedback."],
    marketDataSource: { label: ["同业上架样本 · ReelShort 墨西哥商店西语页", "Storefront example · ReelShort Mexico listing in Spanish"], url: "https://apps.apple.com/mx/app/reelshort-miniseries-ya/id1636235979" }
  },
  br: {
    label: ["巴西葡语", "Brazilian Portuguese"],
    locale: "pt-BR",
    audience: ["初测假设是巴西葡语的日常措辞能让原片的人物意图更易懂。", "Test whether everyday Brazilian Portuguese wording makes the original characters' intentions easier to follow."],
    validate: ["让巴西读者静音看片，检查手机上的换行、称呼和反转是否能从字幕读懂。", "Ask readers in Brazil to watch on a phone with sound off and check line breaks, forms of address and whether the captions make the twist clear."],
    marketDataSource: { label: ["同业上架样本 · ReelShort 巴西商店葡语页", "Storefront example · ReelShort Brazil listing in Portuguese"], url: "https://apps.apple.com/br/app/reelshort-stream-drama-tv/id1636235979" }
  }
};

export const exportCases = [
  {
    id: "mangotv-summer-sweetheart",
    title: "《我的夏日甜心》 · My Summer Sweetheart",
    caption: [
      "国产普通话短剧 · 2023 年芒果 TV 短剧账号在 YouTube 发布标注英文字幕的首集。",
      "Mainland Chinese Mandarin drama · In 2023, MangoTV's short-drama channel posted episode one on YouTube with English subtitles."
    ],
    takeaway: [
      "保留原版表演，为海外观众准备一集可独立看懂的字幕样片，验证人物关系和开场冲突。",
      "Keep the original performances. Use one subtitled episode as a self-contained sample to test whether international viewers understand the relationships and the opening conflict."
    ],
    sources: [
      { label: ["芒果 TV 国际版 · 剧集信息", "MangoTV International · Series details"], url: "https://w.mgtv.com/b/573545/19587519.html?lang=en" },
      { label: ["芒果 TV 官方 YouTube · 英字幕首集", "MangoTV on YouTube · English-subtitled first episode"], url: "https://www.youtube.com/watch?v=8bUki_RQe7s" }
    ]
  },
  {
    id: "reelshort-billionaire-husband",
    title: "The Double Life of My Billionaire Husband",
    caption: [
      "美国市场英语原创 · 中国资本支持的 Crazy Maple Studio 旗下 ReelShort 于 2023 年在 YouTube 发布片段，邀请观众到官网或 App 观看正片。App 有内购。",
      "English-language original for the U.S. market · ReelShort, from Chinese-backed Crazy Maple Studio, shared a YouTube clip in 2023 that directed viewers to its site or app for the full show. The app offers in-app purchases."
    ],
    takeaway: [
      "分别验证公开片段能否引起追更兴趣，以及观众是否愿意去剧集平台继续看。",
      "Test whether a public clip creates interest in the next installment, then measure separately whether viewers continue on the series platform."
    ],
    sources: [
      { label: ["ReelShort 官方 · 英语原版剧集", "ReelShort · English-language original"], url: "https://www.reelshort.com/movie/the-double-life-of-my-billionaire-husband-65a8cec883959aedd8001107" },
      { label: ["ReelShort 官方 YouTube · 公开片段", "ReelShort on YouTube · Public clip"], url: "https://www.youtube.com/watch?v=3MfJErTHswI" },
      { label: ["ReelShort 官方 TikTok 账号", "ReelShort's TikTok account"], url: "https://www.tiktok.com/@reelshortapp" },
      { label: ["美国 App Store · 应用内购买", "U.S. App Store · In-app purchases"], url: "https://apps.apple.com/us/app/reelshort-stream-drama-tv/id1636235979" },
      { label: ["TIME · 制作公司背景", "TIME · Studio background"], url: "https://time.com/6979994/crazy-maple-studio/" }
    ]
  },
  {
    id: "mewatch-starlight-dreams",
    title: "《一梦枕星河》 · A Lullaby Of Starlight And Dreams",
    caption: [
      "国产普通话短剧 · 2024 年 6 月上线新加坡媒体平台 mewatch，平台节目页以中英文呈现片名。",
      "Mainland Chinese Mandarin drama · The series launched on Singapore's mewatch in June 2024. The distributor lists the title in English and Chinese."
    ],
    takeaway: [
      "面向地区发行方，准备本地化片名、梗概和分集信息，并按拟发行地区单独确认版权范围。",
      "For a regional distributor, prepare a localized title, synopsis and episode list, and confirm release rights for each proposed territory."
    ],
    sources: [
      { label: ["新加坡 mewatch · 节目页", "Singapore's mewatch · Series listing"], url: "https://www.mewatch.sg/show/A-Lullaby-Of-Starlight-And-Dreams-464201" },
      { label: ["苏州广电总台 · 上线报道", "Suzhou Broadcasting · Release report"], url: "https://news.2500sz.com/doc/2024/06/26/1090841.shtml" }
    ]
  }
];
