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
  {
    id: 'noir-hard-light',
    label: '黑白硬光',
    reference: '《第三人》 · 卡罗尔·里德／罗伯特·克拉斯克',
    benefit: '用一道清楚的明暗边界表现对峙。观众能从人物走进光里、退回暗处或留住手中的物件，看到谁改变了决定。',
    opening: cue => `先以固定中景建立「${cue}」所在的空间，只保留一条可见的光线边界。`,
    palette: ['#0B0C0D', '#313236', '#67686D', '#B3B3B3', '#F1F0ED'],
    shots: [
      '在争执开始前交代双方站位，让主动的人跨过一道侧光。动作发生后，再切留在暗处的人的反应。',
      '采用单侧硬光，试拍时同步看黑白监视画面。道具需要辨认时补小块反光，让轮廓和手部动作分得开。',
    ],
    tradeoff: '黑白会丢失颜色作为线索的能力。若情节依赖红印、不同车票或其他色差，要用形状和位置补足信息。',
    resources: [
      { label: 'BFI ·《第三人》摄影与制作资料', url: 'https://www.bfi.org.uk/features/third-man-behind-scenes-carol-reed-angela-allen', kind: 'reference' },
      tools.kdenlive, tools.blender, skills.board,
    ],
    cues: [
      [6, /百叶窗|硬光|黑白胶片|条纹影子|venetian blinds|hard light/iu],
      [4, /逼他签|逼她签|索要签名|擦掉签名|撤回承诺|递上辞职信|逼问|声明|对峙|ultimatum|interrogation/iu],
      [3, /敲桌|按住纸|攥着纸|推开文件|撕碎合同|门脸只剩|带着影子/iu],
    ],
  },
  {
    id: 'warm-interior',
    label: '室内暖光',
    reference: '《花样年华》 · 王家卫／杜可风／李屏宾',
    benefit: '用人物之间的距离和物件的摆放表现亲密关系。把一次递、收或避让留在同一镜里，观众能先看到关系变化。',
    opening: cue => `让「${cue}」先出现在两人共享的空间里，然后拍清谁先靠近或把物件移到谁面前。`,
    palette: ['#2A2020', '#733E3B', '#A36C49', '#CA9F68', '#E8D6B7'],
    shots: [
      '用同一中景记录两轮对话。第二轮只改变椅子、杯子或人物手的位置，让观众能指出关系变化。',
      '让桌灯提供暖色主光，留一点窗边中性亮度分出人物。反打保持光源方向一致，留住接过物件前的停顿。',
    ],
    tradeoff: '暖光容易把所有动作读成和解。若一方在掩饰目的，保持可见的间距或回避视线，并用静音回看来核对。',
    resources: [
      { label: 'Criterion ·《花样年华》', url: 'https://www.criterion.com/films/198-in-the-mood-for-love', kind: 'reference' },
      tools.blender, tools.kdenlive, skills.board,
    ],
    cues: [
      [6, /餐桌对面|台灯亮着|关了顶灯|围桌|隔着餐桌|面对面坐下|across the dinner table|lamp-lit/iu],
      [4, /分给他|分给她|递过茶杯|换座位|挪开椅子|让出座位|搬过凳子|把杯子推|两只杯子/iu],
      [3, /同住|道歉|和好|隔桌|坐近一点|把手收回|替他夹菜|替她夹菜|未曾说出口/iu],
    ],
  },
  {
    id: 'sci-fi-geometry',
    label: '近未来几何空间',
    reference: '《2001太空漫游》 · 斯坦利·库布里克',
    benefit: '用重复的空间和操作流程建立世界规则。一处门锁、指示灯或机器回复开始出错时，观众能看见规则被打破。',
    opening: cue => `先用一个稳定的镜头交代「${cue}」怎样正常运转，再从同一轴线展示出现偏差的地方。`,
    palette: ['#1D2227', '#64717B', '#A4B0B4', '#E1E6E5', '#A34741'],
    shots: [
      '用中心透视交代人物到目标设备的路径，在相同构图下重复一次操作，第二次让一个门、灯或回应发生变化。',
      '用大面积漫射光交代几何空间，只给状态变化的位置留小块高饱和颜色。补拍手部和设备响应，核对动作顺序。',
    ],
    tradeoff: '空间奇观容易拉长铺垫。第二次操作要让规则改变或人物付出代价，竖屏画面里也要看清状态和动作。',
    resources: [
      { label: 'BFI ·《2001太空漫游》', url: 'https://www.bfi.org.uk/film/cefccdb2-b558-5623-9c17-72b4be7bd4c1/2001-a-space-odyssey', kind: 'reference' },
      tools.blender, skills.motion,
    ],
    cues: [
      [6, /气闸|休眠舱|太空舱|宇航服|空间站|合成人|机械臂|量子舱|airlock|space station|robotic arm/iu],
      [4, /人工智能|终端报错|权限被收回|生物识别|协议失效|应答灯|舱门|故障指示灯|biometric|system failure/iu],
      [3, /启动程序|校验失败|重复操作|状态灯|退出程序|接管系统|轨道站|倒计时|countdown/iu],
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
