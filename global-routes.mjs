import {marketProfiles} from './platform-playbook-data.mjs';
import {distributionChannels, marketKey} from './platform-playbook.mjs';

export const globalRoutes = {
  development: {
    name:['原作本地化开发','Develop a local adaptation'],
    asset:['故事原稿或剧本','Manuscript or screenplay'],
    recipient:['目标语言市场的竖屏剧开发制片人','Development producer for vertical drama in the target language market'],
    materials:['一页目标语言梗概、一场可定位的原文、当地试写与制作限制。','One-page target-language pitch, one source scene, a localized scene test and production constraints.'],
    test:['让当地读者独立复述主角的选择和代价。若必须解释称谓或制度才能看懂，试用动作或道具重写，再请读者复述。','Ask a local reader to explain the choice and its cost without prompting. If a family role or institution obscures the stakes, try a visible action or prop and repeat the readback.'],
    rights:['核对译写、目标地区改编、媒介和向具名买方展示选段的范围。','Check translation, local adaptation, medium and permission to disclose the scene to the named buyer.'],
    decision:['索样、约试写或说明暂缓原因','Request a sample, commission a scene test or document a pass'],
  },
  distribution: {
    name:['成片译配发行','Localize a finished series'],
    asset:['已有成片、母版及集目','Finished episodes, masters and an episode list'],
    recipient:['目标地区的发行采购或本地化负责人','Territorial acquisitions or localization manager'],
    materials:['样集、带时码的字幕样张、集数与时长、可授权地区和语言窗口。','A screener, a timed subtitle sample, episode runtimes and available licensing territories and language windows.'],
    test:['让当地观众用手机看同一段样片，记录读不完字幕或误解人物关系的时码，再验证修订后的字幕或配音。','Have a local viewer watch the same clip on a phone. Log timecodes where a line is hard to read or a relationship is misunderstood, then retest revised captions or dubbing.'],
    rights:['核对成片发行、配音与字幕、音乐和可放映的语种、地区、期限。','Check distribution of the finished series, dubbing, subtitling, music clearance, languages, territories and dates.'],
    decision:['申请样集、要求补交素材或反馈授权窗口','Request a screener, ask for missing assets or respond on licensing windows'],
  },
};

export function routeBrief(route,market,work,note,examples,channel='direct') {
  const plan=globalRoutes[route];
  const profile=marketProfiles[marketKey(market)];
  const platform=distributionChannels[channel];
  return ['International development worksheet · Internal',work,'Market · '+profile.label[1],'Route · '+plan.name[1],
    'Required starting material · '+plan.asset[1],'Buyer role · '+plan.recipient[1],'Prepare · '+plan.materials[1],
    'Reader or viewer test · '+plan.test[1],'Audience hypothesis · '+profile.audience[1],
    ...(profile.marketDataSource ? ['Storefront evidence · '+profile.marketDataSource.label[1]+' · '+profile.marketDataSource.url] : []),
    'Market-specific check · '+profile.validate[1],'Pilot channel · '+(platform.labels?.[1] ?? platform.name),
    ...(platform.test ? ['Channel test · '+platform.test[1], ...platform.docs.map(source=>'Platform reference · '+source.label[1]+' · '+source.url)] : []),
    ...(route==='distribution' && platform.distributionPortal ? [
      'Series distribution · '+platform.distributionPortal.label[1]+' · '+platform.distributionPortal.url,
      platform.distributionPortal.detail[1],
    ] : []),
    'Rights to confirm · '+plan.rights[1],'Decision requested · '+plan.decision[1],
    'Editor note (original language) · '+(note.trim() || 'Pending editorial input.'),
    ...examples.map(c=>'Case reference · '+c.title+' · '+c.source.url),
    'Confirm the actual buyer, materials and permissions before making contact.'].join('\n\n');
}
