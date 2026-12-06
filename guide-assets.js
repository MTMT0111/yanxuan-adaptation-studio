import { storyShelf } from './story-shelf-data.mjs';

const catalogueLifetime = 24 * 60 * 60 * 1000;
const allowedClockDrift = 5 * 60 * 1000;
let research;
let snapshot;
let exchangeCatalogue;

async function readJson(path, options) {
  const response = await fetch(new URL(path,import.meta.url),options);
  if (!response.ok) throw new Error('Guide asset unavailable');
  return response.json();
}

async function readCollection(path) {
  const rows = await readJson(path);
  if (!Array.isArray(rows) || !rows.every(row => row && /^[a-z0-9][a-z0-9-]*$/.test(row.id))) throw new Error('Invalid guide collection');
  return rows;
}

function readResearch() {
  const collections = {
    cases:'./research/editorial-library/cases.json',
    craft:'./research/editorial-library/craft.json',
    workshop:'./research/editorial-library/workshop.json',
    skills:'./skills/index.json',
    drama:'./research/scout-studies/drama.json',
    aigc:'./research/scout-studies/aigc.json',
    longform:'./research/scout-studies/longform.json',
  };
  return Promise.all(Object.entries(collections).map(async ([name,path]) => {
    try { return [name,await readCollection(path)]; }
    catch { return [name,null]; }
  })).then(pairs => {
    const {drama,aigc,longform,...library} = Object.fromEntries(pairs);
    return {...library, shelf:storyShelf, scouts:[drama,aigc,longform].flatMap(rows => rows || []),
      unavailableCollections:pairs.filter(([,rows]) => !rows).map(([name]) => name)};
  });
}

function verifiedCatalogue(result, asOf, now = Date.now()) {
  return Number.isFinite(asOf) && asOf <= now + allowedClockDrift && now - asOf < catalogueLifetime &&
    Array.isArray(result?.entries) && result.counts?.entries === result.entries.length && typeof result.partial === 'boolean' &&
    result.entries.every(entry => entry && Number.isSafeInteger(entry.number) && entry.number > 0 && typeof entry.title === 'string' && Array.isArray(entry.requests));
}

async function readSnapshot() {
  try {
    const result = await readJson('./exchange-catalogue.json',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    const asOf = Date.parse(result.generatedAt);
    return result.version === 1 && verifiedCatalogue(result,asOf) ? {result,asOf} : null;
  } catch { return null; }
}

// Reuse the directory's existing public reads when available. The guide never starts them.
export function recordGuideExchangeCatalog({state,result,asOf}) {
  if (state === 'loading') return;
  const next = state === 'ready' && verifiedCatalogue(result,asOf) ? {result,asOf} : null;
  if (exchangeCatalogue?.result === next?.result && exchangeCatalogue?.asOf === next?.asOf) return;
  exchangeCatalogue = next;
  document.dispatchEvent(new Event('guide:catalog-updated'));
}

export async function loadGuideAssets() {
  research ??= readResearch();
  snapshot ??= readSnapshot();
  const [library,cached] = await Promise.all([research,snapshot]);
  const fresh = [exchangeCatalogue,cached].filter(record => record && verifiedCatalogue(record.result,record.asOf));
  fresh.sort((a,b) => b.asOf-a.asOf);
  const catalogue = fresh[0];
  return {...library,catalog:catalogue?.result ?? null,catalogExpiresAt:catalogue ? catalogue.asOf + catalogueLifetime : null};
}
