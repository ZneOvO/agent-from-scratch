// 把演示里搭好的带回去。演示一边搭一边在 localStorage 记一份，回到学习页面再决定放不放进去。
// 只带方案和走到第几个任务。不带成绩、运行记录、连接和 key。
import type { BindingSpec } from '@agent-learning/contracts';
import { unsetConnection } from '../credentials/connection-controller';
import { matchesBinding, modelBinding } from '../credentials/connection-metadata';
import type { ConnectionSelection } from '../credentials/connection-metadata';
import { dropOldGroups } from '../editor/modules';
import { parseCanvasDocument } from '../editor/sharedcanvas';
import { guidedLevel } from '../levels/canvas';
import { guideProgress, withGuide } from '../levels/canvas/guide';
import { canvasLevelEdition } from '../../../../packages/levels/src/canvas-tasks';
import { newCanvasLearningDraft } from '../workspace/canvas-store';
import type { CanvasLearningDraft } from '../workspace/canvas-store';
import { DEMO_STORAGE } from './entry';

type Solution = Pick<CanvasLearningDraft, 'graph' | 'editorState' | 'budgetPolicy' | 'maxModelCalls'>;
export interface CarriedLevel extends Solution { /** 这一关第几版的画布。没写就是第 1 版。 */ readonly edition: number; readonly task: number; readonly finished: boolean }
export interface CarryRecord {
  /** 退出演示时说了“带走”。没说也记着，课程目录里还能再带。 */
  readonly wanted: boolean;
  readonly levels: Readonly<Record<string, CarriedLevel>>;
}

function parseLevel(levelId: string, value: unknown): CarriedLevel | null {
  const level = guidedLevel(levelId);
  if (!level || !value || typeof value !== 'object') return null;
  try {
    const raw = value as CarriedLevel, { graph, editorState, budgetPolicy } = parseCanvasDocument(raw);
    // 这一关重做过了，以前在演示里搭的带不回来。
    if (!graph.nodes.length || (raw.edition ?? 1) !== canvasLevelEdition(levelId)) return null;
    return { edition: canvasLevelEdition(levelId), graph, editorState, ...(budgetPolicy ? { budgetPolicy } : {}), maxModelCalls: Number.isInteger(raw.maxModelCalls) ? Math.min(Math.max(raw.maxModelCalls, 2), 6) : 4, task: guideProgress({ guide: { task: raw.task } }, level.tasks.length).task, finished: raw.finished === true };
  } catch { return null; }
}
/** 演示里搭过什么。没搭过、读不出来、记录坏了，都是 null。 */
export function readCarry(): CarryRecord | null {
  try {
    const raw = JSON.parse(globalThis.localStorage.getItem(DEMO_STORAGE.carry) ?? 'null') as { wanted?: unknown; levels?: Record<string, unknown> } | null;
    const levels = Object.fromEntries(Object.entries(raw?.levels ?? {}).flatMap(([id, value]) => { const level = parseLevel(id, value); return level ? [[id, level]] : []; }));
    return Object.keys(levels).length ? { wanted: raw?.wanted === true, levels } : null;
  } catch { return null; }
}
function write(record: CarryRecord | null) {
  try { if (record && Object.keys(record.levels).length) globalThis.localStorage.setItem(DEMO_STORAGE.carry, JSON.stringify(record)); else globalThis.localStorage.removeItem(DEMO_STORAGE.carry); } catch { /* 存不了就带不走，演示照常用。 */ }
}
/** 演示里每次存画布都记一份。别的关不用带：演示给的就是参考方案。 */
export function noteCarry(levelId: string, draft: CanvasLearningDraft): void {
  const level = guidedLevel(levelId); if (!level) return;
  const { [levelId]: _old, ...others } = readCarry()?.levels ?? {}, { task, finished } = guideProgress(draft.teachingState, level.tasks.length);
  const { graph, editorState, budgetPolicy, maxModelCalls } = draft;
  write({ wanted: false, levels: graph.nodes.length ? { ...others, [levelId]: { edition: canvasLevelEdition(levelId), graph, editorState, ...(budgetPolicy ? { budgetPolicy } : {}), maxModelCalls, task, finished } } : others });
}
export function wantCarry(wanted: boolean): void { const record = readCarry(); if (record) write({ ...record, wanted }); }
/** 已经放好的、不用再问的关，从记录里去掉。 */
export function dropCarry(levelIds: readonly string[]): void {
  const record = readCarry(); if (record) write({ wanted: false, levels: Object.fromEntries(Object.entries(record.levels).filter(([id]) => !levelIds.includes(id))) });
}

/** 学习页面这一关现在是什么样，决定带来的怎么办：直接放进去、先问一句、不动。 */
export type CarryFate = 'place' | 'ask' | 'keep';
export const carryFate = (passed: boolean, draft: CanvasLearningDraft | undefined): CarryFate => passed ? 'keep' : draft?.graph.nodes.length ? 'ask' : 'place';

const solutionOf = ({ graph, editorState, budgetPolicy, maxModelCalls }: CanvasLearningDraft): Solution => ({ graph, editorState, ...(budgetPolicy ? { budgetPolicy } : {}), maxModelCalls });
/** 把带来的方案做成这一关的草稿。停在没做完的那个任务；全做完了，就停在最后一个任务，自己再跑一次。 */
export function carriedDraft(carried: CarriedLevel, levelId: string, existing?: CanvasLearningDraft): CanvasLearningDraft {
  const { edition: _edition, task, finished: _finished, ...solution } = carried, models = carried.graph.bindings.filter((binding): binding is Extract<BindingSpec, { kind: 'model' }> => binding.kind === 'model');
  // 以前连过同一家、同一个模型，就接着用那个连接。没连过就空着，让学习者自己选一家：演示里填的 DeepSeek 不替他定。
  const known = [...Object.values(existing?.connectionSelections ?? {}), ...Object.values(existing?.connectionHistoryByBinding ?? {}).flat()];
  const selections: Record<string, ConnectionSelection> = Object.fromEntries(models.map(binding => [binding.bindingId, known.find(item => matchesBinding(item.connection, binding)) ?? { connection: unsetConnection(binding.bindingId), preference: { savedConnectionId: null, autoRestore: false } }]));
  const graph = { ...solution.graph, bindings: solution.graph.bindings.map(binding => binding.kind === 'model' ? modelBinding(binding.bindingId, selections[binding.bindingId]!.connection) : binding) };
  const connection = models[0] ? selections[models[0].bindingId]!.connection : undefined;
  const base = existing ?? newCanvasLearningDraft(connection ?? unsetConnection(), ''), { beforeCarry: _before, ...kept } = base;
  return { ...kept, ...solution, graph, caseId: null, round: 1, connectionSelections: selections, ...(connection ? { connection } : {}), teachingState: withGuide(base.teachingState, { task, finished: false }),
    ...(existing?.graph.nodes.length ? { beforeCarry: { ...solutionOf(existing), connectionSelections: existing.connectionSelections ?? {}, teachingState: existing.teachingState } } : {}) };
}
/** 换回带走以前的方案。备份用掉就没有了。 */
export function undoCarry(draft: CanvasLearningDraft): CanvasLearningDraft {
  const { beforeCarry, ...rest } = draft;
  // 备份是原样存的，里面还可能有以前随便合的组。
  return beforeCarry ? { ...rest, ...beforeCarry, editorState: dropOldGroups(beforeCarry.editorState), caseId: null, round: 1 } : draft;
}
