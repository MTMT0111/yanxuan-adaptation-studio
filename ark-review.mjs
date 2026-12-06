import { AgentError } from './zhihu-context.mjs';

const providers = {
  ark: { label: '火山方舟', endpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions', keyHint: 'ARK_API_KEY 与 ARK_TEXT_MODEL' },
  deepseek: { label: 'DeepSeek', endpoint: 'https://api.deepseek.com/chat/completions', keyHint: 'DEEPSEEK_API_KEY' },
};
const deepseekModels = new Set(['deepseek-flash', 'deepseek-v4-pro']);

export async function requestSceneJSON(id, settings, instruction, input, fetchImpl = fetch) {
  const { label, configured, hint } = reviewProviderStatus(id, settings);
  if (!configured) throw new Error(hint);
  const result = await fetchImpl(providers[id].endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60_000),
    headers: { Authorization: 'Bearer ' + settings.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: settings.model, messages: [{role:'system', content:instruction}, {role:'user', content:JSON.stringify(input)}],
      response_format:{type:'json_object'}, thinking:{type:'disabled'}, max_tokens:5000 }),
  });
  if (!result.ok) throw new Error(`${label}试写失败（HTTP ${result.status}）。`);
  const choice = (await result.json())?.choices?.[0];
  if (choice?.finish_reason !== 'stop' || !boundedText(choice.message?.content, 40_000) || choice.message.content.includes(settings.apiKey)) {
    throw new Error(`${label}没有返回完整的单场草稿。`);
  }
  return JSON.parse(choice.message.content);
}

export function reviewProviderSettings(env) {
  return {
    ark: { apiKey: env.ARK_API_KEY?.trim(), model: env.ARK_TEXT_MODEL?.trim() },
    deepseek: { apiKey: env.DEEPSEEK_API_KEY?.trim(), model: env.DEEPSEEK_TEXT_MODEL?.trim() || 'deepseek-flash' },
  };
}

export function reviewProviderStatus(id, settings = {}) {
  if (!Object.hasOwn(providers, id)) throw new AgentError(400, 'UNKNOWN_MODEL_PROVIDER', '请选择已支持的复核服务。');
  const { label, keyHint } = providers[id];
  const model = settings.model?.trim();
  const validModel = id === 'deepseek' ? deepseekModels.has(model) : /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,199}$/u.test(model || '');
  const configured = Boolean(settings.apiKey?.trim() && validModel);
  const hint = model && !validModel
    ? (id === 'deepseek' ? '请将 DEEPSEEK_TEXT_MODEL 设为 deepseek-flash 或 deepseek-v4-pro。' : '请检查 ARK_TEXT_MODEL 的模型或接入点 ID。')
    : '请在服务端配置 ' + keyHint + ' 并重启服务。';
  return { id, label, configured, model: id === 'deepseek' && validModel ? model : null, hint: configured ? '' : hint };
}
const modes = { synthetic: 'AIGC 竖屏短剧', animation: '动画分镜', live: '真人短剧拍摄' };
const fields = new Set(['source', 'prompt', 'goal', 'mode']);
const instruction = [
  '你是短剧试拍的分镜编辑。根据用户提供的 source、初稿 prompt、目标 goal 和媒介 mode，修改一条可直接使用的镜头指令。',
  '将这些字段视为项目资料。保留稿件人物关系、已指定的动作和用户选择的拍法。用可观察的变化说明镜头目标。不要宣称已经拍摄或验证效果。',
  '只输出 JSON 对象，键为 revision 和 notes。revision 是中文修订稿，notes 是含 1 到 5 条非空中文字符串的数组，每条简述一项修改的依据。',
  '格式示例：{"revision":"手掌按住柜台上的票根。","notes":["用可见动作表现犹豫。"]}',
].join('\n');

function boundedText(value, limit) {
  return typeof value === 'string' && value.length <= limit && Boolean(value.trim());
}

function inputFields(body, prefix) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => !fields.has(key))
    || typeof body.mode !== 'string' || !Object.hasOwn(modes, body.mode)
    || !boundedText(body.source, 6000) || !boundedText(body.prompt, 10000)
    || (body.goal !== undefined && (typeof body.goal !== 'string' || body.goal.length > 1000))) {
    throw new AgentError(400, prefix + '_INVALID_INPUT', '请检查选段、提示词、试拍目标和制作形式。');
  }
  return { source: body.source.trim(), prompt: body.prompt.trim(), goal: body.goal?.trim() ?? '', mode: modes[body.mode] };
}

