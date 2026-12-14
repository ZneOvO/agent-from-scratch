// Run with tsx --tsconfig <BASELINE>/tsconfig.json before modifying product source.
// The imported source and all receipts are from the approved, read-only baseline.
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
const baseline = process.env.BUDGET_BASELINE_SOURCE;
const output = process.env.BUDGET_BASELINE_OUTPUT;
if (!baseline || !output) throw Error('Explicit isolated source/output required');
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: baseline, encoding: 'utf8' }).trim();
if (sourceCommit !== 'ca08e4b6017cd3824275450e5da7f89a3124dff2') throw Error('Wrong baseline');
const load = path => import(pathToFileURL(join(baseline, path)).href);
const canvas = await load('tests/fixtures/canvas.ts');
const levels = await load('packages/levels/src/index.ts');
const server = await load('packages/levels/server/index.ts');
const { submissionApplicationFixture } = await load('tests/fixtures/level05/submission-application.ts');
const { artifact } = await load('tests/fixtures/level05/session-artifact.ts');
const save = async (name, value) => { const path = join(output, name); await mkdir(resolve(path, '..'), {recursive:true}); await writeFile(path, JSON.stringify(value, null, 2)); };
await mkdir(output, {recursive:true});
const h = await canvas.fixtureCanvasService({directory:join(output,'canvas-store')});
const vectors = [];
for (const levelId of levels.CANVAS_LEVEL_IDS) {
  await canvas.teachFixtureCanvas(h, levelId);
  for (const task of levels.getCanvasTaskSet(levelId).cases) {
    const request = h.request(levelId, {kind:'case',taskSetVersion:'2.0.0',caseId:task.caseId});
    // Non-default calls on the completed L4 method exercise full restoration.
    if (levelId === 'build-loop') request.maxModelCalls = 5;
    const run = await h.run(request);
    const result = await h.evaluate(run.runId);
    if (result.judgment.outcome !== 'success') throw Error(JSON.stringify(result));
  }
  const completion = await h.service.lastPassedExecution(h.sessionId, canvas.FIXTURE_WORKSPACE, levelId);
  const task = levels.getCanvasTaskSet(levelId).cases[0];
  const request = h.request(levelId, {kind:'case',taskSetVersion:'2.0.0',caseId:task.caseId});
  if (levelId === 'build-loop') request.maxModelCalls = 5;
  const run = await h.run(request); // deliberately not evaluated
  const compiled = await h.service.compile(h.sessionId, request);
  vectors.push({levelId,request,runId:run.runId,compiled,completion});
}
await save('canvas-vectors.json', vectors);
await h.close();
const steps = ['arithmetic','conditionals'].flatMap(topic => [{urls:[levels.BUILD_LOOP_URLS[topic]]},{text:JSON.stringify(artifact(topic))},{text:JSON.stringify(artifact(topic,'self-test'))}]);
const f = await submissionApplicationFixture({directory:join(output,'session-profile'),steps,submissionService:server.createSessionSubmissionService({requiredOrigin:'test'})});
const works = {}; let fence = 0;
for (const [id,topic] of [['a','arithmetic'],['b','conditionals']]) {
  await f.create(id,topic); const runIds = [];
  for (const [revision,text] of ['exercise','self-test'].entries()) {
    const input = await f.add('initial',text,null,id);
    const run = await f.start(input.inputId,id,++fence,revision === 0 ? 0 : 2);
    const final = await f.finish(run.state.connection);
    if (final.report?.status !== 'completed') throw Error(JSON.stringify(final));
    await f.until(()=>f.send('/api/v1/workspaces/workspace/session-run'),r=>r.json().active===null);
    runIds.push(run.state.connection.runId);
  }
  works[topic] = {agentSessionId:id,exerciseRunId:runIds[0],finalRunId:runIds[1]};
  await save(`session-${id}-archive.json`, (await f.send(`/api/v1/agent-sessions/${id}?workspaceId=workspace`)).json().archive);
}
const request = {schemaVersion:'1.0.0',commandId:randomUUID(),workspaceId:'workspace',...works,configurationFingerprint:f.fingerprint};
const result = await f.send('/api/v1/submissions',request);
if (result.statusCode !== 200 || result.json().report.status !== 'passed') throw Error(result.body);
await save('session-vector.json',{configuration:f.configuration,fingerprint:f.fingerprint,solution:f.solution,request,result:result.json(),fixtureRequests:f.requests.length,fixtureTools:f.toolRequests.length});
// Exact published legacy resources, including original starter and teaching bytes.
await save('session-legacy-package.json', {public:server.createSessionControlPackage().public,profile:server.createCourseRegistration().getExecutionProfile('session-control','1.0.0')});
await f.cleanup();
const files = [];
async function walk(directory) { for (const entry of await readdir(directory,{withFileTypes:true})) {const path=join(directory,entry.name);if(entry.isDirectory()) await walk(path);else files.push({path:path.slice(output.length+1).replaceAll('\\','/'),bytes:(await readFile(path)).length,sha256:createHash('sha256').update(await readFile(path)).digest('hex')});} }
await walk(output);
await save('provenance.json',{sourceCommit,source:baseline,generatedAt:new Date().toISOString(),externalRequests:{model:0,webpage:0},files});
console.log(JSON.stringify({sourceCommit,canvas:vectors.map(v=>({levelId:v.levelId,methodHash:v.compiled.method.methodHash})),session:f.fingerprint,status:result.json().report.status,files:files.length}));
