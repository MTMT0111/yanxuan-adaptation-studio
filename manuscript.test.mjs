import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeStory } from './analysis.mjs';
import { analyzeManuscript, ManuscriptStructureError } from './manuscript.mjs';

function checkSourceRanges(text, report) {
  let previousEnd = 0;
  for (const chapter of report.chapters) {
    assert.equal(chapter.start, previousEnd);
    assert.ok(chapter.end > chapter.start);
    previousEnd = chapter.end;
    assert.equal(chapter.dimensions.length, 4);
    for (const event of chapter.plot) {
      assert.ok(event.start >= chapter.start && event.end <= chapter.end && event.start < event.end);
      assert.equal(text.slice(event.start, event.end), event.text);
    }
    for (const recommendation of chapter.recommendations) {
      assert.ok(recommendation.start >= chapter.start && recommendation.end <= chapter.end);
      assert.ok(recommendation.start < recommendation.end);
    }
  }
  assert.equal(previousEnd, text.length);
  for (const segment of report.segments) assert.equal(text.slice(segment.start, segment.start + segment.text.length), segment.text);
}

const conflict = '她忍着委屈走进药房，经理当众指责她偷钱并撕毁收据。她拒绝签字，坚持要求经理当众道歉。';
const reversal = '陌生号码传来短信，她很害怕。真相是把假账藏进柜子的人就是昨夜报案的店长。';
const calm = '走廊里还有巡夜人。她坐在窗口等雨停下，听着钟声在长长的巷子里渐渐远去。';

test('chapter headings, preface, false positives and evidence preserve original UTF-16 offsets', () => {
  const text = `  前面还有一段。🌧️\r\n\r\n# 第一章　药房\r\n${(conflict + '\r\n' + calm + '\r\n').repeat(5)}第一章的收据还留在桌上。\r\n${reversal}\r\n## 第1场 门口\r\n${calm}\r\n第２章：回音\r\n${reversal}\r\n${calm}\r\n后记\r\n这是写给读者的一行字。`;
  const report = analyzeManuscript(text);
  assert.deepEqual(report.chapters.map(({ title, kind }) => [title, kind]), [
    ['标题前原文', 'prologue'], ['第一章　药房', 'chapter'], ['第２章：回音', 'chapter'], ['后记', 'section'],
  ]);
  assert.ok(Number.isInteger(report.chapters[1].score));
  assert.ok(report.chapters[1].plot.some(event => event.label.endsWith('反转线索')));
  assert.equal(report.chapters[2].score, null);
  assert.ok(report.chapters[2].dimensions.every(dimension => dimension.score === null));
  assert.equal(report.genre.id, analyzeStory(text).genre.id);
  assert.equal(report.score, analyzeStory(text).score);
  assert.ok(report.recommendations.every(recommendation => 'segmentId' in recommendation && Number.isInteger(recommendation.start)));
  checkSourceRanges(text, report);
});

test('recognizes screenplays with episode and scene headings plus character label dialogue', () => {
  const text = `序章\n${calm}\n第1集：归来\n1-1 日 内 药房\n林晓（压低声音）：我不允许你把窗户打开！\n△她走回前台。\n使者：送到后交给我看。\n林晓："请你跟我来。"\n场景二 夜 外 长廊\n${conflict}\n第2集 回声\n${reversal}`;
  const report = analyzeManuscript(text);
  assert.deepEqual(report.chapters.map(({ title }) => title), ['序章', '第1集：归来', '第2集 回声']);
  assert.ok(report.metrics.dialoguePercent > 10);
  const scenes = analyzeManuscript(`第一幕 第一场 日 外 湖边\n${calm}\n第2场 夜 内 廊下\n${conflict}`);
  assert.deepEqual(scenes.chapters.map(({ kind }) => kind), ['scene', 'scene']);
  const fountain = analyzeManuscript(`INT. TICKET OFFICE - DAY\n${calm}\nEXT. ALLEY - NIGHT\n${conflict}\nINT./EXT. BUS - DAWN\n${reversal}\n夜/外 药房门口\n${calm}`);
  assert.deepEqual(fountain.chapters.map(({ title }) => title), ['INT. TICKET OFFICE - DAY', 'EXT. ALLEY - NIGHT', 'INT./EXT. BUS - DAWN', '夜/外 药房门口']);
  const block = analyzeStory(`INT. TICKET OFFICE - DAY\nMAYA\n(whispering)\nLet me see the other names.\n${calm}`);
  assert.ok(block.metrics.dialoguePercent > 20);
  checkSourceRanges(text, report);
});

