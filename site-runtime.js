export const staticPages = document.querySelector('meta[name="deployment"]')?.content === 'pages';

function errorResponse(message, status = 400, code = 'INVALID_INPUT') {
  return Response.json({error:{code,message}}, {status});
}

export async function siteFetch(path, options) {
  if (!staticPages) return fetch(path, options);
  const signal = options?.signal;
  signal?.throwIfAborted();
  let response;
  try { response = await staticResponse(path, options); }
  catch (error) { response = errorResponse(error.message); }
  signal?.throwIfAborted();
  return response;
}

async function staticResponse(path, options) {
  switch (path) {
    case '/api/story/samples': {
      const {samples} = await import('./samples.mjs');
      return Response.json({samples});
    }
    case '/api/story/analyze': {
      const {text} = JSON.parse(options.body);
      if (typeof text !== 'string' || text.trim().length < 100 || text.length > 300_000) {
        return errorResponse('请输入 100 到 300,000 字符的故事正文。');
      }
      const {analyzeManuscript} = await import('./manuscript.mjs');
      return Response.json(analyzeManuscript(text));
    }
    case '/api/scene/develop': {
      const {action, text, chapter, range, draft} = JSON.parse(options.body);
      if (action === 'generate') return errorResponse('远程试写需要连接服务端。', 503, 'MODEL_NOT_CONFIGURED');
      if (!['prepare','import'].includes(action) || !Array.isArray(range) || range.length !== 2) {
        return errorResponse('请选择动作和章节范围。');
      }
      const {prepareBrowserScene, validateScene, sceneMarkdown} = await import('./scene-core.mjs');
      const card = await prepareBrowserScene({text, chapter, range});
      const report = action === 'import' ? validateScene(card, draft) : card;
      return Response.json({report, markdown:sceneMarkdown(report)});
    }
    case '/api/scene/example': {
      const {prepareBrowserScene, validateScene, sceneMarkdown} = await import('./scene-core.mjs');
      const {samples} = await import('./samples.mjs');
      const result = await fetch(new URL('./docs/demo/scene-draft.json', import.meta.url));
      if (!result.ok) return errorResponse('试写样例暂不可用。', 404);
      const card = await prepareBrowserScene({text:samples[0].text, chapter:1, range:[11,126]});
      const report = validateScene(card, await result.json(), 'Codex 会话试写 · 《末场放映》原创演示');
      return Response.json({report, markdown:sceneMarkdown(report)});
    }
    case '/api/prompt/providers':
      return Response.json({providers:[
        {id:'ark',label:'火山方舟',configured:false,hint:'Pages 版可在本机修订提示词。远程复核需要服务端。'},
        {id:'deepseek',label:'DeepSeek',configured:false,hint:'Pages 版可在本机修订提示词。远程复核需要服务端。'},
      ]});
    case '/api/zhihu/status':
      return Response.json({configured:false, staticPages:true});
    default:
      return errorResponse('此功能需要连接服务端。', 503, 'AUTH_REQUIRED');
  }
}
