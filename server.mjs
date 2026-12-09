import { prepareChapterReview, validateChapterReview, chapterReviewInstruction } from './chapter-review.mjs';
import { requestSceneJSON } from './ark-review.mjs';
import { draftLocalization } from './localization-draft.mjs';
import { readFile } from 'node:fs/promises';
import { generateScene, prepareScene, sceneMarkdown, validateScene } from './scene-development.mjs';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { analyzeManuscript, ManuscriptStructureError } from './manuscript.mjs';
import { samples } from './samples.mjs';
import { AgentError, queryZhihu } from './zhihu-context.mjs';
import { queryQuota } from './quota.mjs';
import { createZhihuOAuth } from './zhihu-oauth-server.mjs';
import { reviewPromptWithModel, reviewProviderSettings, reviewProviderStatus, kanshanChat } from './ark-review.mjs';

const staticFiles = new Map([
  ['/zhihu-login.js', ['zhihu-login.js', 'text/javascript; charset=utf-8']],
  ['/zhihu-login.css', ['zhihu-login.css', 'text/css; charset=utf-8']],
  ['/market-front.js',['market-front.js','text/javascript; charset=utf-8']],
  ...['platform-catalogue.css','market-front.css','first-review.css'].map(name=>['/'+name,[name,'text/css; charset=utf-8']]),
  ['/onboarding-guide.css', ['onboarding-guide.css', 'text/css; charset=utf-8']],
  ...['onboarding-guide.js', 'guide-state.mjs', 'guide-matcher.mjs', 'guide-assets.js', 'guide-prefill.js'].map(name => ['/' + name, [name, 'text/javascript; charset=utf-8']]),
  ['/exchange-catalogue.json', ['exchange-catalogue.json', 'application/json; charset=utf-8']],
  ['/first-review.js',['first-review.js','text/javascript; charset=utf-8']],
  ['/editorial-library.js', ['editorial-library.js', 'text/javascript; charset=utf-8']],
  ...['scout-library.js','prompt-trial.js'].map(name=>['/'+name,[name,'text/javascript; charset=utf-8']]),
  ['/scout-review.css',['scout-review.css','text/css; charset=utf-8']],
  ['/scout-media.css',['scout-media.css','text/css; charset=utf-8']],
  ...['drama','aigc','longform','drama-media','aigc-media','longform-media'].map(name=>{
    const path='research/scout-studies/'+name+'.json';
    return ['/'+path,[path,'application/json; charset=utf-8']];
  }),
  ...['cases','craft','workshop'].map(name => {
    const path = 'research/editorial-library/' + name + '.json';
    return ['/' + path, [path, 'application/json; charset=utf-8']];
  }),
  ...['intake-rubric.mjs','screening-rubric-view.js','global-routes.mjs','global-desk.js','market-cases.mjs','platform-playbook.mjs','platform-playbook-data.mjs'].map(name=>['/'+name,[name,'text/javascript; charset=utf-8']]),
  ['/global-desk.css',['global-desk.css','text/css; charset=utf-8']],
  ['/workspace-layout.css',['workspace-layout.css','text/css; charset=utf-8']],
  ['/workspace-layout.js',['workspace-layout.js','text/javascript; charset=utf-8']],
  ...['scene-review.js','scene-review-panel.js','scene-review-store.mjs','scene-ballot.mjs'].map(name=>['/'+name,[name,'text/javascript; charset=utf-8']]),
  ['/scene-review.css',['scene-review.css','text/css; charset=utf-8']],
  ...['pilot-review.mjs','pilot-review.js','screening-brief.mjs','screening-brief-view.js'].map(name=>['/'+name,[name,'text/javascript; charset=utf-8']]),
  ['/pilot-review.css',['pilot-review.css','text/css; charset=utf-8']],
  ['/pilot-field.js',['pilot-field.js','text/javascript; charset=utf-8']],
  ['/pilot-field.css',['pilot-field.css','text/css; charset=utf-8']],
  ['/research/field-reads/2026-12-04.json',['research/field-reads/2026-12-04.json','application/json; charset=utf-8']],
  ['/research/field-reads/2026-12-04-second.json',['research/field-reads/2026-12-04-second.json','application/json; charset=utf-8']],
  ['/research/shelf-sources.json',['research/shelf-sources.json','application/json; charset=utf-8']],
  ...['story-shelf.js','story-shelf-data.mjs','shelf-picks.js'].map(name=>['/'+name,[name,'text/javascript; charset=utf-8']]),
  ['/shelf-picks.css',['shelf-picks.css','text/css; charset=utf-8']],
  ...['exchange-api.mjs','exchange-desk.js','exchange-editor.js','exchange-outcomes.js','exchange-outcomes.mjs','exchange-zhihu.js'].map(name => ['/' + name,[name,'text/javascript; charset=utf-8']]),
  ...['screening-zhihu.js','zhihu-citation.mjs'].map(name => ['/'+name,[name,'text/javascript; charset=utf-8']]),
  ...['exchange.css','exchange-zhihu.css','desk-navigation.css'].map(name => ['/' + name,[name,'text/css; charset=utf-8']]),
  ['/samples.mjs', ['samples.mjs','text/javascript; charset=utf-8']],
  ['/selection-batch.mjs', ['selection-batch.mjs','text/javascript; charset=utf-8']],
  ['/submission-history.mjs', ['submission-history.mjs','text/javascript; charset=utf-8']],
  ['/selection-panel.js', ['selection-panel.js','text/javascript; charset=utf-8']],
  ['/buyer-fit.mjs', ['buyer-fit.mjs','text/javascript; charset=utf-8']],
  ['/buyer-desk.js', ['buyer-desk.js','text/javascript; charset=utf-8']],
  ['/buyer-desk.css', ['buyer-desk.css','text/css; charset=utf-8']],
  ['/analysis.mjs', ['analysis.mjs','text/javascript; charset=utf-8']],
  ['/manuscript.mjs', ['manuscript.mjs','text/javascript; charset=utf-8']],
  ['/screening-intake.mjs', ['screening-intake.mjs','text/javascript; charset=utf-8']],
  ['/screening-panel.js', ['screening-panel.js','text/javascript; charset=utf-8']],
  ['/screening.css', ['screening.css','text/css; charset=utf-8']],
  ['/editorial-decision.mjs', ['editorial-decision.mjs', 'text/javascript; charset=utf-8']],
  ['/international-review.mjs', ['international-review.mjs', 'text/javascript; charset=utf-8']],
  ['/overseas-desk.js', ['overseas-desk.js', 'text/javascript; charset=utf-8']],
  ['/overseas-desk.css', ['overseas-desk.css', 'text/css; charset=utf-8']],
  ['/docs/demo/international-buyer-brief.md', ['docs/demo/international-buyer-brief.md', 'text/plain; charset=utf-8']],
  ['/docs/demo/editorial-review.webp', ['docs/demo/editorial-review.webp', 'image/webp']],
  ['/chapter-review.mjs', ['chapter-review.mjs', 'text/javascript; charset=utf-8']],
  ['/chapter-review-panel.js', ['chapter-review-panel.js', 'text/javascript; charset=utf-8']],
  ['/task-templates.js', ['task-templates.js', 'text/javascript; charset=utf-8']],
  ['/', ['diagnosis.html', 'text/html; charset=utf-8']],
  ['/diagnosis.css', ['diagnosis.css', 'text/css; charset=utf-8']],
  ['/evaluation-panel.css', ['evaluation-panel.css', 'text/css; charset=utf-8']],
  ['/evaluation-panel.js', ['evaluation-panel.js', 'text/javascript; charset=utf-8']],
  ['/evaluation-v02-view.mjs', ['evaluation-v02-view.mjs', 'text/javascript; charset=utf-8']],
  ['/evaluation-demo.js', ['evaluation-demo.js', 'text/javascript; charset=utf-8']],
  ['/evaluation-demo.html', ['evaluation-demo.html', 'text/html; charset=utf-8']],
  ['/gallery-preview.html', ['gallery-preview.html', 'text/html; charset=utf-8']],
  ['/gallery-copy.js', ['gallery-copy.js', 'text/javascript; charset=utf-8']],
  ['/docs/demo/evaluation-v02-fixture.json', ['docs/demo/evaluation-v02-fixture.json', 'application/json; charset=utf-8']],
  ['/workspace.css', ['workspace.css', 'text/css; charset=utf-8']],
  ['/development.css', ['development.css', 'text/css; charset=utf-8']],
  ['/development.js', ['development.js', 'text/javascript; charset=utf-8']],
  ['/adaptation-spec.js', ['adaptation-spec.js', 'text/javascript; charset=utf-8']],
  ['/material-library.js', ['material-library.js', 'text/javascript; charset=utf-8']],
  ['/material-library.json', ['material-library.json', 'application/json; charset=utf-8']],
  ['/project-library.js', ['project-library.js', 'text/javascript; charset=utf-8']],
  ['/project-store.js', ['project-store.js', 'text/javascript; charset=utf-8']],
  ['/appearance.css', ['appearance.css', 'text/css; charset=utf-8']],
  ['/appearance.js', ['appearance.js', 'text/javascript; charset=utf-8']],
  ['/language.js', ['language.js', 'text/javascript; charset=utf-8']],
  ['/research-copy.js', ['research-copy.js', 'text/javascript; charset=utf-8']],
  ['/site-runtime.js', ['site-runtime.js', 'text/javascript; charset=utf-8']],
  ['/interface-copy.js', ['interface-copy.js', 'text/javascript; charset=utf-8']],
  ['/reference-shelf.css', ['reference-shelf.css', 'text/css; charset=utf-8']],
  ['/reference-shelf.js', ['reference-shelf.js', 'text/javascript; charset=utf-8']],
  ['/reference-shelf.json', ['reference-shelf.json', 'application/json; charset=utf-8']],
  ['/reference-texts/kong-yiji.txt', ['reference-texts/kong-yiji.txt', 'text/plain; charset=utf-8']],
  ['/reference-texts/biscuit.txt', ['reference-texts/biscuit.txt', 'text/plain; charset=utf-8']],
  ['/reference-texts/a-small-incident.txt', ['reference-texts/a-small-incident.txt', 'text/plain; charset=utf-8']],
  ['/diagnosis.js', ['diagnosis.js', 'text/javascript; charset=utf-8']],
  ['/scene-dialog.js', ['scene-dialog.js', 'text/javascript; charset=utf-8']],
  ['/scene-dialog.css', ['scene-dialog.css', 'text/css; charset=utf-8']],
  ['/review-transfer.js', ['review-transfer.js', 'text/javascript; charset=utf-8']],
  ['/review-file.mjs', ['review-file.mjs', 'text/javascript; charset=utf-8']],
  ['/import-manuscript.js', ['import-manuscript.js', 'text/javascript; charset=utf-8']],
  ['/author-intake.mjs', ['author-intake.mjs', 'text/javascript; charset=utf-8']],
  ['/vendor/fflate-0.8.3.js', ['vendor/fflate-0.8.3.js', 'text/javascript; charset=utf-8']],
  ['/agent', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/agent-panel.js', ['agent-panel.js', 'text/javascript; charset=utf-8']],
  ['/cover.webp', ['cover.webp', 'image/webp']],
  ['/vendor/review-tools.svg', ['vendor/review-tools.svg', 'image/svg+xml']],
  ['/vendor/Geist-1.8.0.woff2', ['vendor/Geist-1.8.0.woff2', 'font/woff2']],
  ['/case-library.js', ['case-library.js', 'text/javascript; charset=utf-8']],
  ['/case-library.css', ['case-library.css', 'text/css; charset=utf-8']],
  ['/cases.json', ['cases.json', 'application/json; charset=utf-8']],
  ['/screen-studies.js', ['screen-studies.js', 'text/javascript; charset=utf-8']],
  ['/screen-studies.css', ['screen-studies.css', 'text/css; charset=utf-8']],
  ['/screen-studies.json', ['screen-studies.json', 'application/json; charset=utf-8']],
  ['/direction-panel.js', ['direction-panel.js', 'text/javascript; charset=utf-8']],
  ['/direction-panel.css', ['direction-panel.css', 'text/css; charset=utf-8']],
  ['/style-directions.mjs', ['style-directions.mjs', 'text/javascript; charset=utf-8']],
  ['/study-media/look-credits.json', ['study-media/look-credits.json', 'application/json; charset=utf-8']],
  ['/service-desk.js', ['service-desk.js', 'text/javascript; charset=utf-8']],
  ['/service-desk.css', ['service-desk.css', 'text/css; charset=utf-8']],
  ...['kanshan-assistant.js', 'kanshan-guide.mjs'].map(name => ['/' + name, [name, 'text/javascript; charset=utf-8']]),
  ['/kanshan-assistant.css', ['kanshan-assistant.css', 'text/css; charset=utf-8']],
  ...['kanshan-idle','kanshan-sway','kanshan-greet','kanshan-computer','kanshan-sleep','kanshan-dribble'].map(name => ['/kanshan/' + name + '.webp', ['kanshan/' + name + '.webp', 'image/webp']]),
  ['/entry-gate.css', ['entry-gate.css', 'text/css; charset=utf-8']],
  ['/entry-gate.js', ['entry-gate.js', 'text/javascript; charset=utf-8']],
  ['/cooperation.js', ['cooperation.js', 'text/javascript; charset=utf-8']],
  ['/prompt-studio.js', ['prompt-studio.js', 'text/javascript; charset=utf-8']],
  ['/prompt-studio.css', ['prompt-studio.css', 'text/css; charset=utf-8']],
  ['/prompt-revision.mjs', ['prompt-revision.mjs', 'text/javascript; charset=utf-8']],
  ['/audience-library.js', ['audience-library.js', 'text/javascript; charset=utf-8']],
  ['/audience-library.css', ['audience-library.css', 'text/css; charset=utf-8']],
  ['/audience-library.json', ['audience-library.json', 'application/json; charset=utf-8']],
  ['/skills/index.json', ['skills/index.json', 'application/json; charset=utf-8']],
  ['/research/review-sample.json', ['research/review-sample.json', 'application/json; charset=utf-8']],
  ['/research/daily-sources.json', ['research/daily-sources.json', 'application/json; charset=utf-8']],
  ['/skills/worked-example.md', ['skills/worked-example.md', 'text/plain; charset=utf-8']],
  ['/skills/practitioner-sources.md', ['skills/practitioner-sources.md', 'text/plain; charset=utf-8']],
  ['/docs/demo/scene-template.md', ['docs/demo/scene-template.md', 'text/plain; charset=utf-8']],
  ['/docs/demo/scene-pilot.md', ['docs/demo/scene-pilot.md', 'text/plain; charset=utf-8']],
  ['/docs/demo/buyer-decision.webp', ['docs/demo/buyer-decision.webp', 'image/webp']],
  ['/docs/demo/editorial-buyer-brief.pdf', ['docs/demo/editorial-buyer-brief.pdf', 'application/pdf']],
]);

function sendJson(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

const missingSecret = () => new AgentError(503, 'AUTH_REQUIRED', '请先配置知乎开放平台的 Access Secret，再重启服务。');

async function readJson(request, maxBytes, sizeMessage) {
  const host = request.headers.host;
  if (request.headers.origin && request.headers.origin !== `http://${host}`) {
    throw new AgentError(403, 'ORIGIN_FORBIDDEN', '请从本页面发起请求。');
  }
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new AgentError(415, 'JSON_REQUIRED', '请求格式应为 JSON。');
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      request.resume();
      throw new AgentError(413, 'INPUT_TOO_LONG', sizeMessage);
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AgentError(400, 'INVALID_JSON', '请求内容无法读取。');
  }
}

async function readTopic(request) {
  const body = await readJson(request, 4096, '请输入 2 到 80 字的公开题材。');
  const topic = typeof body?.topic === 'string' ? body.topic.trim() : '';
  if (topic.length < 2 || topic.length > 80 || /[\r\n]/.test(topic)) {
    throw new AgentError(400, 'INVALID_TOPIC', '请输入 2 到 80 字的单行公开题材。');
  }
  const mode = body.mode ?? 'agent';
  if (mode !== 'agent' && mode !== 'search') throw new AgentError(400, 'INVALID_MODE', '请选择检索方式。');
  return { topic, mode };
}

async function readStory(request) {
  const body = await readJson(request, 1_801_024, '每份稿件上限为 300,000 字符。');
  const text = typeof body?.text === 'string' ? body.text : '';
  if (text.trim().length < 100) {
    throw new AgentError(400, 'STORY_TOO_SHORT', '请至少输入 100 字。');
  }
  if (text.length > 300_000) {
    throw new AgentError(413, 'STORY_TOO_LONG', '每份稿件上限为 300,000 字符。');
  }
  return text;
}

const port = Number(process.env.STORY_DIAGNOSIS_PORT || 4175);
const host = `127.0.0.1:${port}`;
const secret = process.env.ZHIHU_ACCESS_SECRET?.trim();
const reviewSettings = reviewProviderSettings(process.env);

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self' https://api.github.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if (request.headers.host !== host && request.headers.host !== `localhost:${port}`) {
    sendJson(response, 403, { error: { code: 'HOST_FORBIDDEN', message: '请通过本机地址访问。' } });
    return;
  }

  try {
    const origin = `http://${request.headers.host}`;
    const requestUrl = new URL(request.url, origin);
    const { pathname, searchParams } = requestUrl;
    if (pathname.startsWith('/api/zhihu-oauth/')) {
      const oauth = createZhihuOAuth({ env: { ...process.env, ZHIHU_OAUTH_ORIGIN: process.env.ZHIHU_OAUTH_ORIGIN || origin } });
      const init = { method: request.method, headers: request.headers };
      if (request.method === 'POST') Object.assign(init, { body: Readable.toWeb(request), duplex: 'half' });
      const result = await oauth(new Request(requestUrl, init));
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(await result.text());
      return;
    }
    if (request.method === 'GET' && pathname === '/api/story/samples') {
      sendJson(response, 200, { samples });
      return;
    }
    if (request.method === 'POST' && pathname === '/api/story/analyze') {
      const text = await readStory(request);
      sendJson(response, 200, analyzeManuscript(text));
      return;
    }
    if (request.method === 'POST' && pathname === '/api/chapter/review') {
      const body = await readJson(request, 150_000, '章节内容过长。');
      if (!body || !Object.hasOwn(reviewSettings, body.provider)) throw new AgentError(400,'REVIEW_INPUT_INVALID','请选择模型服务。');
      let card;
      try { card = await prepareChapterReview(body.text,{start:0,end:body.text?.length},body.mode); }
      catch(error) { throw new AgentError(400,'REVIEW_INPUT_INVALID',error.message); }
      const settings=reviewSettings[body.provider];
      const status=reviewProviderStatus(body.provider,settings);
      if(!status.configured) throw new AgentError(503,'MODEL_NOT_CONFIGURED',status.hint);
      try {
        const raw=await requestSceneJSON(body.provider,settings,chapterReviewInstruction,{selectionKey:card.selectionKey,mode:card.mode,evidence:card.evidence.map(({id,text})=>({id,text}))});
        const review=validateChapterReview(card,raw,body.provider+' · '+settings.model);
        sendJson(response,200,{raw,provider:review.provider});
      } catch { throw new AgentError(502,'CHAPTER_REVIEW_FAILED','模型请求或原文引用核验失败；已有审阅记录保持不变。'); }
      return;
    }
    if (request.method === 'GET' && pathname === '/api/scene/example') {
      const card = prepareScene({text:samples[0].text, chapter:1, range:[11,126]});
      const sample = JSON.parse(await readFile(new URL('./docs/demo/scene-draft.json', import.meta.url), 'utf8'));
      const report = validateScene(card, sample, 'Codex 会话试写 · 《末场放映》原创演示');
      sendJson(response, 200, {report, markdown:sceneMarkdown(report)});
      return;
    }
    if (request.method === 'POST' && pathname === '/api/scene/develop') {
      const body = await readJson(request, 2_000_000, '稿件或试写内容超过本次上限。');
      if (!body || !['prepare','import','generate'].includes(body.action) || !Array.isArray(body.range) || body.range.length !== 2) {
        throw new AgentError(400,'SCENE_INPUT_INVALID','请选择动作和章节范围。');
      }
      let report;
      try {
        report = prepareScene({text:body.text, chapter:body.chapter, range:body.range});
        if (body.action === 'import') report = validateScene(report,body.draft);
      } catch (error) { throw new AgentError(400,'SCENE_INPUT_INVALID',error.message); }
      if (body.action === 'generate') {
        const provider = body.provider;
        if (!Object.hasOwn(reviewSettings, provider)) throw new AgentError(400,'UNKNOWN_MODEL_PROVIDER','请选择模型服务。');
        const status = reviewProviderStatus(provider, reviewSettings[provider]);
        if (!status.configured) throw new AgentError(503,'MODEL_NOT_CONFIGURED',status.hint);
        try { report = await generateScene(report,provider,reviewSettings[provider]); }
        catch { throw new AgentError(502,'SCENE_MODEL_FAILURE','模型请求或草稿核验失败。可重试或导出证据包继续试写。'); }
      }
      sendJson(response, 200, {report, markdown:sceneMarkdown(report)});
      return;
    }
    if (request.method === 'GET' && pathname === '/api/zhihu/status') {
      sendJson(response, 200, { configured: Boolean(secret) });
      return;
    }
    if (request.method === 'POST' && pathname === '/api/zhihu/discovery') {
      if (!secret) throw missingSecret();
      const body = await readJson(request, 4096, '题材词过长。');
      const { discover } = await import('./research/daily-discovery.mjs');
      sendJson(response, 200, await discover(body, secret));
      return;
    }
    if (request.method === 'GET' && pathname === '/api/prompt/provider') {
      const ark = reviewProviderStatus('ark', reviewSettings.ark);
      sendJson(response, 200, { configured: ark.configured, provider: ark.label });
      return;
    }
    if (request.method === 'GET' && pathname === '/api/prompt/providers') {
      const providers = Object.entries(reviewSettings).map(([id, settings]) => reviewProviderStatus(id, settings));
      sendJson(response, 200, { providers });
      return;
    }
    if (request.method === 'POST' && pathname === '/api/localization/draft') {
      const body = await readJson(request, 12_000, '选段超过本地化起草上限。');
      const provider = searchParams.get('provider') ?? 'ark';
      const settings = Object.hasOwn(reviewSettings, provider) ? reviewSettings[provider] : {};
      sendJson(response, 200, await draftLocalization(provider, body, settings));
      return;
    }
    if (request.method === 'POST' && pathname === '/api/prompt/review') {
      const body = await readJson(request, 85_000, '选段和提示词超过单次复核上限。');
      const id = searchParams.get('provider') ?? 'ark';
      sendJson(response, 200, await reviewPromptWithModel(id, body, Object.hasOwn(reviewSettings, id) ? reviewSettings[id] : {}));
      return;
    }
    if (request.method === 'POST' && pathname === '/api/kanshan/chat') {
      const body = await readJson(request, 8192, '问题过长。');
      const question = typeof body?.question === 'string' ? body.question.trim() : '';
      if (!question || question.length > 800) throw new AgentError(400, 'KANSHAN_INPUT_INVALID', '请输入 1 到 800 字的问题。');
      const pane = typeof body?.pane === 'string' ? body.pane.slice(0, 32) : '';
      sendJson(response, 200, await kanshanChat(reviewSettings.deepseek, question, pane));
      return;
    }
    if (request.method === 'GET' && pathname === '/api/zhihu/quota') {
      if (!secret) throw missingSecret();
      sendJson(response, 200, await queryQuota(secret));
      return;
    }
    if (request.method === 'POST' && pathname === '/api/zhihu/topic-context') {
      const { topic, mode } = await readTopic(request);
      if (!secret) throw missingSecret();
      sendJson(response, 200, await queryZhihu(topic, secret, { mode }));
      return;
    }
    if (request.method === 'GET' && pathname === '/favicon.ico') {
      response.writeHead(204).end();
      return;
    }
    const media = /^\/study-media\/[a-z0-9][a-z0-9-]{0,75}\.webp$/u.test(pathname);
    const methodFile = /^\/skills\/[a-z][a-z0-9-]*\/(?:SKILL|references\/[a-z0-9-]+)\.md$/u.test(pathname);
    const file = request.method === 'GET' && (media ? [pathname.slice(1), 'image/webp']
      : methodFile ? [pathname.slice(1), 'text/plain; charset=utf-8'] : staticFiles.get(pathname));
    if (file) {
      const [name, contentType] = file;
      let content;
      try {
        content = await readFile(new URL(name, import.meta.url));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        if (name === 'exchange-catalogue.json') {
          sendJson(response, 200, { status: 'unavailable' });
          return;
        }
        sendJson(response, 404, { error: { code: 'NOT_FOUND', message: '资料暂未收录。' } });
        return;
      }
      response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
      response.end(content);
      return;
    }
    sendJson(response, 404, { error: { code: 'NOT_FOUND', message: '页面或接口不存在。' } });
  } catch (error) {
    let failure = error;
    if (error.name === 'TimeoutError') {
      failure = new AgentError(504, 'UPSTREAM_TIMEOUT', '知乎资料检索超时，可以稍后再查。');
    } else if (!(error instanceof AgentError) && !(error instanceof ManuscriptStructureError)) {
      failure = new AgentError(502, 'REQUEST_FAILED', '请求未完成，请检查连接后再试。');
    }
    sendJson(response, failure.status, { error: { code: failure.code, message: failure.message } });
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Story diagnosis: http://${host}/`));
