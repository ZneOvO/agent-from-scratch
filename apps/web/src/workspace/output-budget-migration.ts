import { CANVAS_CURRENT_BUDGET, CANVAS_LEGACY_BUDGET, CanvasBudgetPolicySchema, MAX_MODEL_OUTPUT_TOKENS, NEW_MODEL_OUTPUT_TOKENS, SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, SessionBudgetPolicySchema, canvasOutputBudget } from '@agent-learning/contracts';
import type { Draft, OutputBudgetMigration } from '@agent-learning/contracts';
import { ModelConfig, stableJson } from '../../../../packages/capabilities/src';
import type { CanvasLearningDraft } from './canvas-store';

export const BUDGET_MIGRATION_VERSION = 'working-output-32768-v1' as const;
/** 上一版的默认值。按上一版检查过的草稿里，等于它的就当作没改过，换成现在的默认值。 */
const PREVIOUS_DEFAULT = 8192;
/** 这份草稿按现在的默认值检查过没有。没检查过的要走一遍 planBudgetMigration。 */
export const budgetChecked = (value: { outputBudgetMigration?: OutputBudgetMigration | undefined }): boolean => value.outputBudgetMigration?.version === BUDGET_MIGRATION_VERSION;
type Working = CanvasLearningDraft | Draft;
const canvas = (value: Working): value is CanvasLearningDraft => 'graph' in value;
const nodes = (value: Working) => canvas(value) ? value.graph.nodes : value.solution.agents.flatMap(agent => agent.flow.nodes);
const policy = (value: Working) => canvas(value) ? value.budgetPolicy : value.editorState.fieldValues.budgetPolicy;
/** Input/history, layout, selection and connection UI metadata deliberately do not participate. */
export const budgetSemantic = (value: Working): string => stableJson(canvas(value)
  ? [value.graph, value.budgetPolicy ?? CANVAS_LEGACY_BUDGET, value.maxModelCalls]
  : [value.solution, policy(value) ?? SESSION_LEGACY_BUDGET, value.editorState.fieldValues.sessionBudget ?? 6, value.editorState.fieldValues.sessionRound ?? 1]);
function setPolicy(value: Working, next: OutputBudgetMigration['previousPolicy']) {
  if (canvas(value)) value.budgetPolicy = CanvasBudgetPolicySchema.parse(next ?? CANVAS_LEGACY_BUDGET);
  else { if (next === null) delete value.editorState.fieldValues.budgetPolicy; else value.editorState.fieldValues.budgetPolicy = SessionBudgetPolicySchema.parse(next); }
}
export function budgetChoice<T extends Working>(value: T, identity: string): T {
  return { ...value, outputBudgetMigration: { version: BUDGET_MIGRATION_VERSION, identity, state: 'chosen', changes: [], previousPolicy: null, expectedSemantic: '' } };
}
/** Called at every draft write; an expired inverse patch can never become usable again by undo. */
export function retainBudgetMigration<T extends Working>(previous: T, next: T): T {
  const prior = previous.outputBudgetMigration;
  const proposed = next.outputBudgetMigration;
  // Old editor-history snapshots must not resurrect a consumed/expired inverse patch.
  // 一个是按上一版检查的、一个是按现在检查的，只认现在的。
  const migration = prior && proposed && budgetChecked(previous) !== budgetChecked(next) ? budgetChecked(next) ? proposed : prior : prior && prior.state !== 'upgraded' && proposed?.state !== 'chosen' ? prior : proposed ?? prior;
  if (!migration) return next;
  return { ...next, outputBudgetMigration: migration.state === 'upgraded' && migration.expectedSemantic !== budgetSemantic(next) ? { ...migration, state: 'invalidated' } : migration };
}
/**
 * 检查一份草稿的单次回复上限，是旧默认值的换成新的。每份草稿只做一次，返回 null 就是做过了。
 * 学习者自己改过的数不动，从上一关带过来的也不动：型号写不了那么长时，他会特意改小。
 */
export function planBudgetMigration<T extends Working>(value: T, identity: string, levelId: string): T | null {
  if (value.outputBudgetMigration) {
    if (value.outputBudgetMigration.identity !== identity) throw new Error('预算迁移身份与当前草稿不符，原数据已保留。');
    if (budgetChecked(value)) return null;
  }
  const before = value.outputBudgetMigration, originalPolicy = policy(value), current = originalPolicy === (canvas(value) ? CANVAS_CURRENT_BUDGET : SESSION_CURRENT_BUDGET);
  const outdated = (tokens: number) => before ? before.state !== 'undone' && tokens === PREVIOUS_DEFAULT : !current && tokens < NEW_MODEL_OUTPUT_TOKENS;
  const cap = canvas(value) ? canvasOutputBudget(levelId, CanvasBudgetPolicySchema.parse(originalPolicy ?? CANVAS_LEGACY_BUDGET))
    : SessionBudgetPolicySchema.parse(originalPolicy ?? SESSION_LEGACY_BUDGET) === SESSION_CURRENT_BUDGET ? MAX_MODEL_OUTPUT_TOKENS : 4096;
  const models = nodes(value).filter(node => node.kind === 'llm.call');
  const changes: OutputBudgetMigration['changes'] = [];
  for (const node of models) {
    const parsed = ModelConfig.safeParse(node.config);
    if (!parsed.success || parsed.data.maxOutputTokens > cap) throw new Error(`组件 ${node.id} 的实际参数与预算策略不一致，未自动更改；请打开组件诊断。`);
    if (outdated(parsed.data.maxOutputTokens)) changes.push({ nodeId: node.id, tokens: parsed.data.maxOutputTokens });
  }
  const next = structuredClone(value);
  if (changes.length) {
    for (const node of nodes(next)) if (changes.some(change => change.nodeId === node.id)) node.config.maxOutputTokens = NEW_MODEL_OUTPUT_TOKENS;
    setPolicy(next, canvas(value) ? CANVAS_CURRENT_BUDGET : SESSION_CURRENT_BUDGET);
  }
  next.outputBudgetMigration = { version: BUDGET_MIGRATION_VERSION, identity, state: changes.length ? 'upgraded' : 'checked', changes, previousPolicy: (originalPolicy ?? null) as OutputBudgetMigration['previousPolicy'], expectedSemantic: budgetSemantic(next) };
  return next;
}
export function undoBudgetMigration<T extends Working>(value: T): T {
  const migration = value.outputBudgetMigration;
  if (migration?.state !== 'upgraded' || migration.expectedSemantic !== budgetSemantic(value)) throw new Error('后续方案编辑已使本次预算撤销失效，当前草稿保持不变。');
  const next = structuredClone(value);
  for (const change of migration.changes) {
    const node = nodes(next).find(node => node.id === change.nodeId && node.kind === 'llm.call');
    if (!node || node.config.maxOutputTokens !== NEW_MODEL_OUTPUT_TOKENS) throw new Error('组件已变化，不能撤销旧预算补丁。');
    node.config.maxOutputTokens = change.tokens;
  }
  setPolicy(next, migration.previousPolicy);
  next.outputBudgetMigration = { ...migration, state: 'undone' };
  return next;
}
