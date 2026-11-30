const tools = {
  kdenlive: { label: 'Kdenlive · 剪辑与调色', url: 'https://github.com/KDE/kdenlive', kind: 'tool' },
  blender: { label: 'Blender · 机位与灯光预演', url: 'https://github.com/blender/blender', kind: 'tool' },
  krita: { label: 'Krita · 纸感背景与绘画', url: 'https://github.com/KDE/krita', kind: 'tool' },
  opentoonz: { label: 'OpenToonz · 二维逐帧动画', url: 'https://github.com/opentoonz/opentoonz', kind: 'tool' },
};

const skills = {
  motion: { label: 'Remotion Best Practices · 动态分镜时序', url: 'https://github.com/remotion-dev/skills/blob/main/skills/remotion-best-practices/SKILL.md', kind: 'skill' },
  board: { label: 'Canvas Design · 静态风格板', url: 'https://github.com/anthropics/skills/blob/main/skills/canvas-design/SKILL.md', kind: 'skill' },
};

const directions = [
  {
    id: 'urban-flow',
    label: '都市流动影像',
    reference: '《重庆森林》 · 王家卫',
    benefit: '抓住人物与城市的速度差。移动的背景能让短暂停顿、擦肩和犹豫变得可见。',
    opening: cue => `选一个能承载「${cue}」的前景做遮挡，让人物走进或离开画面。`,
    palette: ['#122526', '#147D78', '#DBC177', '#CF624A', '#E6DDCA'],
    shots: [
      '先跟人物移动，再停机位让背景继续流动，关键表情留一个稳定的中近景。',
      '用店面、窗外和街灯做在场光源。给背景一点拖影，尽量看清眼神和五官。',
    ],
    tradeoff: '短处留给遮挡、拖影和快切。持续使用会遮住对白和动作，重要叙事点需要干净的镜头。',
    resources: [
      { label: 'Janus Films ·《重庆森林》', url: 'https://www.janusfilms.com/films/1030', kind: 'reference' },
      tools.kdenlive, skills.motion,
    ],
    cues: [
      [4, /霓虹|灯牌|灯箱|橱窗|红绿灯|便利店|快餐店|唱片店|旺角|九龙|neon|storefront/iu],
      [3, /地铁|闸机|出租车|末班车|最后一班|天桥|车流|subway|taxi/iu],
      [3, /擦肩(?:而过)?|挤过|挤进|赶上|人群涌|穿过人群|穿街|匆匆|横穿|rush(?:es|ed)? past/iu],
      [2, /雨夜|雨幕|雨水倒映|湿漉漉|街灯|夜色|夜班|车窗|反光/iu],
      [1, /漫无目的|独自|错过|余光|走神|心事/iu],
    ],
  },
  {
    id: 'urban-documentary',
    label: '城市纪实',
    reference: '《站台》 · 贾樟柯',
    benefit: '让表演、人物所做的事和真实空间共同叙事，保留生活里没有被强调的小动作。',
    opening: cue => `在与「${cue}」有关的原文动作开始前入镜，动作做完以后再切。`,
    palette: ['#383831', '#687062', '#94857A', '#B6AF93', '#D9D3BE'],
    shots: [
      '以平视中景或固定全景交代人和场所。只有动作或关系变了，才切近景。',
      '用现场窗光或漫反射补光，保留脚步、交谈、器物等环境声。',
    ],
    tradeoff: '现场感依靠具体动作和空间信息。实质推进太少时，长镜头会稀释注意力。',
    resources: [
      { label: 'trigon-film ·《站台》', url: 'https://trigon-film.org/en/films/platform-zhantai/', kind: 'reference' },
      tools.kdenlive, skills.motion,
    ],
    cues: [
      [5, /摊主|菜摊|菜市场|早市|修车摊|工地|厂房|收银台|小卖部|修鞋铺|流水线|送外卖|换班|market stall|factory floor/iu],
      [3, /称重|讨价还价|装货|卸货|找零|收摊|摆摊|扫码|打卡|清点|卸下|交接班|公车站/iu],
      [2, /社区|楼道|工位|同事|房租|房贷|物业|开门营业|下岗|通勤|广播|巷口|邻居/iu],
      [1, /常客|路人|住户|正午|正午的太阳|清早|工作|排队/iu],
    ],
  },
  {
    id: 'suspense-cold',
    label: '悬疑冷光',
    reference: '《后窗》 · 阿尔弗雷德·希区柯克',
    benefit: '控制观众能看到的空间和信息量，让遗漏、反常的细节或视线死角成为悬念。',
    opening: cue => `把「${cue}」放进受限视线中。先让观众知道人物看向哪里，再露出最关键的一部分。`,
    palette: ['#0A171D', '#233A43', '#536B71', '#87A4AC', '#CCA677'],
    shots: [
      '用人物视线和门框、窗边或遮挡物交代可见范围，然后切证据或异常细节。',
      '让一个冷色实用光源主导空间，关键线索给可读亮度。用一处暖色衬托被注意的地方。',
    ],
    tradeoff: '过暗会让线索不可读。前后镜头要能重建空间关系，冷色只服务于这段的局部选择。',
    resources: [
      { label: 'Universal Pictures ·《后窗》', url: 'https://www.universalpicturesathome.com/movies/rear-window', kind: 'reference' },
      tools.blender, skills.board,
    ],
    cues: [
      [5, /监控录像|监控|指纹|血迹|凶手|嫌疑人|尸体|命案|密室|报警|不在场|surveillance|suspect|fingerprints?/iu],
      [4, /不翼而飞|失踪|反锁|陌生来电|陌生号码|匿名短信|被人(?:动|碰|擦)过|有人(?:动|擦)过|多出一|窗帘后|掉包|假身份|听见脚步|失联/iu],
      [3, /一闪而过|证据|真相|却不见|没有回音|不该出现|密码|记录被删|门缝|探照灯|不寻常|留下一|对不上/iu],
      [2, /坏掉的灯|停电|空荡|静得|走廊|楼梯间|黑暗|后门|掉在地上|呼吸声|阴影/iu],
    ],
  },
  {
    id: 'watercolor-daily',
    label: '日常水彩手绘',
    reference: '《岁月的童话》 · 高畑勋',
    benefit: '用纸纹、柔和的光和少量动作表现体感、照顾和回忆。水彩是这段的媒介选择。',
    opening: cue => `围绕「${cue}」做一张有留白的画面，在手部或物件上保留可辨的动作。`,
    palette: ['#ECE2CC', '#BEAA7B', '#B7B99A', '#94A98D', '#D9AA93'],
    shots: [
      '把人物、近处物件和窗外景分为三层，只动画化一两件事。先做稳定的远景，再切局部。',
      '用漫射日光和浅阴影。道具可以有清晰笔触，背景边缘适当留白。',
    ],
    tradeoff: '柔化轮廓会降低小字、道具线索和强冲突的可读性。涉及信息传递时给一帧清晰构图。',
    resources: [
      { label: 'Studio Ghibli ·《岁月的童话》', url: 'https://www.ghibli.jp/works/omoide/', kind: 'reference' },
      tools.krita, tools.opentoonz, skills.board,
    ],
    cues: [
      [4, /煮粥|晾衣|浇花|缝补|煮汤|烤面包|泡茶|剥橘子|递一杯|叠衣服|喂猫|种花|捡起花瓣|抚摸|烹茶|kneads?|bakes?/iu],
      [3, /外婆|奶奶|祖母|童年|老照片|毕业照|小时候|儿时|久违|妈妈的手|故乡|grandmother|childhood/iu],
      [3, /晨光|斜阳|午后|阳光落|日光|炊烟|纸页|风吹动|棉被|初夏|晚霞|厨房|芦苇|田埂|蒸汽|steam/iu],
      [1, /轻轻|慢慢|温柔|安心|暖意|安静|等雨停|一阵风/iu],
    ],
  },
  {
    id: 'period-blocking',
    label: '古装空间调度',
    reference: '《大红灯笼高高挂》 · 张艺谋',
    benefit: '用门槛、座次和人物朝向表现身份关系。即使还没开口，观众也能看到谁有权走近。',
    opening: cue => `用「${cue}」所处的空间定出轴线，先拍清人物如何进门、落座或被挡在门外。`,
    palette: ['#271F22', '#645645', '#A29279', '#9C352A', '#E7BE79'],
    shots: [
      '先以固定全景或纵深构图建立站位。给越过门槛、交换物件或打破对称的动作独立镜头。',
      '灯笼、烛火等暖光聚在行动区域，环境保留较冷或中性的暗部，明确人物层次。',
    ],
    tradeoff: '居中构图需要承担秩序和权力信息。只追求整齐和红色会让主动行动与关系变化变弱。',
    resources: [
      { label: 'TIFF · 张艺谋作品资料', url: 'https://assets.ctfassets.net/22n7d68fswlw/69lfRXyFgsYcim8iSoYmMq/45f1f78c3095038ec4c5b40c5a92e5a9/4th_and_5th_FILMOGRAPHY3_2.pdf', kind: 'reference' },
      tools.blender, skills.board,
    ],
    cues: [
      [6, /圣旨|宫女|皇后|王妃|太子|妃嫔|殿下|府邸|县衙|祠堂|内侍|长公主|侯府|丫鬟|夫人赐|红盖头|密诏|朝服|宫门|古装|imperial court/iu],
      [4, /府门|中堂|正殿|拜堂|跪拜|行礼|内院|前院|回廊|仪仗|庭院|请安|正房|灯笼|烛台|榻上|朱门/iu],
      [3, /门槛|绕过屏风|匾额|廊下|屏风|石阶|烛火|卷帘|座次|穿堂|门帘|廊檐/iu],
      [1, /青石板|门扇|柱子|影壁|祖训|雕花|丝绸/iu],
    ],
  },
];

