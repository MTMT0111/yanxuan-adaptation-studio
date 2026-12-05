const packetType = 'yanxuan-private-manuscript';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function makeAuthorSubmission(title, authorAlias, text, id = crypto.randomUUID()) {
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 80 ||
      typeof authorAlias !== 'string' || !authorAlias.trim() || authorAlias.trim().length > 60 ||
      typeof id !== 'string' || !uuid.test(id)) {
    throw new Error('请核对作品名称、作者署名和投稿编号。');
  }
  if (typeof text !== 'string' || text.includes('\0') || text.trim().length < 100 || text.length > 300_000) {
    throw new Error('请输入 100 到 300,000 字符的故事正文。');
  }
  return {type:packetType, version:1, title:title.trim(), submission:{id, authorAlias:authorAlias.trim()}, text};
}

export async function readAuthorSubmission(file) {
  if (file.size > 1_900_000) throw new Error('投稿包过大，请按卷拆分。');
  let packet;
  try { packet = JSON.parse(await file.text()); } catch { throw new Error('无法读取私下投稿包。'); }
  if (packet?.type !== packetType || packet.version !== 1 || typeof packet.submission?.id !== 'string') {
    throw new Error('请选择从作者投稿页下载的私下投稿包。');
  }
  return makeAuthorSubmission(packet.title, packet.submission.authorAlias, packet.text, packet.submission.id);
}
