import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadExchange} from '../exchange-api.mjs';

const output = resolve(process.argv[2] || 'dist/pages/exchange-catalogue.json');
const token = process.env.GITHUB_TOKEN;
const fetchImpl = (input,options) => {
  const url = new URL(input);
  if (url.origin !== 'https://api.github.com' || !url.pathname.startsWith('/repos/MTMT0111/yanxuan-adaptation-studio/')) {
    throw new Error('Unexpected catalogue data source.');
  }
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization','Bearer ' + token);
  return fetch(url,{...options,headers,redirect:'error'});
};
const catalog = await loadExchange({fetchImpl,requestBudget:1000,signal:AbortSignal.timeout(180000)});
if (catalog.partial) throw new Error('Incomplete exchange data. Catalogue not published.');
const snapshot = {version:1,generatedAt:new Date().toISOString(),...catalog};
await writeFile(output,JSON.stringify(snapshot),'utf8');
console.log('Built snapshot of %d listed titles (%d direct author listings) and %d verified requests.',
  catalog.counts.entries,catalog.entries.filter(entry=>entry.listingMode==='author-direct').length,catalog.counts.requests);
