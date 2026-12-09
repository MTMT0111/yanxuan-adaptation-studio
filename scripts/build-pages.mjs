import { mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({ options: { base: { type: 'string' }, output: { type: 'string' } } });
const base = values.base ?? '/yanxuan-adaptation-studio/';
const output = resolve(values.output ?? resolve(root, 'dist/pages'));
// Pages publishes this canonical public origin. It holds no OAuth credentials.
const productionOAuthOrigin = 'https://yanxuan-adaptation-studio.vercel.app';
const oauthOrigin = process.env.ZHIHU_OAUTH_ORIGIN?.trim() || productionOAuthOrigin;

// The artifact is public. Only reviewed static assets and browser modules belong here.
const browserFiles = [
  'workspace-layout.css','workspace-layout.js','platform-catalogue.css','market-front.css','market-front.js',
  'onboarding-guide.css', 'onboarding-guide.js', 'guide-state.mjs', 'guide-matcher.mjs', 'guide-assets.js', 'guide-prefill.js',
  'first-review.css', 'first-review.js', 'author-intake.mjs',
  'intake-rubric.mjs','screening-rubric-view.js','global-routes.mjs','global-desk.js','global-desk.css','market-cases.mjs',
  'platform-playbook.mjs','platform-playbook-data.mjs',
  'research/shelf-sources.json', 'editorial-library.js','scout-library.js','scout-review.css','prompt-trial.js',
  'research/scout-studies/drama.json','research/scout-studies/aigc.json','research/scout-studies/longform.json',
  'research/scout-studies/drama-media.json','research/scout-studies/aigc-media.json','research/scout-studies/longform-media.json','scout-media.css',
  'research/editorial-library/cases.json', 'research/editorial-library/craft.json', 'research/editorial-library/workshop.json',
  'story-shelf.js', 'story-shelf-data.mjs', 'shelf-picks.js', 'shelf-picks.css',
  'exchange-api.mjs', 'exchange-desk.js', 'exchange-editor.js', 'exchange-outcomes.mjs', 'exchange-outcomes.js', 'exchange.css', 'exchange-zhihu.js', 'exchange-zhihu.css', 'desk-navigation.css',
  'buyer-fit.mjs', 'buyer-desk.js', 'buyer-desk.css',
  'screening-intake.mjs', 'screening-panel.js', 'screening.css', 'screening-brief.mjs', 'screening-brief-view.js',
  'screening-zhihu.js', 'zhihu-citation.mjs',
  'pilot-review.mjs', 'pilot-review.js', 'pilot-review.css', 'pilot-field.js', 'pilot-field.css',
  'research/field-reads/2026-12-04.json', 'research/field-reads/2026-12-04-second.json',
  'scene-review.js','scene-review-panel.js','scene-review-store.mjs','scene-ballot.mjs','scene-review.css',
  'selection-batch.mjs', 'selection-panel.js', 'submission-history.mjs',
  'editorial-decision.mjs', 'international-review.mjs', 'overseas-desk.js', 'overseas-desk.css',
  'docs/demo/international-buyer-brief.md', 'docs/demo/editorial-review.webp', 'docs/hackathon-product-plan.pdf',
  'chapter-review.mjs', 'chapter-review-panel.js', 'task-templates.js', 'adaptation-spec.js', 'agent-panel.js', 'analysis.mjs', 'appearance.css', 'appearance.js',
  'audience-library.css', 'audience-library.js', 'audience-library.json', 'case-library.css',
  'case-library.js', 'cases.json', 'cooperation.js', 'cover.webp', 'development.css',
  'development.js', 'diagnosis.css', 'diagnosis.js', 'direction-panel.css', 'direction-panel.js',
  'import-manuscript.js', 'interface-copy.js', 'language.js', 'research-copy.js', 'manuscript.mjs', 'material-library.js',
  'material-library.json', 'project-library.js', 'project-store.js', 'prompt-revision.mjs',
  'prompt-studio.css', 'prompt-studio.js', 'reference-shelf.css', 'reference-shelf.js',
  'reference-shelf.json', 'review-file.mjs', 'review-transfer.js', 'samples.mjs', 'scene-core.mjs',
  'scene-dialog.css', 'scene-dialog.js', 'screen-studies.css', 'screen-studies.js',
  'screen-studies.json', 'service-desk.css', 'service-desk.js', 'site-runtime.js',
  'kanshan-assistant.css', 'kanshan-assistant.js', 'kanshan-guide.mjs',
  'kanshan/kanshan-idle.webp', 'kanshan/kanshan-sway.webp', 'kanshan/kanshan-greet.webp',
  'kanshan/kanshan-computer.webp', 'kanshan/kanshan-sleep.webp', 'kanshan/kanshan-dribble.webp',
  'entry-gate.css', 'entry-gate.js', 'zhihu-login.css', 'zhihu-login.js',
  'style-directions.mjs', 'styles.css', 'workspace.css',
  'docs/demo/scene-draft.json', 'reference-texts/a-small-incident.txt',
  'docs/demo/scene-template.md', 'docs/demo/scene-pilot.md', 'docs/demo/buyer-decision.webp', 'docs/demo/editorial-buyer-brief.pdf',
  'reference-texts/biscuit.txt', 'reference-texts/kong-yiji.txt', 'research/review-sample.json',
  'research/daily-sources.json', 'skills/index.json', 'skills/practitioner-sources.md',
  'skills/worked-example.md', 'study-media/look-credits.json', 'vendor/Geist-1.8.0.woff2',
  'vendor/Geist-OFL.txt', 'vendor/LICENSE-fflate.txt', 'vendor/LICENSE-lucide.txt',
  'vendor/fflate-0.8.3.js', 'vendor/review-tools.svg',
  'evaluation-v02-view.mjs', 'evaluation-panel.js', 'evaluation-panel.css', 'evaluation-demo.js', 'gallery-copy.js',
  'docs/demo/evaluation-v02-fixture.json',
];
const pages = [['diagnosis.html', 'index.html'], ['index.html', 'agent.html'], ['evaluation-demo.html', 'evaluation-demo.html'], ['gallery-preview.html', 'gallery-preview.html']];

function references(value, pattern) {
  if (typeof value === 'string') return pattern.test(value) ? [value.slice(1)] : [];
  if (value && typeof value === 'object') return Object.values(value).flatMap(member => references(member, pattern));
  return [];
}

function rewritePaths(text, routes) {
  return text.replace(/(["'\x60])\/([a-zA-Z0-9_./-]*)(?=[?#"'\x60$])/gu, (match, quoted, name) => {
    if (name === 'agent') return quoted + base + 'agent.html';
    if (!name || routes.has(name) || name === 'study-media/look-') return quoted + base + name;
    return match;
  });
}

async function main() {
  if (!/^\/(?:[0-9A-Za-z_-]+\/)*$/u.test(base)) throw new Error('Use a root-relative base ending in /, for example /yanxuan-adaptation-studio/.');
  if (oauthOrigin && (!oauthOrigin.startsWith('https://') || URL.parse(oauthOrigin)?.origin !== oauthOrigin)) {
    throw new Error('ZHIHU_OAUTH_ORIGIN must be a public HTTPS origin, without a path or trailing slash.');
  }
  await mkdir(output, { recursive: true });
  if ((await readdir(output)).length) throw new Error('Build output must be new or empty: ' + output);
  const canonicalRoot = await realpath(root);
  async function source(name) {
    const path = await realpath(resolve(root, name));
    const within = relative(canonicalRoot, path);
    if (!within || within.startsWith('..') || isAbsolute(within)) throw new Error('Source is outside the repository: ' + name);
    return readFile(path);
  }
  const json = async name => JSON.parse(await source(name));
  const mediaPattern = /^\/study-media\/[a-z0-9][a-z0-9-]{0,75}\.webp$/u;
  const media = [];
  for (const filename of ['diagnosis.html', 'index.html', 'appearance.css', 'story-shelf-data.mjs']) {
    const text = (await source(filename)).toString('utf8');
    media.push(...Array.from(text.matchAll(/\/study-media\/[a-z0-9-]+\.webp/gu), found => found[0].slice(1)));
  }
  for (const filename of ['audience-library.json', 'material-library.json', 'screen-studies.json','research/scout-studies/drama-media.json','research/scout-studies/aigc-media.json','research/scout-studies/longform-media.json']) {
    media.push(...references(await json(filename), mediaPattern));
  }
  for (const filename of Object.keys(await json('study-media/look-credits.json'))) {
    if (!/^[a-z-]+$/u.test(filename)) throw new Error('Unexpected art-direction ID in the photo credits.');
    media.push('study-media/look-' + filename + '.webp');
  }
  const methods = references(await json('skills/index.json'), /^\/skills\/[a-z][a-z0-9-]*\/SKILL\.md$/u);
  const routes = new Set([...browserFiles, ...media, ...methods]);
  const knownSecrets = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:github_pat_[A-Za-z0-9_]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{26,})\b/u;
  const artifacts = new Map();
  for (const [input, destination] of [...Array.from(routes, file => [file, file]), ...pages]) {
    const content = await source(input);
    const type = extname(input);
    if (['.webp', '.woff2', '.pdf'].includes(type)) {
      artifacts.set(destination, content);
      continue;
    }
    let text = content.toString('utf8');
    if (knownSecrets.test(text)) throw new Error('Possible credential in public asset: ' + input);
    if (input === 'research/daily-sources.json') {
      const {version, items} = JSON.parse(text);
      const fields = ['title', 'url', 'via', 'topic', 'foundAt', 'quoteMatched'];
      text = JSON.stringify({version, items: items.map(item => Object.fromEntries(fields.map(field => [field, item[field]]))) });
    }
    if (!['site-runtime.js', 'zhihu-login.js'].includes(input) && ['.html', '.js', '.mjs', '.css', '.json'].includes(type)) {
      text = rewritePaths(text, routes);
    }
    if (type === '.html') {
      const authMeta = oauthOrigin ? `\n    <meta name="zhihu-oauth-origin" content="${oauthOrigin}">` : '';
      text = text.replace('<head>', '<head>\n    <meta name="deployment" content="pages">' + authMeta);
    }
    artifacts.set(destination, text);
  }

  // The separate catalogue job replaces this marker only after it verifies a complete snapshot.
  artifacts.set('exchange-catalogue.json', JSON.stringify({ status: 'unavailable' }));
  artifacts.set('.nojekyll', '');
  for (const [destination, content] of artifacts) {
    const path = resolve(output, destination);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, { flag: 'wx' });
  }
  console.log('Built %d public files for %s at %s', artifacts.size, base, output);
}

try { await main(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
