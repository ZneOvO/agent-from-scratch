import { readFile, writeFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
const bundle=resolve(process.argv[2]), zip=bundle+'.zip';
const manifest=JSON.parse(await readFile(zip+'.manifest.json','utf8'));
const release=JSON.parse(await readFile(join(bundle,'release.json'),'utf8'));
const nodeLock=JSON.parse(await readFile('scripts/launcher/node-lock.json','utf8'));
const source='C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/api_key_fortest.txt';
// Read only the explicitly authorized file; never persist or print its tokens.
const tokens=[...new Set((await readFile(source,'utf8')).match(/[A-Za-z0-9_-]{24,}/g)??[])];
const shippedProduct=manifest.filter(x=>x.path.startsWith('app/dist/')||['Agent学习.exe','使用说明.txt','release.json'].includes(x.path));
const secretMatches=[];
for(const item of shippedProduct){const bytes=await readFile(join(bundle,item.path));if(tokens.some(token=>bytes.includes(token)))secretMatches.push(item.path);}
const privateNames=manifest.filter(x=>/api_key_fortest|\.dpapi$|\.sqlite|(?:^|\/)(?:profile-v2|data-v2|connections)\//i.test(x.path)).map(x=>x.path);
const licenses=['runtime/LICENSE.txt','THIRD-PARTY-NOTICES.json','WebView2-SDK-LICENSE.txt','WebView2-SDK-NOTICE.txt','WebView2-Runtime-LICENSE.html'];
const report={zip,sha256:(await readFile(zip+'.sha256','utf8')).split(' ')[0],zipBytes:(await stat(zip)).size,files:manifest.length,uncompressedBytes:manifest.reduce((sum,x)=>sum+x.bytes,0),release,nodeExecutableMatchesOfficialLock:manifest.find(x=>x.path==='runtime/node.exe')?.sha256===nodeLock.sha256,exeSha256:createHash('sha256').update(await readFile(join(bundle,'Agent学习.exe'))).digest('hex'),licenses:licenses.map(path=>({path,present:manifest.some(x=>x.path===path)})),privateNames,secretMatches,secretScanScope:'Exact in-memory tokens from the authorized source credential file checked against all shipped product dist/native/README/release metadata. Dependency/runtime provenance follows frozen package lock and hash-locked official archives; source tracked-file scan separately recorded.',scannedProductFiles:shippedProduct.length};
await writeFile('docs/work-products/first-four-canvas-experience/g01/artifact-summary.json',JSON.stringify(report,null,2));console.log(JSON.stringify({files:report.files,zipBytes:report.zipBytes,exeSha256:report.exeSha256,nodeExecutableMatchesOfficialLock:report.nodeExecutableMatchesOfficialLock,privateNames,secretMatches}));
if(secretMatches.length||privateNames.length||!report.nodeExecutableMatchesOfficialLock||report.licenses.some(x=>!x.present))process.exitCode=1;
