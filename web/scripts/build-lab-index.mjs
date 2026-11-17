// Build-time metadata only. Full model histories stay in static JSON assets,
// outside the Worker server module graph and server-rendered React payload.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const result={};
const catalog=JSON.parse(await readFile(new URL('../../data/forecast-labs.json',import.meta.url),'utf8'));
for (const [series,profile] of Object.entries(catalog)) {
  const file=profile.artifact;
  let publication=null;
  try { publication=JSON.parse(await readFile(new URL(`../public/studies/${file}-status.json`,import.meta.url),'utf8')); } catch { /* First build before source check. */ }
  const data=JSON.parse(await readFile(new URL(`../public/studies/${file}.json`,import.meta.url),'utf8'));
  result[series]={seriesId:series,title:data.title ?? 'German electricity demand',status:data.status,generatedAt:data.generatedAt,source:data.source,publication,lastObservation:data.observations.at(-1)?.date ?? publication?.lastAvailableDate ?? null,artifactUrl:`/studies/${file}.json`};
}
await mkdir(new URL('../.generated/',import.meta.url),{recursive:true});
await writeFile(new URL('../.generated/forecast-labs.json',import.meta.url),JSON.stringify(result)+'\n');
console.log('Built lightweight forecast lab index.');
