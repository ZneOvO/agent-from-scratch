import assert from 'node:assert/strict';
import { readFile, writeFile, stat, cp } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const bundle=resolve(process.argv[2]),zip=`${bundle}.zip`,out=resolve('docs/work-products/canvas-visual-interaction-overhaul/g01');
const manifest=JSON.parse(await readFile(`${zip}.manifest.json`,'utf8'));
const hash=createHash('sha256');for await(const bytes of createReadStream(zip))hash.update(bytes);
const sha256=hash.digest('hex');assert.equal(sha256,(await readFile(`${zip}.sha256`,'utf8')).split(' ')[0]);
const forbidden=manifest.filter(x=>/api_key_fortest|\.dpapi$|\.sqlite(?:-wal|-shm)?$|(?:^|\/)(?:profile-v2|data-v2|connections)\//i.test(x.path));assert.deepEqual(forbidden,[]);
const product=manifest.filter(x=>x.path.startsWith('app/dist/'));
const fixturePaths=product.filter(x=>/fixture|harness|native-driver|canvas-g01/i.test(x.path));assert.deepEqual(fixturePaths,[]);
const testRoutes=[];
for(const file of product){const text=await readFile(join(bundle,file.path),'utf8');if(/\/fixture-(?:counts|baseline|hold|release)/.test(text))testRoutes.push(file.path);}
assert.deepEqual(testRoutes,[]);
const launcher=await readFile('scripts/launcher/DesktopSettings.cs','utf8');assert(launcher.includes('if (!Test || !Int32.TryParse'));assert(launcher.includes('CDP requires an explicit isolated test profile'));
const nodeLock=JSON.parse(await readFile('scripts/launcher/node-lock.json','utf8'));assert.equal(manifest.find(f=>f.path==='runtime/node.exe').sha256,nodeLock.sha256);
const required=['runtime/LICENSE.txt','THIRD-PARTY-NOTICES.json','WebView2-SDK-LICENSE.txt','WebView2-SDK-NOTICE.txt','WebView2-Runtime-LICENSE.html'];for(const file of required)assert(manifest.some(f=>f.path===file));
const report={sourceCommit:'797c8ac2dbad5dbdb0de716c4232f82f5620cec0',zip,sha256,bytes:(await stat(zip)).size,fileCount:manifest.length,uncompressedBytes:manifest.reduce((sum,f)=>sum+f.bytes,0),release:JSON.parse(await readFile(join(bundle,'release.json'),'utf8')),forbiddenProfileOrCredentialPaths:forbidden,testRoutes,fixturePaths,debugDefault:'Off; CDP accepted only with explicit --desktop-test and --test-cdp flags, guarded by non-input desktop check',credentialAudit:'No personal credential files read. Filename/content origin checks, immutable official archives and product-only builds; no personal profiles or historical real Runs enter packaging.',licenses:required,realModelCalls:0,realWebpageCalls:0};
await cp(`${zip}.manifest.json`,join(out,'zip-manifest.json'));
await writeFile(join(out,'artifact-summary.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
