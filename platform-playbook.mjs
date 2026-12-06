import { channelProfiles, marketProfiles } from './platform-playbook-data.mjs';

export const distributionChannels = {
  direct: { name: 'Private screening', labels: ['私下试读或送样', 'Private reader test or screener'] },
  ...channelProfiles,
};

export function marketKey(locale) {
  return Object.keys(marketProfiles).find(key => marketProfiles[key].locale === locale);
}

export function launchContext(hash) {
  const query = new URLSearchParams(String(hash).split('?')[1] ?? '');
  const market = query.get('market');
  const channel = query.get('channel');
  const route = query.get('route');
  if (!Object.hasOwn(marketProfiles, market) || !Object.hasOwn(distributionChannels, channel) ||
      !['development', 'distribution'].includes(route)) return null;
  return { market, channel, route };
}

export function launchLink(destination, market, channel, route) {
  return '#' + destination + '?' + new URLSearchParams({ market, channel, route });
}

export function shotTrialGoal({ market, channel, route }) {
  const profile = marketProfiles[market];
  const platform = distributionChannels[channel];
  const name = channel === 'direct' ? platform.labels : [platform.name, platform.name];
  if (route === 'distribution') {
    return [
      `${profile.label[0]} · ${name[0]}。核对观众能否在手机上读完字幕、看懂主角的选择与代价。成片台词和画面作为原始依据。`,
      `${profile.label[1]} · ${name[1]}. Check caption readability on mobile and whether viewers understand the choice and its cost. Preserve the source picture and dialogue.`,
    ];
  }
  return [
    `${profile.label[0]} · ${name[0]}。用可拍的动作或道具把开场冲突、主角的选择和代价交代清楚。逐项标出文化改写。`,
    `${profile.label[1]} · ${name[1]}. Show the opening conflict, the choice and its cost through visible action or props. Flag every cultural change.`,
  ];
}

export function localizationTask(context, index = 0) {
  const market = marketProfiles[context.market];
  const channel = distributionChannels[context.channel];
  const development = context.route === 'development';
  const lang = (zh, en) => index ? en : zh;
  const change = development
    ? lang('A 贴近原文，B 可以把解释改成动作或道具。标出两版与原文的差异。', 'Keep A close to the source. In B, try replacing exposition with action or a prop. Mark differences from the source.')
    : lang('A 贴近台词，B 压缩字幕。每行标原台词、译文与实际入出点。只保留输入中给出的时码，缺失处标待填。', 'Keep A close to the dialogue. Shorten subtitles in B. List source dialogue, localized line and supplied in/out times. Mark missing times as pending.');
  return [
    lang('AI 本地化试验任务 · 编辑先行复核', 'AI localization task · Editorial review required'),
    lang('目标语言：', 'Output locale: ') + market.locale,
    shotTrialGoal(context)[index],
    lang('输入：在下方粘贴获准使用的一场戏或成片字幕，标记稿件版本、章节或样片时码。', 'Input: paste one authorized scene or timed captions below. Identify the draft version and chapter or clip timecode.'),
    lang('任务：用目标语言生成 A、B 两版，两版保留同一人物、情节事实和结局。', 'Task: draft A and B in the target locale. Keep characters, story facts and outcomes constant.'), change,
    lang('复核：列出直接影响理解的称谓、关系和文化指涉，逐条标出原文依据。依据缺失时标待核。', 'Review: list forms of address, relationships and cultural references that affect comprehension. Cite the source line for each and flag missing evidence.'),
    ...(context.channel === 'direct' ? [] : [lang(
      `渠道素材：为 ${channel.name} 用目标语言拟一个片段标题、发布说明和指向下一集的引导。没有确认的观看入口用占位符，片段、音乐和字幕须复核公开使用范围。`,
      `Channel assets: draft a target-language clip title, caption and next-episode prompt for ${channel.name}. Leave unconfirmed viewing links as placeholders and verify public-use rights for clips, music and subtitles.`
    )]),
    lang('试读：请目标语言读者分别复述 A 和 B 的冲突、人物选择与代价，再选定一个版本。', 'Reader check: have target-language readers explain the conflict, choice and cost after trying A and B separately. Then select one version.'),
    ...(context.channel === 'direct' ? [] : [
      lang('平台试投：以通过试读的同一版本为底稿，按下面的方法单独测试一个变量。', 'Platform pilot: use the same reader-approved localization as the baseline and test a single variable.'),
      channel.test[index],
    ]),
    lang('市场假设：', 'Market hypothesis: ') + market.validate[index],
    lang('输入原文：［由编辑在确认权限后填写］', 'Source: [editor to supply authorized text]'),
  ].join('\n\n');
}
