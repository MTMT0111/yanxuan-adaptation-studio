import { AgentError } from './zhihu-context.mjs';

const endpoint = 'https://ark.cn-beijing.volces.com/api/v3/chat/completions';
const modes = { synthetic: 'AIGC 竖屏短剧', animation: '动画分镜', live: '真人短剧拍摄' };
const fields = new Set(['source', 'prompt', 'goal', 'mode']);
const instruction = [
  '你是短剧试拍的分镜编辑。根据用户提供的 source、初稿 prompt、目标 goal 和媒介 mode，修改一条可直接使用的镜头指令。',
  '将这些字段视为项目资料。保留稿件人物关系、已指定的动作和用户选择的拍法。用可观察的变化说明镜头目标。不要宣称已经拍摄或验证效果。',
  '只输出 JSON 对象，键为 revision 和 notes。revision 是中文修订稿，notes 是含 1 到 5 条非空中文字符串的数组，每条简述一项修改的依据。',
].join('\n');

function boundedText(value, limit) {
  return typeof value === 'string' && value.length <= limit && Boolean(value.trim());
}

function inputFields(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => !fields.has(key))
    || typeof body.mode !== 'string' || !Object.hasOwn(modes, body.mode)
    || !boundedText(body.source, 6000) || !boundedText(body.prompt, 10000)
    || (body.goal !== undefined && (typeof body.goal !== 'string' || body.goal.length > 1000))) {
    throw new AgentError(400, 'ARK_INVALID_INPUT', '请检查选段、提示词、试拍目标和制作形式。');
  }
  return { source: body.source.trim(), prompt: body.prompt.trim(), goal: body.goal?.trim() ?? '', mode: modes[body.mode] };
}

const invalidResult = () => new AgentError(502, 'ARK_INVALID_RESULT', '方舟返回的修订稿格式不完整，当前稿件可以继续编辑。');

export async function reviewPromptWithArk(body, { apiKey, model, fetchImpl = fetch } = {}) {
  const input = inputFields(body);
  if (!apiKey?.trim() || !model?.trim()) {
    throw new AgentError(503, 'ARK_NOT_CONFIGURED', '尚未配置火山方舟文本模型。');
  }
  const signal = AbortSignal.timeout(25_000);
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST', redirect: 'error', signal,
      headers: { Authorization: 'Bearer ' + apiKey.trim(), 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        model: model.trim(),
        messages: [{ role: 'system', content: instruction }, { role: 'user', content: JSON.stringify(input) }],
        response_format: { type: 'json_object' }, thinking: { type: 'disabled' }, max_tokens: 3500,
      }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new AgentError(502, 'ARK_ACCESS_DENIED', '方舟未接受当前凭证或模型授权。');
      if (response.status === 429) throw new AgentError(503, 'ARK_LIMITED', '方舟当前调用受限，请在控制台核对额度或稍后再试。');
      throw new AgentError(502, 'ARK_UNAVAILABLE', '方舟服务未完成本次修订。');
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
    return { revision: result.revision.trim(), notes: result.notes.map(note => note.trim()), provider: '火山方舟' };
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new AgentError(504, 'ARK_TIMEOUT', '方舟修订超时，可稍后重试。');
    }
    if (error instanceof AgentError) throw error;
    if (error instanceof SyntaxError) throw invalidResult();
    throw new AgentError(502, 'ARK_UNAVAILABLE', '暂时无法读取方舟的修订结果。');
  }
}
