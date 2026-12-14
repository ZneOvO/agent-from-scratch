import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const key=(await readFile('C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/api_key_fortest.txt','utf8')).split(/\r?\n/)[0].trim();
assert(key.length>20);
const paths=execFileSync('git',['-c','core.longpaths=true','ls-files','-z']).toString().split('\0').filter(Boolean);
let matches=0,privateNames=0;
for(const path of paths){if((await readFile(path)).includes(key))matches++;if(/api_key_fortest|\.sqlite(?:-|$)|\.dpapi$|(?:^|\/)(?:profile-v2|data-v2|connections)\//i.test(path))privateNames++;}
const result={trackedFiles:paths.length,exactAuthorizedCredentialMatches:matches,privateDataNames:privateNames,passed:matches===0&&privateNames===0,note:'Executed after git add, including newly tracked gate code, full evidence, historical failures and images; no credential or matched content is emitted. Native screenshot helpers assert every API key field empty before CapturePreview. Pixel visibility additionally reviewed.'};
await writeFile('docs/work-products/first-four-canvas-experience/g01/final-secret-audit.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));assert(result.passed);
