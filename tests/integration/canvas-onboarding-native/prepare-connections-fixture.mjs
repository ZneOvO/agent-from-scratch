// Copy real files from an already extracted candidate; native runtime ACL checks reject junctions.
// Only this dedicated task fixture's server is compiled; never use it as the deliverable ZIP.
import {mkdir,readdir,copyFile,cp,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {build} from 'esbuild';
import {assert,hash,taskRoot} from './common.mjs';
const source=resolve(process.argv[2]);assert(source.replaceAll('\\','/').startsWith(taskRoot+'/native-extract-'));
const target=join(taskRoot,`native-connections-fixture-${Date.now()}`);await mkdir(target);await mkdir(join(target,'app/dist/server'),{recursive:true});
for(const entry of await readdir(source,{withFileTypes:true}))if(entry.isFile())await copyFile(join(source,entry.name),join(target,entry.name));
await copyFile(join(source,'app/package.json'),join(target,'app/package.json'));
for(const path of ['runtime','app/node_modules','app/dist/web'])await cp(join(source,path),join(target,path),{recursive:true});
const server=join(target,'app/dist/server/index.js');await build({entryPoints:['tests/integration/canvas-onboarding-native/connections-server.ts'],bundle:true,platform:'node',format:'esm',packages:'external',target:'node24',outfile:server});
const evidence={source,target,realFileCopies:['runtime','app/node_modules','app/dist/web'],nativeExeSha256:hash(await readFile(join(target,'Agent学习.exe'))),serverSha256:hash(await readFile(server)),fixtureSourceSha256:hash(await readFile('tests/integration/canvas-onboarding-native/connections-server.ts')),note:'Actual candidate EXE and renderer/runtime bytes; separate deterministic backend refuses non-test startup. Profiles remain fresh UUID junctions. No existing bundle was modified.'};
assert.equal(evidence.nativeExeSha256,hash(await readFile(join(source,'Agent学习.exe'))));await writeFile(join(target,'fixture-preparation.json'),JSON.stringify(evidence,null,2));await writeFile(join(taskRoot,'native-connections-fixture-latest.json'),JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence,null,2));
