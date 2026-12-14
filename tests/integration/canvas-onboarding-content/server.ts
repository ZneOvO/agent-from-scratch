import { resolve, join } from 'node:path';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage, createSessionControlPackage } from '../../../packages/levels/server';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { COMPOSE_INPUTS } from '../../../packages/levels/src/compose-messages';
import { fixtureDispatcher, FIXTURE_RECEIPT_KEY, FIXTURE_WORKSPACE, fixtureCanvasService, teachFixtureCanvas } from '../../fixtures/canvas';
import { arrangeCanvas } from '../../../apps/web/src/editor/sharedcanvas/layout';
import { officialConnection } from '../../../apps/web/src/credentials/connection-controller';
import type { CanvasLearningDraft } from '../../../apps/web/src/workspace/canvas-store';

const root = 'D:/CodexTaskData/canvas-onboarding-refinement/n03';
await mkdir(root, { recursive: true });
const port = 3193, directory = await mkdtemp(join(root, 'service-'));
const seed = await fixtureCanvasService({ directory }), drafts: Record<string, CanvasLearningDraft> = {}, snapshots = [];
for (const level of CANVAS_LEVEL_IDS) {
  await teachFixtureCanvas(seed, level);
  for (const task of getCanvasTaskSet(level)!.cases) {
    const request = seed.request(level, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId });
    request.editorState.positions = arrangeCanvas(request.graph, {});
    const run = await seed.run(request), before = seed.counts(), result = await seed.evaluate(run.runId, { ...request.editorState, selectedNodeIds: [], selectedEdgeIds: [] });
    if (result.judgment.outcome !== 'success' || JSON.stringify(before) !== JSON.stringify(seed.counts())) throw Error('Genuine fixture evaluation must pass without additional calls');
    snapshots.push({ run: await seed.service.evidence(seed.sessionId, FIXTURE_WORKSPACE, run.runId), result });
    drafts[level] = { graph: request.graph, editorState: request.editorState, currentInput: String(task.input.task.currentInput), history: [], round: level === 'build-loop' ? 3 : 1, caseId: task.caseId, maxModelCalls: 4, connection: officialConnection(), connectionHistory: [officialConnection()], addedRunIds: [], seenCompletion: true, teachingState: {}, tool: { description: '读取用户指定网页并返回正文与来源', parameterType: 'string', required: true, parameterDescription: '完整 HTTPS 网页地址', confirmed: true } };
  }
}
// The L2 clip performs a genuine new first teaching Run and appends its real answer.
drafts['compose-messages']!.caseId = null;
drafts['compose-messages']!.currentInput = COMPOSE_INPUTS[0]!;
const seedCounts = seed.counts(); await seed.close();
const baseline = { workspaceId: FIXTURE_WORKSPACE, origin: 'test', drafts, snapshots, seedCounts };
const out = resolve('docs/work-products/canvas-onboarding-refinement/n03'); await mkdir(out, { recursive: true });
await writeFile(join(out, 'fixture-generation.json'), JSON.stringify({ directory, seedCounts, cases: snapshots.length, runIds: snapshots.map(s => s.run.run.runId), uiSourceCommit: '5cd0593dc2e33f4aa76819b6ce51252185b8a94d', external: { model: 0, webpage: 0 } }, null, 2));
const vault = createCredentialVault(), wire = fixtureDispatcher();
const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: wire.dispatch });
const registration = createCourseRegistration({ packages: [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage(), createSessionControlPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test', requiredEvidenceOrigin: 'test' } })) });
const { app } = await createApplicationCore({ origins: ['http://127.0.0.1:5183', `http://127.0.0.1:${port}`], webRoot: resolve('apps/web'), registration, vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, canvasStorage: { directory, workspaceId: FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY }, agentSessionUserDataDirectory: join(directory, 'level05') });
app.get('/fixture-baseline', () => baseline);
app.get('/fixture-counts', () => ({ fixture: wire.counts(), external: { model: 0, webpage: 0 } }));
await app.listen({ host: '127.0.0.1', port });
console.log(JSON.stringify({ ready: true, port, directory, seedCounts }));