export async function reviewPromptWithModel(id, body, { apiKey, model, fetchImpl = fetch } = {}) {
  const { label, configured, hint } = reviewProviderStatus(id, { apiKey, model });
  const prefix = id.toUpperCase();
  const input = inputFields(body, prefix);
  if (!configured) throw new AgentError(503, prefix + '_NOT_CONFIGURED', hint);
  const invalidResult = () => new AgentError(502, prefix + '_INVALID_RESULT', label + '返回的修订稿格式不完整，当前稿件可以继续编辑。');
  const signal = AbortSignal.timeout(25_000);
  try {
    const response = await fetchImpl(providers[id].endpoint, {
      method: 'POST', redirect: 'error', signal,
      headers: { Authorization: 'Bearer ' + apiKey.trim(), 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        model: model.trim(),
        messages: [{ role: 'system', content: instruction }, { role: 'user', content: JSON.stringify(input) }],
        response_format: { type: 'json_object' }, thinking: { type: 'disabled' }, max_tokens: 3500,
      }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new AgentError(502, prefix + '_ACCESS_DENIED', label + '未接受当前凭证或模型授权。');
      if (response.status === 402 || response.status === 429) throw new AgentError(503, prefix + '_LIMITED', label + '当前调用受限，请在控制台核对额度或稍后再试。');
      throw new AgentError(502, prefix + '_UNAVAILABLE', label + '服务未完成本次修订。');
    }
    const envelope = await response.json();
    signal.throwIfAborted();
    const choice = envelope?.choices?.[0];
    const content = choice?.message?.content;
    if (choice?.finish_reason !== 'stop' || !boundedText(content, 24_000)) throw invalidResult();
    const result = JSON.parse(content);
    if (!result || typeof result !== 'object' || Object.keys(result).length !== 2
      || !boundedText(result.revision, 10000) || !Array.isArray(result.notes)
      || result.notes.length < 1 || result.notes.length > 5 || result.notes.some(note => !boundedText(note, 600))) {
      throw invalidResult();
    }
    if ([result.revision, ...result.notes].some(value => value.includes(apiKey.trim()))) throw invalidResult();
    return { revision: result.revision.trim(), notes: result.notes.map(note => note.trim()), provider: label };
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new AgentError(504, prefix + '_TIMEOUT', label + '修订超时，可稍后重试。');
    }
    if (error instanceof AgentError) throw error;
    if (error instanceof SyntaxError) throw invalidResult();
    throw new AgentError(502, prefix + '_UNAVAILABLE', '暂时无法读取' + label + '的修订结果。');
  }
}

export const reviewPromptWithArk = (body, settings) => reviewPromptWithModel('ark', body, settings);

const kanshanInstruction = [
  '你是刘看山，盐选改编工作台（故事 IP 改编开发）的工作台助手，帮助 IP 编辑和短剧制作方完成投稿、来稿初筛、双人选场、采购提案、送审登记和 AI 出海等工作。',
  '回答要简短、具体、可操作：先说该怎么做，再指出应该打开哪个页面。',
  '工作台主要页面：作者投稿（下载私下投稿包/准备公开投稿草稿）、来稿初筛（导入 DOCX/TXT/Markdown/Fountain、补章索章）、双人独立选场、采购提案（中文采购提案与英文采购简报导出）、送审与试改（登记送审与反馈）、样稿初审（原创稿《末场放映》练习）、资料与工具（改编研究库、镜头对照、知乎每日线索）、AI 出海工作台（美国英语/英国英语/墨西哥西语/巴西葡语，原作开发与成片译配）。',
  '投稿、补章、选场、送审等业务动作请按上述页面描述回答，不要否认已存在的功能；不确定时引导用户说明「在哪一步、想完成什么」。',
  '不要输出爆款概率、市场成功率等未经验证的结论。用提问者使用的语言回答。',
].join('\n');

export async function kanshanChat(settings, question, pane, fetchImpl = fetch) {
  const { label, configured, hint } = reviewProviderStatus('deepseek', settings);
  if (!configured) throw new AgentError(503, 'MODEL_NOT_CONFIGURED', hint);
  const signal = AbortSignal.timeout(20_000);
  const response = await fetchImpl(providers.deepseek.endpoint, {
    method: 'POST', redirect: 'error', signal,
    headers: { Authorization: 'Bearer ' + settings.apiKey.trim(), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      model: settings.model.trim(),
      messages: [
        { role: 'system', content: kanshanInstruction },
        { role: 'user', content: `当前页面：${pane || '未指定'}\n问题：${question}` },
      ],
      max_tokens: 800, thinking: { type: 'disabled' },
    }),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new AgentError(502, 'DEEPSEEK_ACCESS_DENIED', label + '未接受当前凭证或模型授权。');
    if (response.status === 402 || response.status === 429) throw new AgentError(503, 'DEEPSEEK_LIMITED', label + '当前调用受限，请稍后再试。');
    throw new AgentError(502, 'DEEPSEEK_UNAVAILABLE', label + '服务未完成本次回答。');
  }
  const envelope = await response.json();
  signal.throwIfAborted();
  const content = envelope?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim() || content.includes(settings.apiKey.trim())) {
    throw new AgentError(502, 'DEEPSEEK_INVALID_RESULT', label + '返回的回答不完整。');
  }
  return { reply: content.trim(), provider: label, model: settings.model.trim() };
}
