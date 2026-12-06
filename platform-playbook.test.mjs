import assert from 'node:assert/strict';
import test from 'node:test';
import { routeBrief } from './global-routes.mjs';
import { launchContext, launchLink, localizationTask, marketKey } from './platform-playbook.mjs';

test('pilot handoff round-trips only market, channel and route', () => {
  const hash = launchLink('prompt-studio', 'es', 'youtube', 'distribution');
  assert.deepEqual(launchContext(hash), { market: 'es', channel: 'youtube', route: 'distribution' });
  assert.equal(launchContext('#prompt-studio?market=constructor&channel=tiktok&route=development'), null);
  assert.equal(launchContext('#prompt-studio?market=br&channel=__proto__&route=development'), null);
  assert.equal(launchContext('#prompt-studio?market=br&channel=tiktok&route=publication'), null);
  assert.equal(marketKey('en-GB'), 'uk');
  assert.equal(marketKey('es-MX'), 'es');
});

test('localization separates reader check from a channel test using one baseline', () => {
  const development = localizationTask({ market: 'us', channel: 'tiktok', route: 'development' }, 1);
  assert.match(development, /Output locale: en-US/);
  assert.match(development, /action or a prop/);
  assert.match(development, /Reader check.*\n+Platform pilot: use the same reader-approved localization/s);
  assert.match(development, /TikTok/);
  assert.match(development, /two endings/);
  const distribution = localizationTask({ market: 'br', channel: 'youtube', route: 'distribution' }, 1);
  assert.match(distribution, /Output locale: pt-BR/);
  assert.match(distribution, /supplied in\/out times/);
  assert.match(distribution, /Change only the opening/);
  assert.doesNotMatch(distribution, /TikTok|undefined/);
});

test('private test remains the default and only the internal worksheet takes the editor note', () => {
  const note = 'Unpublished feedback for editor';
  const worksheet = routeBrief('development', 'en-GB', 'Test scene', note, []);
  assert.match(worksheet, /U\.K\. English/);
  assert.match(worksheet, /Private reader test or screener/);
  assert.ok(worksheet.includes(note));
  const task = localizationTask({ market: 'uk', channel: 'direct', route: 'development' }, 1);
  assert.ok(!task.includes(note));
  assert.doesNotMatch(task, /Channel assets|Platform pilot:/);
});
