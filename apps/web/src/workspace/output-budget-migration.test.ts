import { expect, it } from 'vitest';
import { CANVAS_CURRENT_BUDGET, DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { OutputBudgetMigration } from '@agent-learning/contracts';
import { officialConnection } from '../credentials/connection-controller';
import { defaultConfig, emptyCanvas, addIndependentNode, CanvasHistory } from '../editor/sharedcanvas/state';
import { sessionKernelFixture } from '../../../../packages/authoring/fixtures/session';
import { newCanvasLearningDraft } from './canvas-store';
import { budgetChoice, budgetSemantic, planBudgetMigration, retainBudgetMigration, undoBudgetMigration } from './output-budget-migration';

/** 按上一版默认值（8192）检查过的草稿。state 写 null 就是从来没检查过。 */
function draft(tokens = [512, 1024, 2048, 4096, 8192], state: OutputBudgetMigration['state'] | null = 'checked', identity = 'id') {
  const value = newCanvasLearningDraft(officialConnection(), 'original input', emptyCanvas());
  if (state) value.outputBudgetMigration = { version: 'working-output-8192-v1', identity, state, changes: [], previousPolicy: CANVAS_CURRENT_BUDGET, expectedSemantic: 'x' };
  value.graph.nodes = tokens.map((token, index) => ({ id: `call-${index}`, kind: 'llm.call', version: '2.0.0', config: { ...defaultConfig('llm.call', `binding-${index}`), maxOutputTokens: token } }));
  return value;
}
/** 最早的草稿：没有检查过，也没有现行的预算策略。 */
function legacyDraft(tokens: number[]) { const value = draft(tokens, null); delete value.budgetPolicy; return value; }
it.each(['connect-model', 'compose-messages', 'call-tools', 'build-loop'])('%s 只把上一版的默认值换成新的，只做一次；改回去时保留后来的输入和布局', level => {
  const identity = `workspace/${level}`, source = draft(undefined, 'checked', identity), original = structuredClone(source);
  const next = planBudgetMigration(source, identity, level)!;
  expect(next.graph.nodes.map(n => n.config.maxOutputTokens)).toEqual([512, 1024, 2048, 4096, 32768]);
  expect(next.outputBudgetMigration?.changes).toEqual([{ nodeId: 'call-4', tokens: 8192 }]); expect(source).toEqual(original);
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
  const original = draft([8192], 'checked', 'workspace/level'), migrated = planBudgetMigration(original, 'workspace/level', 'connect-model')!;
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
  for (const tokens of [0, 131073, 1.5]) expect(() => planBudgetMigration(draft([tokens]), 'id', 'connect-model')).toThrow();
  const legacy = legacyDraft([1024]);
  expect(() => planBudgetMigration(legacy, 'id', 'connect-model')).toThrow('策略不一致'); expect(legacy.outputBudgetMigration).toBeUndefined();
  expect(() => planBudgetMigration({ ...legacy, budgetPolicy: 'unknown' } as never, 'id', 'connect-model')).toThrow();
  for (const value of [draft([]), draft([4096]), draft([32768]), draft([131072]), draft([8192], 'undone')]) { const next = planBudgetMigration(value, 'id', 'connect-model')!; expect(next.graph).toEqual(value.graph); expect(next.outputBudgetMigration?.state).toBe('checked'); }
});
it('最早的草稿里小于默认值的都调上来', () => {
  const next = planBudgetMigration(legacyDraft([256, 512]), 'id', 'connect-model')!;
  expect(next.graph.nodes.map(n => n.config.maxOutputTokens)).toEqual([32768, 32768]); expect(next.budgetPolicy).toBe(CANVAS_CURRENT_BUDGET);
  expect(undoBudgetMigration(next).graph.nodes.map(n => n.config.maxOutputTokens)).toEqual([256, 512]);
});
it('带到下一关的方案保留学习者改小的值；明确恢复过的也不再动', () => {
  const original = draft([8192]), processed = budgetChoice(original, 'source');
  const inherited = newCanvasLearningDraft(officialConnection(), '', processed);
  expect(inherited.outputBudgetMigration).toBeUndefined();
  const next = planBudgetMigration(inherited, 'new-target', 'compose-messages')!; expect(next.graph.nodes[0]!.config.maxOutputTokens).toBe(8192); expect(next.outputBudgetMigration?.state).toBe('checked');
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
