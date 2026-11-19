// Build-time metadata only. Full model histories stay in static JSON assets,
// outside the Worker server module graph and server-rendered React payload.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {observationSummary} from './observation-summary.mjs';
const result={};
const observations=[];
const catalog=JSON.parse(await readFile(new URL('../../data/forecast-labs.json',import.meta.url),'utf8'));
for (const [series,profile] of Object.entries(catalog)) {
  const file=profile.artifact;
  let publication=null;
  try { publication=JSON.parse(await readFile(new URL(`../public/studies/${file}-status.json`,import.meta.url),'utf8')); } catch { /* First build before source check. */ }
  const data=JSON.parse(await readFile(new URL(`../public/studies/${file}.json`,import.meta.url),'utf8'));
  result[series]={seriesId:series,frequency:profile.frequency??"daily",horizon:profile.horizon??28,minimumHistory:512+6*(profile.horizon??28)+(profile.frequency==="hourly"?24:0),title:data.title ?? 'German electricity demand',status:data.status,generatedAt:data.generatedAt,source:data.source,publication,lastObservation:data.observations.at(-1)?.date ?? publication?.lastAvailableDate ?? null,artifactUrl:`/studies/${file}.json`};
  observations.push(observationSummary(data,{id:`lab-${series}`,profile,publication}));
}
for (const file of (await readdir(new URL('../../data/registry/',import.meta.url))).filter(file=>file.endsWith('.json'))) {
  const data=JSON.parse(await readFile(new URL(`../../data/registry/${file}`,import.meta.url),'utf8'));
  observations.push(observationSummary(data));
}
await mkdir(new URL('../.generated/',import.meta.url),{recursive:true});
await writeFile(new URL('../.generated/forecast-labs.json',import.meta.url),JSON.stringify(result)+'\n');
await writeFile(new URL('../.generated/observations.json',import.meta.url),JSON.stringify(observations)+'\n');
console.log(`Built lightweight indexes for ${observations.length} observation series.`);