function inspect(direction, source) {
  const hits = new Map();
  for (const [weight, pattern] of direction.cues) {
    const term = pattern.exec(source)?.[0];
    if (term) hits.set(term, Math.max(hits.get(term) ?? 0, weight));
  }
  return { direction, matched: [...hits.keys()], strength: [...hits.values()].reduce((sum, weight) => sum + weight, 0) };
}

function present({ direction, matched }, startingPoint = false) {
  const { id, label, reference, benefit, opening, palette, shots, tradeoff, resources } = direction;
  const evidence = matched.length ? `原文出现${matched.map(term => `「${term}」`).join('、')}。` : '';
  const intro = startingPoint ? '选段证据有限。可先把人、动作和场所交代清楚。' : '';
  return {
    id, label, reference, reason: `${evidence}${intro}${benefit}`, palette: [...palette],
    shots: matched.length ? [opening(matched[0]), ...shots] : [...shots],
    tradeoff, resources: resources.map(resource => ({ ...resource })), matched: [...matched],
  };
}

export function listDirections() {
  return directions.map(direction => present({ direction, matched: [] }));
}

export function suggestDirections(text) {
  const source = typeof text === 'string' ? text : '';
  const ranked = directions.map(direction => inspect(direction, source)).sort((left, right) => right.strength - left.strength);
  const broadStartingPoint = ranked[0].strength < 4;
  if (broadStartingPoint) {
    const index = ranked.findIndex(({ direction }) => direction.id === 'urban-documentary');
    ranked.unshift(...ranked.splice(index, 1));
  }
  return ranked.map((item, index) => present(item, broadStartingPoint && index === 0));
}
