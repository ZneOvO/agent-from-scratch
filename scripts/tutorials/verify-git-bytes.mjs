import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve,relative} from 'node:path';
import {Buffer} from 'node:buffer';
const taskRoot=process.env.TUTORIAL_DATA_ROOT,evidence=process.env.TUTORIAL_EVIDENCE_DIR;
if(!taskRoot||!evidence)throw Error('Set TUTORIAL_DATA_ROOT and TUTORIAL_EVIDENCE_DIR; no historical defaults.');
const git=(args,maxBuffer=1024*1024)=>execFileSync('git',['-c','core.longpaths=true',...args],{cwd:process.cwd(),maxBuffer}),sha=b=>createHash('sha256').update(b).digest('hex');
const parent=git(['rev-parse','HEAD']).toString().trim();
const files=git(['ls-files','-z','apps/web/public/tutorials','apps/web/src/tutorials/catalog','scripts/tutorials']).toString().split('\0').filter(Boolean);
await mkdir(taskRoot,{recursive:true});const folder=await mkdtemp(join(resolve(taskRoot),'checkout-')),prefix=folder.replaceAll('\\','/')+'/';
if(relative(resolve(taskRoot),resolve(folder)).startsWith('..'))throw Error('Export escaped task data root');
execFileSync('git',['-c','core.longpaths=true','checkout-index','--prefix='+prefix,'-z','--stdin'],{cwd:process.cwd(),input:Buffer.from(files.join('\0')+'\0')});
const checks=[];for(const path of files){const work=await readFile(path),blob=git(['cat-file','blob',':'+path],Math.max(1024*1024,work.byteLength+1024)),fresh=await readFile(join(folder,path));if(sha(work)!==sha(blob)||sha(fresh)!==sha(blob))throw Error('Byte mismatch: '+path);checks.push({path,sha256:sha(blob),worktreeEqualsBlob:true,freshCheckoutEqualsBlob:true});}
const manifest=JSON.parse(await readFile(join(folder,'apps/web/public/tutorials/media-manifest.json'),'utf8'));const catalogSha256=sha(await readFile(join(folder,'apps/web/src/tutorials/catalog/tutorials.json')));if(catalogSha256!==manifest.catalogSha256)throw Error('Catalog hash differs after fresh checkout');
const result={parentCommit:parent,verifiedSource:'staged index, before final commit',freshCheckoutDirectory:folder,method:'git checkout-index into a fresh task directory plus git cat-file of each staged blob',files:checks.length,catalogSha256,manifestCatalogSha256:manifest.catalogSha256,checks};await writeFile(`${evidence}/git-byte-verification.json`,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({files:checks.length,catalogSha256,freshCheckoutDirectory:folder}));
