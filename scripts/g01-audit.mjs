import { readFile, writeFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const source = 'C:/Users/23985/Documents/ChatGPT/从零开始的agent学习';
const baseline = '6da3d0131d7ecee671dbde63702f80a22604178b';
const git = (...args) => execFileSync('git', ['-c', 'core.longpaths=true', ...args]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const specification = JSON.parse(await readFile(join(source, 'docs/plans/first-four-canvas-experience/supporting/baseline.json'), 'utf8'));
const overlay = [];
for (const item of specification.overlay_files) { const original=await readFile(join(source,item.path)); const blob=git('show', `${baseline}:${item.path}`); overlay.push({ path: item.path, expected: item.sha256, source: hash(original), baseline: hash(blob), gitNormalizedEqual: original.toString('utf8').replaceAll('\r\n','\n')===blob.toString('utf8').replaceAll('\r\n','\n') }); }
git('merge-base', '--is-ancestor', baseline, 'HEAD');
const paths = git('ls-files','-z').toString().split('\0').filter(Boolean), suspicious = [];
for (const path of paths) {
  if (/api_key_fortest|\.sqlite(?:-|$)|\.dpapi$|(?:^|\/)profile-v2\//i.test(path)) suspicious.push({ path, reason:'private-file-name' });
  if ((await stat(path)).size > 4*1024*1024) continue;
  const text = (await readFile(path)).toString('utf8');
  if (/\bsk-[A-Za-z0-9]{25,}\b/.test(text)) suspicious.push({path,reason:'credential-shaped-token'});
}
const report = { head:git('rev-parse','HEAD').toString().trim(), sourceMaster:git('-C',source,'rev-parse','master').toString().trim(), baselineAncestor:true, overlay, overlayPass:overlay.every(x=>x.source===x.expected&&x.gitNormalizedEqual), suspicious };
await writeFile('docs/work-products/first-four-canvas-experience/g01/baseline-audit.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({head:report.head,sourceMaster:report.sourceMaster,overlayFiles:overlay.length,overlayPass:report.overlayPass,suspicious}));
if(!report.overlayPass||suspicious.length)process.exitCode=1;