test('recognizes Markdown section depth and standalone numbers without splitting CRLF prose', () => {
  const markdown = `# 药房夜话\n这部分放在扉页。\n\n## 雨\n${calm}\n### 甲\n${conflict}\n\n## 风\n${reversal}`;
  assert.deepEqual(analyzeManuscript(markdown).chapters.map(({ title }) => title), ['标题前原文', '雨', '风']);
  const numbers = `1\r\n\r\n${conflict}\r\n48\r\n${calm}\r\n\r\n2\r\n\r\n${reversal}`;
  const report = analyzeManuscript(numbers);
  assert.deepEqual(report.chapters.map(({ title }) => title), ['1', '2']);
  checkSourceRanges(numbers, report);
  assert.deepEqual(analyzeManuscript(`一、药房\n${calm}\n二、走廊\n${conflict}`).chapters.map(({ title }) => title), ['一、药房', '二、走廊']);
});

test('300,000-character unheaded paragraph has complete ranges and no split surrogate', () => {
  const text = `${'药'.repeat(5_999)}🌧${'雨'.repeat(293_999)}`;
  assert.equal(text.length, 300_000);
  const report = analyzeManuscript(text);
  assert.ok(report.chapters.length >= 40);
  assert.ok(report.chapters.every(chapter => chapter.kind === 'range' && (chapter.start === 0 || text.charCodeAt(chapter.start) !== 0xdf27)));
  assert.equal(report.chapters[0].end, 5_999);
  assert.ok(report.chapters.every(chapter => chapter.score === null && chapter.plot.length === 0));
  checkSourceRanges(text, report);
});

test('plot excerpts track the story through thirds and disclose sparse evidence', () => {
  const text = `第一章 水站\n他拿起纸袋，站在门口。${calm.repeat(2)}接着阿真打开橱柜，发现里面另有一份清单。${calm.repeat(2)}原来先一步回来的人早已把钥匙藏进柜子。`;
  const report = analyzeManuscript(text);
  assert.deepEqual(report.chapters[0].plot.map(event => event.label.split(' · ')[0]), ['开端', '推进', '章末']);
  assert.equal(report.chapters[0].plotNotice, null);
  assert.ok(report.chapters[0].plot[2].label.endsWith('反转线索'));
  checkSourceRanges(text, report);
  const noHooks = analyzeManuscript(`第一章 水站\n${calm.repeat(10)}盒盖很干净，最近有人擦过。`).chapters[0];
  assert.equal(noHooks.score, null);
  assert.match(noHooks.plot.at(-1).text, /擦过/u);
  assert.equal(noHooks.recommendations[0].title, '人工复核本章');
  assert.ok(noHooks.plotNotice);
});

test('dense headings are retained without merging their evidence', () => {
  const text = Array.from({ length: 2_000 }, (_, index) => `第${index + 1}集\n她拒绝签字。\n`).join('');
  const report = analyzeManuscript(text);
  assert.equal(report.chapters.length, 2_000);
  assert.equal(report.chapters[1_999].score, null);
  assert.equal(report.chapters[1_999].plot[0].text, '她拒绝签字。');
  checkSourceRanges(text, report);
  assert.throws(() => analyzeManuscript(`${text}第2001集\n她拒绝签字。`), ManuscriptStructureError);
});
