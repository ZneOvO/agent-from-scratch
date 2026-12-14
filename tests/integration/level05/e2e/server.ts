import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { createServer } from 'vite';
import { fixtureCanvasService, teachFixtureCanvas, FIXTURE_WORKSPACE, FIXTURE_RECEIPT_KEY } from '../../../fixtures/canvas';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import { submissionApplicationFixture } from '../../../fixtures/level05/submission-application';
import { artifact } from '../../../fixtures/level05/session-artifact';
import { createSessionSubmissionService } from '../../../../packages/levels/server';
import { BUILD_LOOP_URLS } from '../../../../packages/levels/src';

// Only deterministic external wire behavior is controlled here. All browser API,
// coordinator, compiler, evidence signer, course and submission routes are real.
const frontendPort = Number(process.env.LEVEL05_FRONTEND_PORT ?? 30905), fixturePort = Number(process.env.LEVEL05_FIXTURE_PORT ?? 30906);
const origin = `http://127.0.0.1:${frontendPort}`;
const steps: { text?: string; urls?: string[] }[] = [];
let gate = Promise.resolve(), release: (() => void) | undefined, gateId = 0;
const releaseAudit: {at:string;gateId:number;released:boolean}[] = [];
const releaseAuditFile=join(process.env.LEVEL05_EVIDENCE_DIR ?? 'test-results/level05-scene',`fixture-release-${Date.now()}.json`);
await mkdir(dirname(releaseAuditFile),{recursive:true});
let toolGate = Promise.resolve(), releaseTool: (() => void) | undefined;
await mkdir('test-results/level05-scene', { recursive: true });
const directories = [process.env.LEVEL05_RESUME_SCENE ? (await readFile('test-results/level05-scene/signer-path.txt', 'utf8')).trim() : await mkdtemp(join(tmpdir(), 'level05-browser-'))];
if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/signer-path.txt', directories[0]!);
let directory = directories[0]!, callsBeforeRestart = 0;
const canvasDirectory = join(directory, 'current-canvas'), canvasStorage = { directory: canvasDirectory, workspaceId: FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY };
const canvasSeed = await fixtureCanvasService({ directory: canvasDirectory });
for (const level of CANVAS_LEVEL_IDS) { await teachFixtureCanvas(canvasSeed, level); for (const task of getCanvasTaskSet(level)!.cases) { const request = canvasSeed.request(level, {kind:'case',taskSetVersion:'2.0.0',caseId:task.caseId}); const run = await canvasSeed.run(request); const result = await canvasSeed.evaluate(run.runId); if(result.judgment.outcome !== 'success') throw Error('Current canvas fixture must pass genuine evaluation'); } }
const canvasProof = await canvasSeed.service.lastPassedExecution(canvasSeed.sessionId, FIXTURE_WORKSPACE, 'build-loop');
await canvasSeed.close();
let f = await submissionApplicationFixture({ origin, directory, canvasStorage, steps, beforeModel: () => gate, beforeTool: () => toolGate, submissionService: createSessionSubmissionService({ requiredOrigin: 'test' }) });
await f.app.listen({ host: '127.0.0.1', port: fixturePort });
const server = await createServer({ server: { host: '127.0.0.1', port: frontendPort, strictPort: true, proxy: { '/api': { target: `http://127.0.0.1:${fixturePort}`, changeOrigin: false, headers: { host: `127.0.0.1:${frontendPort}` } } } }, plugins: [{ name: 'level05-test-control', configureServer(vite) {
  vite.middlewares.use('/__level05', async (req, res) => {
    try {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/seed') {
        res.end(JSON.stringify(canvasProof)); return;
      }
      if (req.url === '/state') { res.end(JSON.stringify({ calls: callsBeforeRestart + f.requests.length, requests: f.requests, tools: f.toolRequests })); return; }
      if (req.url === '/restart' || req.url === '/restart-with-new-test-signer') {
        release?.(); gate = Promise.resolve(); callsBeforeRestart += f.requests.length; await f.cleanup(); steps.length = 0;
        if (req.url === '/restart-with-new-test-signer') { directory = await mkdtemp(join(tmpdir(), 'level05-browser-unverifiable-')); directories.push(directory); }
        f = await submissionApplicationFixture({ origin, directory, canvasStorage, steps, beforeModel: () => gate, submissionService: createSessionSubmissionService({ requiredOrigin: 'test' }) }); await f.app.listen({ host: '127.0.0.1', port: fixturePort }); res.end('{}'); return;
      }
      if (req.url === '/release') { const released=!!release; release?.(); release = undefined; gate = Promise.resolve(); releaseAudit.push({at:new Date().toISOString(),gateId,released}); await writeFile(releaseAuditFile,JSON.stringify({directory,releaseAudit},null,2)); res.end(JSON.stringify({released,gateId})); return; }
      if (req.url === '/release-once') { const previous = release; gate = new Promise(resolve => { release = resolve; }); previous?.(); res.end('{}'); return; }
      if (req.url === '/release-tool') { releaseTool?.(); releaseTool = undefined; toolGate = Promise.resolve(); res.end('{}'); return; }
      if (req.url === '/boundary-plan') {
        const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk));
        const body = JSON.parse(Buffer.concat(chunks).toString()) as { hold?: boolean; holdTool?: boolean; steps: { text?: string; urls?: string[] }[] };
        if (body.hold) { gateId++; gate = new Promise(resolve => { release = resolve; }); }
        if (body.holdTool) toolGate = new Promise(resolve => { releaseTool = resolve; });
        steps.splice(f.requests.length); steps.push(...body.steps); res.end('{}'); return;
      }
      if (req.url === '/plan') {
        const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk));
        const body = JSON.parse(Buffer.concat(chunks).toString()) as { topic: 'arithmetic' | 'conditionals'; round: number; hold?: boolean; invalid?: boolean };
        if (body.hold) { gateId++; gate = new Promise(resolve => { release = resolve; }); }
        // A cancelled Run can leave planned external replies unused. Discard only
        // those test replies when explicitly planning the next idle Run.
        steps.splice(f.requests.length);
        const start = steps.length;
        if (body.round !== 3) steps.push({ urls: [BUILD_LOOP_URLS[body.topic]] });
        steps.push({ text: body.round < 4 ? `${body.topic} 实际保存的笔记` : body.invalid ? 'invalid JSON stays unchanged' : JSON.stringify(artifact(body.topic)) });
        if (body.round === 5) steps.push({ text: JSON.stringify(artifact(body.topic, 'self-test')) });
        res.end(JSON.stringify({ start, planned: steps.length })); return;
      }
      res.statusCode = 404; res.end('{}');
    } catch (error) { res.statusCode = 500; res.end(JSON.stringify({ error: String(error) })); }
  });
} }] });
await server.listen();
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { release?.(); void server.close().then(() => f.cleanup()).then(() => Promise.all(directories.map(path => { const target = resolve(path); if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith('level05-browser-')) throw new Error('Refusing unexpected test directory cleanup'); return process.env.LEVEL05_RETAIN_SCENE ? Promise.resolve() : rm(target, { recursive: true, force: true }); }))); });
