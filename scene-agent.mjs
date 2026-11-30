import { readFile, stat, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { samples } from './samples.mjs';
import { generateScene, prepareScene, sceneMarkdown, validateScene } from './scene-development.mjs';

const help = [
  'node scene-agent.mjs (--input <UTF-8 TXT/MD/Fountain> | --sample) --chapter <从1起的章序号>',
  '  [--range <章内UTF-16起点:终点（不含）>] [--case <screen-studies.json 中的案例ID>]',
  '  [--engine ark|deepseek | --draft <编剧草稿JSON>] [--format markdown|json] [--out <新文件>]',
  '默认仅在本机准备证据包。--engine 会将选段和参考方向发送给相应服务。--sample 指原创演示稿《末场放映》。',
].join('\n');

async function utf8(path, maxBytes) {
  const metadata = await stat(path);
  if (!metadata.isFile() || metadata.size > maxBytes) throw new Error('输入文件过大或不是普通文件。');
  return new TextDecoder('utf-8', {fatal:true}).decode(await readFile(path));
}

async function main() {
  const {values:v} = parseArgs({options:{
    input:{type:'string'}, sample:{type:'boolean'}, chapter:{type:'string'}, range:{type:'string'},
    case:{type:'string'}, engine:{type:'string'}, draft:{type:'string'}, format:{type:'string',default:'markdown'},
    out:{type:'string'}, help:{type:'boolean'},
  }});
  if (v.help) { console.log(help); return; }
  if (Boolean(v.input) === Boolean(v.sample) || !/^[1-9]\d*$/u.test(v.chapter ?? '') || (v.engine && v.draft)
    || (v.engine && !['deepseek','ark'].includes(v.engine)) || !['json','markdown'].includes(v.format)) throw new Error(help);
  if (v.range !== undefined && !/^\d+:\d+$/u.test(v.range)) throw new Error('范围格式应为 起点:终点，例如 0:120。');
  let reference;
  if (v.case) {
    const cases = JSON.parse(await readFile(new URL('./screen-studies.json', import.meta.url), 'utf8'));
    reference = cases.find(c => c.id === v.case);
    if (!reference) throw new Error('未找到所选改编案例。');
  }
  const text = v.sample ? samples[0].text : await utf8(v.input, 1_300_000);
  let card = prepareScene({text, chapter:Number(v.chapter), range:v.range?.split(':').map(Number), reference});
  if (v.engine) card = await generateScene(card, v.engine);
  if (v.draft) card = validateScene(card, JSON.parse(await utf8(v.draft, 150_000)));
  const output = v.format === 'json' ? JSON.stringify(card, null, 2) : sceneMarkdown(card);
  if (v.out) await writeFile(v.out, output + '\n', {encoding:'utf8',flag:'wx',mode:0o600});
  else process.stdout.write(output + '\n');
}

main().catch(error => {
  process.stderr.write('单场试改未完成：' + error.message + '\n');
  process.exitCode = 1;
});
