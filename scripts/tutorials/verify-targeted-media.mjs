/** A partial refresh must preserve every non-target asset and all course catalog bytes/provenance. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base=process.env.TUTORIAL_UI_SOURCE_COMMIT,targets=process.argv[2]?.split(','),node=process.env.TUTORIAL_EVIDENCE_NODE;
assert(base&&targets?.length&&node,'Explicit source commit, evidence node and target clip IDs required');
const sha=b=>createHash('sha256').update(b).digest('hex');
const gitFile=path=>execFileSync('git',['-c','core.longpaths=true','show',`${base}:${path}`],{maxBuffer:8*1024*1024});
const path='apps/web/public/tutorials/media-manifest.json',before=JSON.parse(gitFile(path)),after=JSON.parse(await readFile(path));
const targetPaths=targets.flatMap(id=>[`/tutorials/video/${id}.webm`,`/tutorials/video/${id}-poster.png`]);
assert.deepEqual(after.counts,before.counts);assert.equal(after.assets.length,before.assets.length);
const checks=[];
for(const asset of after.assets){
 const file='apps/web/public'+asset.path,bytes=await readFile(file),prior=before.assets.find(a=>a.path===asset.path);
 assert.equal(bytes.length,asset.bytes);assert.equal(sha(bytes),asset.sha256);
 const target=targetPaths.includes(asset.path);
 if(target){assert.equal(asset.uiSourceCommit,base);assert.notEqual(asset.sha256,prior.sha256);}
 else {assert.deepEqual(asset,prior);assert(bytes.equals(gitFile(file)),`Non-target bytes changed: ${file}`);}
 checks.push({path:asset.path,sha256:asset.sha256,bytes:asset.bytes,uiSourceCommit:asset.uiSourceCommit,target,nonTargetSourceAndBytesPreserved:!target});
}
assert.equal(checks.filter(c=>c.target).length,targets.length*2);
const stableFiles=['apps/web/src/tutorials/catalog/tutorials.json','scripts/tutorials/content-data.mjs'];
const catalog=[];for(const file of stableFiles){const bytes=await readFile(file);assert(bytes.equals(gitFile(file)),`Stable course content changed: ${file}`);catalog.push({file,sha256:sha(bytes)});}
assert.equal(after.catalogSha256,catalog[0].sha256);
assert.equal(after.totalMediaBytes,checks.reduce((n,a)=>n+a.bytes,0));
const result={baseCommit:base,targetClips:targets,assets:checks.length,changedAssets:checks.filter(c=>c.target).length,unchangedAssets:checks.filter(c=>!c.target).length,totalMediaBytes:after.totalMediaBytes,previousTotalMediaBytes:before.totalMediaBytes,deltaBytes:after.totalMediaBytes-before.totalMediaBytes,catalog,checks};
await writeFile(`docs/work-products/canvas-onboarding-refinement/${node}/targeted-integrity.json`,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({assets:result.assets,changedAssets:result.changedAssets,unchangedAssets:result.unchangedAssets,totalMediaBytes:result.totalMediaBytes,deltaBytes:result.deltaBytes}));
