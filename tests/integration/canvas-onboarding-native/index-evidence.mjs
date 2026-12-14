import {readdir,readFile,writeFile,stat,mkdir,cp} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,relative,resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('D:/CodexTaskData/workshop-runtime-guidance-polish/g01');
const destination=resolve('docs/work-products/workshop-runtime-guidance-polish/g01');
await mkdir(destination,{recursive:true});
// Only task-created profile event logs; never inspect credentials or business data.
const profileLogs=join(root,'native/profile-events');await mkdir(profileLogs,{recursive:true});
for(const entry of await readdir(join(root,'profiles'),{withFileTypes:true})){if(!entry.isDirectory()||!entry.name.startsWith('teaching-'))continue;const event=join(root,'profiles',entry.name,'native-events.jsonl');try{await cp(event,join(profileLogs,entry.name+'.jsonl'));}catch(error){if(error.code!=='ENOENT')throw error;}}
const entries=[];
async function digest(path){const h=createHash('sha256');for await(const chunk of createReadStream(path))h.update(chunk);return h.digest('hex');}
async function walk(path){for(const item of await readdir(path,{withFileTypes:true})){const full=join(path,item.name);if(item.isDirectory())await walk(full);else if(item.isFile())entries.push({path:relative(root,full).replaceAll('\\','/'),bytes:(await stat(full)).size,sha256:await digest(full)});}}
for(const item of await readdir(root,{withFileTypes:true}))if(item.isDirectory()&&(item.name==='native'||item.name==='logs'||/^(native-budget-|session-course-)/.test(item.name)))await walk(join(root,item.name));
for(const item of await readdir(root,{withFileTypes:true}))if(item.isFile()){const path=join(root,item.name);entries.push({path:item.name,bytes:(await stat(path)).size,sha256:await digest(path)});}
entries.sort((a,b)=>a.path.localeCompare(b.path));
const packageAudit=JSON.parse(await readFile(join(root,'package-audit.json'),'utf8'));
assert.equal(await digest(packageAudit.zip),packageAudit.sha256,'delivery ZIP remains byte identical');
const productionSources=JSON.parse(await readFile(join(root,'production-source-map.json'),'utf8'));
for(const file of productionSources)assert.equal(await digest(resolve(file.path)),file.sha256,`production checkpoint changed: ${file.path}`);
const index={root,scope:'Top-level reports/configs, logs, native artifacts, budget UI evidence and final L5 E2E evidence. Each failed attempt is retained.',excluded:['Extracted runtime/node_modules duplicates: canonical ZIP inventory and fixture preparation hashes identify their source; kept on disk.','Task-owned profiles and TEMP caches: retained, not published as source/package artifacts. Relevant copied baseline input hashes and protocol/evidence JSON are separately indexed.'],files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),package:{path:packageAudit.zip,bytes:packageAudit.bytes,sha256:packageAudit.sha256,sourceCommit:packageAudit.sourceCommit},entries};
await writeFile(join(destination,'artifact-sha256.json'),JSON.stringify(index,null,2)+'\n');
const commands=[];
for(const item of await readdir(root)){if(!item.endsWith('.config.result.json'))continue;const configPath=join(root,item.replace('.result.json','.json')),result=JSON.parse(await readFile(join(root,item),'utf8')),config=JSON.parse((await readFile(configPath,'utf8')).replace(/^\uFEFF/,''));commands.push({id:item.replace('.config.result.json',''),command:result.command,cwd:result.cwd,log:config.log,exitCode:result.exit_code,elapsedSeconds:result.elapsed_seconds,desktop:result.desktop,inputDesktopBefore:result.input_desktop_before,inputDesktopAfter:result.input_desktop_after,desktopWasNotSwitched:result.desktop_was_not_switched,config:configPath,result:join(root,item)});}
await writeFile(join(destination,'native-command-results.json'),JSON.stringify({python:'C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe',runner:'tests/integration/n06/perf/isolated_desktop.py',commonEnvironment:{TEMP:root+'/temp',TMP:root+'/temp',CANVAS_PYTHON:'C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'},specialEnvironment:{budget:{BUDGET_BASELINE_FIXTURE:'D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2',BUDGET_NATIVE_BUNDLE:'Canvas fixture bundle from canvas-fixture-latest.json',BUDGET_BROWSER_OUTPUT:'taskRoot/native-budget-<attempt>'},legacy:{BUDGET_BASELINE_FIXTURE:'D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2',LEGACY_BOOTSTRAP_BUNDLE:'Canvas fixture bundle from canvas-fixture-latest.json'},headlessCourse:{LEVEL05_FRONTEND_PORT:'3196',LEVEL05_FIXTURE_PORT:'3197',LEVEL05_EVIDENCE_DIR:root+'/session-course-01',LEVEL05_RETAIN_SCENE:'1',N04_CUSTOMER_LAYOUT:'1',LEVEL07_TEACHING_EVIDENCE:'1',LEVEL05_TEST_TIMEOUT_MS:'900000',LEVEL05_RECOVERY_TIMEOUT_MS:'300000',LEVEL05_RESUME_SCENE:'absent'}},commands:commands.sort((a,b)=>a.id.localeCompare(b.id))},null,2)+'\n');
console.log(JSON.stringify({files:index.files,bytes:index.bytes,nativeCommands:commands.length,destination},null,2));
