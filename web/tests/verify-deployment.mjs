import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const base = process.env.TEST_BASE_URL ?? 'https://onetil.de';
const catalog=JSON.parse(await readFile(new URL('../../data/forecast-labs.json',import.meta.url),'utf8'));
const files=Object.values(catalog).map(p=>p.artifact);
const artifacts = await Promise.all(files.map(async file=>({file,data:JSON.parse(await readFile(new URL(`../public/studies/${file}.json`,import.meta.url),'utf8'))})));
if (process.env.REQUIRE_COMPLETE_LABS) for (const artifact of artifacts) assert.equal(artifact.data.status,'ready',`${artifact.file} has not completed inference`);
let verified = false;
for (let attempt=0; attempt<12; attempt++) {
  try {
    for (const artifact of artifacts) {
      const response = await fetch(new URL(`/studies/${artifact.file}.json?verification=${Date.now()}`,base), {signal:AbortSignal.timeout(10000),cache:'no-store'});
      assert.equal(response.status,200);
      assert.ok(isDeepStrictEqual(await response.json(),artifact.data),`${artifact.file}: deployed data must match this build`);
    }
    verified = true; break;
  } catch(error) {
    console.log(`Deployment not yet verified (${attempt+1}/12): ${error.message}`);
    if (attempt<11) await new Promise(resolve=>setTimeout(resolve,10000));
  }
}
assert.ok(verified,'Deployment did not serve all expected comparisons');
const result = spawnSync(process.execPath,['--test','tests/production-smoke.mjs'], {stdio:'inherit',env:{...process.env,TEST_BASE_URL:base},timeout:120000});
assert.equal(result.status,0,'Deployed functional smoke checks failed');
const receipt={verifiedAt:new Date().toISOString(),base,commit:process.env.GITHUB_SHA ?? null,labs:artifacts.map(({file,data})=>({file,status:data.status,sourceEnd:data.observations.at(-1)?.date ?? null,sha256:createHash('sha256').update(JSON.stringify(data)).digest('hex'),models:data.models.map(m=>({model:m.model,revision:m.revision,checkpoints:m.entries.length}))}))};
if(process.env.DEPLOYMENT_RECEIPT_PATH) await writeFile(process.env.DEPLOYMENT_RECEIPT_PATH,JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt,null,2));
