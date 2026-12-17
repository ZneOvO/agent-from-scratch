import { expect, it } from 'vitest';
import { CANVAS_CURRENT_BUDGET, DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import { officialConnection } from '../credentials/connection-controller';
import { defaultConfig, emptyCanvas, addIndependentNode, CanvasHistory } from '../editor/sharedcanvas/state';
import { sessionKernelFixture } from '../../../../packages/authoring/fixtures/session';
import { newCanvasLearningDraft } from './canvas-store';
import { budgetChoice, budgetSemantic, planBudgetMigration, retainBudgetMigration, undoBudgetMigration } from './output-budget-migration';

function draft(tokens = [512, 1024, 2048, 4096, 8192]) {
  const value = newCanvasLearningDraft(officialConnection(), 'original input', emptyCanvas());
  value.graph.nodes = tokens.map((token, index) => ({ id: `call-${index}`, kind: 'llm.call', version: '2.0.0', config: { ...defaultConfig('llm.call', `binding-${index}`), maxOutputTokens: token } }));
  return value;
}
it.each(['connect-model', 'compose-messages', 'call-tools', 'build-loop'])('%s upgrades every legal current low value once; inverse patches preserve later input/layout', level => {
  const source = draft(), original = structuredClone(source), identity = `workspace/${level}`;
  const next = planBudgetMigration(source, identity, level)!;
  expect(next.graph.nodes.map(n => n.config.maxOutputTokens)).toEqual([8192, 8192, 8192, 8192, 8192]);
  expect(next.outputBudgetMigration?.changes).toHaveLength(4); expect(source).toEqual(original);
  expect(next.budgetPolicy).toBe(CANVAS_CURRENT_BUDGET); expect(planBudgetMigration(next, identity, level)).toBeNull();
  next.currentInput = 'later input'; next.history = [{ role: 'user', content: 'later history' }]; next.editorState.viewport.x = 123;
  next.editorState.positions['call-0'] = { x: 100, y: 200 };
  const restored = undoBudgetMigration(next);
  expect(restored.graph).toEqual(original.graph); expect(restored.currentInput).toBe('later input'); expect(restored.history).toEqual(next.history);
  expect(restored.editorState).toEqual(next.editorState); expect(planBudgetMigration(restored, identity, level)).toBeNull();
  const copied = retainBudgetMigration(restored, { ...restored, ...addIndependentNode(restored, { ...restored.graph.nodes[0]!, id: 'copy' }) });
  expect(copied.graph.nodes.at(-1)!.config.maxOutputTokens).toBe(512); expect(planBudgetMigration(copied, identity, level)).toBeNull();
});
it('invalidates semantic edits permanently, including old history snapshots, but excludes metadata from semantics', () => {
  const original = draft([512]), migrated = planBudgetMigration(original, 'workspace/level', 'connect-model')!;
  expect(budgetSemantic({ ...migrated, outputBudgetMigration: { ...migrated.outputBudgetMigration!, identity: 'irrelevant' } })).toBe(budgetSemantic(migrated));
  const edited = structuredClone(migrated); edited.maxModelCalls = 3;
  const stale = retainBudgetMigration(migrated, edited);
  expect(stale.outputBudgetMigration?.state).toBe('invalidated'); expect(() => undoBudgetMigration(stale)).toThrow('失效');
  expect(retainBudgetMigration(stale, migrated).outputBudgetMigration?.state).toBe('invalidated');
  const history = new CanvasHistory(); history.record(original, migrated);
  const undone = retainBudgetMigration(migrated, { ...migrated, ...history.undo(migrated) });
  expect(undone.graph).toEqual(original.graph); expect(undone.outputBudgetMigration).toBeDefined();
  expect(planBudgetMigration(undone, 'workspace/level', 'connect-model')).toBeNull();
});
it('rejects inconsistent/unknown/illegal data without marking success; empty and already current are checked without changes', () => {
  for (const tokens of [0, 32769, 1.5]) expect(() => planBudgetMigration(draft([tokens]), 'id', 'connect-model')).toThrow();
  const legacy = draft([1024]); delete legacy.budgetPolicy;
  expect(() => planBudgetMigration(legacy, 'id', 'connect-model')).toThrow('策略不一致'); expect(legacy.outputBudgetMigration).toBeUndefined();
  expect(() => planBudgetMigration({ ...legacy, budgetPolicy: 'unknown' } as never, 'id', 'connect-model')).toThrow();
  for (const value of [draft([]), draft([8192]), draft([32768])]) { const next = planBudgetMigration(value, 'id', 'connect-model')!; expect(next.graph).toEqual(value.graph); expect(next.outputBudgetMigration?.state).toBe('checked'); }
});
it('new inherited draft does not copy processed metadata; explicit restore keeps the user choice', () => {
  const original = draft([512]), processed = budgetChoice(original, 'source');
  const inherited = newCanvasLearningDraft(officialConnection(), '', processed);
  expect(planBudgetMigration(inherited, 'new-target', 'compose-messages')!.graph.nodes[0]!.config.maxOutputTokens).toBe(8192);
  expect(processed.graph.nodes[0]!.config.maxOutputTokens).toBe(512);
  expect(planBudgetMigration(budgetChoice(original, 'target'), 'target', 'connect-model')).toBeNull();
  const blank = newCanvasLearningDraft(officialConnection(), '', undefined, { workspaceId: 'workspace', levelId: 'connect-model' });
  expect(blank.outputBudgetMigration?.state).toBe('checked'); expect(blank.outputBudgetMigration?.identity).toBe('workspace/connect-model');
});
it('L5 upgrades and reverses independent model values/policy without modifying current editor data or solution identity beyond tokens', () => {
  const solution = sessionKernelFixture();
  const value = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'draft', levelId: 'session-control', levelVersion: '1.0.0', solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-11-03T00:00:00Z', editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionBudget: 6, sessionRound: 5 } } });
  const next = planBudgetMigration(value, 'workspace/session-control/draft', 'session-control')!;
  expect(next.editorState.fieldValues.budgetPolicy).toBe(SESSION_CURRENT_BUDGET);
  next.editorState.positions['call'] = { x: 50, y: 20 }; next.editorState.fieldValues.sessionWiring = { view: 'later' };
  const restored = undoBudgetMigration(next);
  expect(restored.solution).toEqual(value.solution); expect(restored.editorState.fieldValues.budgetPolicy).toBeUndefined();
  expect(restored.editorState.positions).toEqual(next.editorState.positions); expect(restored.editorState.fieldValues.sessionWiring).toEqual({ view: 'later' });
});
