/* global structuredClone */
// Run using the frozen baseline's tsx and tsconfig. No product source is modified.
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
const baseline = process.env.SINGLETON_BASELINE_SOURCE, output = process.env.SINGLETON_BASELINE_OUTPUT;
if (!baseline || !output) throw Error('Explicit isolated source/output required');
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: baseline, encoding: 'utf8' }).trim();
if (sourceCommit !== 'e954c4619aa45dbc580c82001ff7eb8236e9b0c0') throw Error('Wrong frozen baseline');
const load = path => import(pathToFileURL(join(baseline, path)).href);
const canvas = await load('tests/fixtures/canvas.ts');
const { getCanvasTaskSet, importBuildLoopExecution, sessionRoundReference, sessionControlRules, sessionFixedInput } = await load('packages/levels/src/index.ts');
const { compile } = await load('packages/authoring/src/index.ts');
const { createCapabilityRegistry } = await load('packages/capabilities/src/index.ts');
const digest = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const save = async (name, value) => { const path = join(output, name); await mkdir(resolve(path, '..'), { recursive: true }); await writeFile(path, JSON.stringify(value, null, 2)); };
await mkdir(output, { recursive: true });
const h = await canvas.fixtureCanvasService({ directory: join(output, 'canvas-store') });
const unsigned = [], vectors = [];
const reserve = h.store.reserve.bind(h.store);
h.store.reserve = async (key, requestDigest, snapshot) => {
  // Observe exactly what unmodified baseline code passes into its signing boundary.
  unsigned.push({ intentId: snapshot.intentId, sha256: digest(snapshot), snapshot: structuredClone(snapshot) });
  return reserve(key, requestDigest, snapshot);
};
try {
  for (const levelId of ['connect-model', 'compose-messages', 'call-tools', 'build-loop']) {
    await canvas.teachFixtureCanvas(h, levelId);
    const graph = canvas.fixtureCanvas(levelId);
    if (levelId === 'build-loop') {
      graph.nodes.push({ ...structuredClone(graph.nodes.find(node => node.kind === 'tools.define')), id: 'legacy-definitions' });
      graph.edges.find(edge => edge.id === 'c5').to = { nodeId: 'legacy-definitions', port: 'enter' };
      graph.edges.push(canvas.canvasEdge('legacy-next', 'legacy-definitions', 'next', 'history', 'enter', 'control'));
    } else if (levelId === 'connect-model') {
      graph.nodes.push(canvas.canvasNode('legacy-current', 'input.current'));
    } else if (levelId === 'compose-messages') {
      graph.nodes.push(canvas.canvasNode('legacy-history', 'input.history'));
    } else {
      graph.nodes.push({ ...structuredClone(graph.nodes.find(node => node.kind === 'tools.define')), id: 'legacy-definitions' });
    }
    for (const task of getCanvasTaskSet(levelId).cases) {
      const request = h.request(levelId, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId }, graph);
      request.editorState.positions = Object.fromEntries(graph.nodes.map((node, index) => [node.id, { x: (index % 4) * 360, y: Math.floor(index / 4) * 520 }]));
      const run = await h.run(request), result = await h.evaluate(run.runId, request.editorState);
      if (result.judgment.outcome !== 'success') throw Error(JSON.stringify({ levelId, result }));
    }
    const completion = await h.service.lastPassedExecution(h.sessionId, canvas.FIXTURE_WORKSPACE, levelId);
    if (levelId === 'build-loop') {
      const imported = importBuildLoopExecution(completion.execution.solution), session = sessionRoundReference(imported, 5);
      const compiledSession = compile(session, sessionControlRules(5), createCapabilityRegistry(), { fixedInput: sessionFixedInput() });
      if (!compiledSession.ok) throw Error(JSON.stringify(compiledSession));
      await save('baseline-session-compatibility.json', { imported, session, compiledSession });
    }
    const request = h.request(levelId, { kind: 'case', taskSetVersion: '2.0.0', caseId: getCanvasTaskSet(levelId).cases[0].caseId }, graph);
    request.editorState = structuredClone(completion.completion.editorState);
    const compiled = await h.service.compile(h.sessionId, request), run = await h.run(request);
    if (!compiled.ok || run.status !== 'completed') throw Error(JSON.stringify({ levelId, compiled, run }));
    vectors.push({ levelId, request, runId: run.runId, compiled, run, completion });
    console.log(JSON.stringify({ levelId, runId: run.runId, methodHash: run.method.methodHash, status: run.status }));
  }
  await save('canvas-vectors.json', vectors);
  await save('before-signing.json', unsigned);
  await save('fixture-counts.json', { ...h.counts(), externalModel: 0, externalWebpage: 0 });
} finally { await h.close(); }
const files = [];
async function walk(directory) { for (const entry of await readdir(directory, { withFileTypes: true })) { const path = join(directory, entry.name); if (entry.isDirectory()) await walk(path); else { const bytes = await readFile(path); files.push({ path: path.slice(output.length + 1).replaceAll('\\', '/'), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }); } } }
await walk(output);
await save('provenance.json', { sourceCommit, source: baseline, generatedAt: new Date().toISOString(), generatorSha256: digest(await readFile(new URL(import.meta.url), 'utf8')), externalRequests: { model: 0, webpage: 0 }, files });
