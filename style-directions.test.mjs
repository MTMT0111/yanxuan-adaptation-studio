import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listDirections, suggestDirections } from './style-directions.mjs';

const examples = [
  ['urban-flow', '霓虹溅在车窗上。她从便利店出来，穿过地铁闸机，和送伞的人擦肩而过。'],
  ['urban-documentary', '菜市场的摊主在称重，楼道里的广播叫居民下楼领水。'],
  ['suspense-cold', '监控里少了一段时间，抽屉上的指纹不对，走廊传来陌生号码的铃声。'],
  ['watercolor-daily', '晨光扫过厨房。外婆揭开锅盖，煮粥的蒸汽轻轻拂到脸上。'],
  ['period-blocking', '宫女捧着圣旨停在回廊。太子从屏风后出来，府门三声鼓响。'],
  ['noir-hard-light', '百叶窗投下条纹。他按住纸，逼她签字。'],
  ['warm-interior', '台灯亮着。她把杯子推过去，给他让出座位。'],
  ['sci-fi-geometry', '她在空间站启动程序，舱门的故障指示灯亮起。'],
];

test('the selected words lead to distinct directions and anchored reasons', () => {
  for (const [id, text] of examples) {
    const recommendations = suggestDirections(text);
    const [featured] = recommendations;
    assert.equal(featured.id, id);
    assert.equal(recommendations.length, examples.length);
    assert.ok(featured.matched.length > 1);
    for (const signal of featured.matched) {
      assert.ok(text.includes(signal));
      assert.ok(featured.reason.includes(`「${signal}」`));
    }
    assert.ok(featured.shots[0].includes(featured.matched[0]));
  }
});

test('ambiguous material gets a starting point and keeps all manual alternatives', () => {
  for (const passage of [undefined, '', '他在工作。', '事情就是这样。']) {
    const recommendations = suggestDirections(passage);
    assert.equal(recommendations[0].id, 'urban-documentary');
    assert.match(recommendations[0].reason, /证据有限/u);
    assert.equal(new Set(recommendations.map(({ id }) => id)).size, examples.length);
  }
});

test('every option includes a usable palette, shots and separately labeled resources', () => {
  const all = listDirections();
  const skillUrls = new Set();
  for (const direction of all) {
    assert.ok(direction.label && direction.reference && direction.tradeoff);
    assert.deepEqual(direction.matched, []);
    assert.ok(direction.palette.length >= 4 && direction.palette.every(color => /^#[0-9a-f]{6}$/iu.test(color)));
    assert.ok(direction.shots.length >= 2);
    assert.deepEqual(new Set(direction.resources.map(({ kind }) => kind)), new Set(['reference', 'tool', 'skill']));
    for (const resource of direction.resources) {
      assert.equal(new URL(resource.url).protocol, 'https:');
      if (resource.kind === 'skill') {
        assert.match(resource.url, /\/SKILL\.md$/u);
        skillUrls.add(resource.url);
      }
    }
  }
  assert.ok(skillUrls.size >= 2);
  all[0].palette[0] = '#000000';
  all[0].resources[0].url = 'https://example.invalid';
  assert.notEqual(listDirections()[0].palette[0], '#000000');
  assert.notEqual(listDirections()[0].resources[0].url, 'https://example.invalid');
});
