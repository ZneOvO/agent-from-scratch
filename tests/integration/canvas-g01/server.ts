import { resolve, join } from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage, createSessionControlPackage } from '../../../packages/levels/server';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { fixtureDispatcher, FIXTURE_RECEIPT_KEY, FIXTURE_WORKSPACE, fixtureCanvasService, teachFixtureCanvas } from '../../fixtures/canvas';
import type { FixtureBehavior } from '../../fixtures/canvas';
import { arrangeCanvas } from '../../../apps/web/src/editor/sharedcanvas/layout';
import { referenceDocument } from '../../../apps/web/src/editor/sharedcanvas/harness/interaction-fixtures';
import { createLauncherControl, readDesktopBootstrap } from '../../../apps/server/src/launcher-control';

const native = await readDesktopBootstrap();
if (!native.context.test || native.context.workspaceId !== FIXTURE_WORKSPACE) throw Error('Dedicated g01 fixture identity required');
const directory = join(native.context.dataRoot, 'canvas-g01-fixture');
await mkdir(directory, { recursive: true });
const baselinePath = join(directory, 'baseline.json');
let baseline;
try { baseline = JSON.parse(await readFile(baselinePath, 'utf8')); }
catch (error) {
  if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) throw error;
  const seed = await fixtureCanvasService({ directory }), documents = {}, snapshots = [];
  for (const level of CANVAS_LEVEL_IDS) {
    await teachFixtureCanvas(seed, level);
    for (const task of getCanvasTaskSet(level)!.cases) {
      if (level === 'build-loop' && task.caseId === 'loop-three-pages') continue;
      const request = seed.request(level, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId });
      request.editorState.positions = arrangeCanvas(request.graph, {});
      const run = await seed.run(request), result = await seed.evaluate(run.runId, { ...request.editorState, selectedNodeIds: [], selectedEdgeIds: [] });
      if (result.judgment.outcome !== 'success') throw Error('Genuine fixture seed evaluation failed', { cause: error });
      snapshots.push({ run: await seed.service.evidence(seed.sessionId, FIXTURE_WORKSPACE, run.runId), result });
      Reflect.set(documents, level, { graph: request.graph, editorState: request.editorState });
    }
  }
  baseline = { workspaceId: FIXTURE_WORKSPACE, documents, snapshots, seedCounts: seed.counts(), external: { model: 0, webpage: 0 } };
  await seed.close();
  await writeFile(baselinePath, JSON.stringify(baseline));
}
const behavior: FixtureBehavior = {}, vault = createCredentialVault(), wire = fixtureDispatcher(behavior);
let release: (() => void) | undefined;
const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => {
  const abort = () => release?.(); request.signal.addEventListener('abort', abort, { once: true });
  try { return await wire.dispatch(request); } finally { request.signal.removeEventListener('abort', abort); }
} });
const registration = createCourseRegistration({ packages: [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage(), createSessionControlPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test', requiredEvidenceOrigin: 'test' } })) });
const { app, serviceInstance } = await createApplicationCore({ origins: ['http://127.0.0.1:3210'], webRoot: resolve('dist/web'), registration, vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, canvasStorage: { directory, workspaceId: FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY }, agentSessionUserDataDirectory: join(directory, 'level05') });
app.get('/fixture-baseline', () => baseline);
app.get('/fixture-reference', () => referenceDocument());
app.get('/fixture-counts', () => ({ ...wire.counts(), external: { model: 0, webpage: 0 } }));
app.post('/fixture-hold', () => { behavior.hold = new Promise<void>(resolve => { release = resolve; }); return { held: true }; });
app.post('/fixture-release', () => { release?.(); delete behavior.hold; return { released: true }; });
const control = createLauncherControl(app, native);
await app.listen({ host: '127.0.0.1', port: 3210 });
control.ready('http://127.0.0.1:3210', serviceInstance);
