import { openDB } from 'idb';
import { CANVAS_CURRENT_BUDGET, OutputBudgetMigrationSchema } from '@agent-learning/contracts';
import type { JsonObject, Message, ModelBinding, OutputBudgetMigration } from '@agent-learning/contracts';
import type { ConnectionSelection, ConnectionSelections } from '../credentials/connection-metadata';
import { ConnectionHistorySchema, ConnectionSnapshotsSchema, selectionFor } from '../credentials/connection-metadata';
import type { SavedConnection } from './page-bridge';
import { emptyCanvas, parseCanvasDocument } from '../editor/sharedcanvas';
import type { CanvasDocument } from '../editor/sharedcanvas';
import { dropStaleControl, dropStaleRequestCap, stableJson } from '../../../../packages/capabilities/src';
import { canvasLevelEdition } from '../../../../packages/levels/src/canvas-tasks';
import { planBudgetMigration } from './output-budget-migration';

export interface CanvasLearningDraft extends CanvasDocument {
  outputBudgetMigration?: OutputBudgetMigration;
  currentInput: string; history: Message[]; round: number; caseId: string | null;
  maxModelCalls: number; connection: SavedConnection; connectionHistory: SavedConnection[]; addedRunIds: string[]; seenCompletion: boolean;
  teachingState: JsonObject;
  connectionHistoryByBinding?: Record<string, ConnectionSelection[]>;
  passedConnectionSelections?: Record<string, ConnectionSelections>;
  runConnectionSelections?: Record<string, ConnectionSelections>;
  tool: { description: string; parameterType: 'string' | 'number'; required: boolean; parameterDescription: string; confirmed: boolean };
  /** 从演示带方案过来时，被换下的那一份。换回来以后就没有了。 */
  beforeCarry?: Pick<CanvasLearningDraft, 'graph' | 'editorState' | 'budgetPolicy' | 'connectionSelections' | 'maxModelCalls' | 'teachingState'>;
  /** 点过“重走这一关”，还没重新打开。打开时照第一次进来的样子整份换掉，这个记号跟着就没了。 */
  startOver?: true;
  /** 通关过，又从头走。走到再通关为止，引导不把以前的通关当成这一遍的。 */
  rewalking?: true;
}
/** 轮到这次保存时，草稿已经变了，或者开始运行了：没写，也不用写，新的那份会自己存。不算“没存上”，不挡后面的运行和核对。 */
class SupersededSave extends Error { constructor() { super('草稿或运行锁已变化，未保存旧配置。'); } }
/** 草稿存在哪一格。重做过的关名字里带着第几版，旧的那份留着不动，也读不到。 */
const draftKey = (workspace: string, level: string, edition = canvasLevelEdition(level)) => edition === 1 ? `${workspace}/${level}` : `${workspace}/${level}@${edition}`;
/** Separate namespace: old starter templates and local progress never enter this store. */
export class CanvasWorkspaceStore {
  private readonly db;
  /** 演示模式另用一个库名，和学习者的草稿分开。 */
  constructor(databaseName = 'agent-learning-workbench-v2') { this.db = openDB(databaseName, 1, { upgrade(db) { db.createObjectStore('drafts'); } }); }
  private queue: Promise<void> = Promise.resolve();
  private failures = new Map<string, unknown>();
  async load(workspace: string, level: string): Promise<CanvasLearningDraft | undefined> { await this.queue; return (await this.db).get('drafts', draftKey(workspace, level)); }
  /** 比第 than 版还早的，有没有存过草稿。不写就是比现在这一版早。 */
  async hasEarlier(workspace: string, level: string, than = canvasLevelEdition(level)): Promise<boolean> {
    await this.queue; const db = await this.db;
    for (let edition = 1; edition < than; edition++) if (await db.getKey('drafts', draftKey(workspace, level, edition)) !== undefined) return true;
    return false;
  }
  /** 重走这一关：先做个记号，下次打开照第一次进来的样子开。没存过草稿的，本来就是。 */
  async startOver(workspace: string, level: string): Promise<void> {
    const draft = await this.load(workspace, level);
    if (draft) await this.save(workspace, level, { ...draft, startOver: true });
  }
  save(workspace: string, level: string, value: CanvasLearningDraft, isCurrent: () => boolean = () => true, expected?: CanvasLearningDraft) {
    const snapshot = structuredClone({ ...value, ...parseCanvasDocument(value),
      ...(value.outputBudgetMigration ? { outputBudgetMigration: OutputBudgetMigrationSchema.parse(value.outputBudgetMigration) } : {}),
      ...(value.connectionHistoryByBinding ? { connectionHistoryByBinding: ConnectionHistorySchema.parse(value.connectionHistoryByBinding) } : {}),
      ...(value.passedConnectionSelections ? { passedConnectionSelections: ConnectionSnapshotsSchema.parse(value.passedConnectionSelections) } : {}),
      ...(value.runConnectionSelections ? { runConnectionSelections: ConnectionSnapshotsSchema.parse(value.runConnectionSelections) } : {}),
    });
    const key = draftKey(workspace, level);
    const saved = this.queue.catch(() => undefined).then(async () => { try {
      const db = await this.db;
      if (!isCurrent()) throw new SupersededSave();
      const tx = db.transaction('drafts', 'readwrite'); void tx.done.catch(() => undefined);
      if (expected && stableJson(await tx.store.get(key)) !== stableJson(expected)) { tx.abort(); throw new Error('草稿已由另一窗口修改，请重新打开后重试。'); }
      if (!isCurrent()) { tx.abort(); throw new SupersededSave(); }
      await tx.store.put(snapshot, key); await tx.done; this.failures.delete(key);
    } catch (error) { if (!(error instanceof SupersededSave)) this.failures.set(key, error); throw error; } });
    // 主动放弃的这一次只告诉叫它的人，后面排队的存取和 flush 照常往下走。
    this.queue = saved.catch(error => { if (!(error instanceof SupersededSave)) throw error; }); void this.queue.catch(() => undefined);
    return saved;
  }
  async flush() { for (;;) { const pending = this.queue; await pending; if (pending === this.queue) break; } if (this.failures.size) throw new Error('仍有草稿尚未保存，请重试失败的关卡。'); }
}
/**
 * 重走这一关的草稿。start 是第一次进来时的样子，before 是现在这一份：只从它那里拿模型连接，那不是成绩。同一个 LLM Call 接着用现在连的那家。
 * 用过哪几家也留着：下一关从这一关通过的方案开始时，要靠它认出当时用的是哪一份连接。
 */
export function restartedCanvasDraft(start: CanvasLearningDraft, before: CanvasLearningDraft, passed: boolean): CanvasLearningDraft {
  const using = (bindingId: string) => before.graph.bindings.find((binding): binding is ModelBinding => binding.kind === 'model' && binding.bindingId === bindingId);
  const bindings = start.graph.bindings.map(binding => binding.kind === 'model' ? using(binding.bindingId) ?? binding : binding);
  const connectionSelections = { ...start.connectionSelections, ...Object.fromEntries(bindings.flatMap(binding => binding.kind === 'model' && using(binding.bindingId) ? [[binding.bindingId, selectionFor(binding, before)]] : [])) };
  const { connection, connectionHistory, connectionHistoryByBinding, passedConnectionSelections, runConnectionSelections, seenCompletion } = before;
  return { ...start, graph: { ...start.graph, bindings }, connectionSelections, connection, connectionHistory, seenCompletion,
    ...(connectionHistoryByBinding ? { connectionHistoryByBinding } : {}), ...(passedConnectionSelections ? { passedConnectionSelections } : {}), ...(runConnectionSelections ? { runConnectionSelections } : {}),
    ...(passed ? { rewalking: true as const } : {}) };
}
export function newCanvasLearningDraft(connection: SavedConnection, currentInput: string, inherited?: CanvasDocument, identity?: { workspaceId: string; levelId: string }): CanvasLearningDraft {
  // Import only document fields: a source draft's processed marker belongs to its own identity.
  const carried = inherited ? structuredClone(parseCanvasDocument(inherited)) : emptyCanvas();
  const value: CanvasLearningDraft = { ...carried, graph: dropStaleRequestCap(dropStaleControl(carried.graph)), budgetPolicy: CANVAS_CURRENT_BUDGET, connection, connectionHistory: [connection], currentInput, history: [], round: 1, caseId: null, maxModelCalls: 4, addedRunIds: [], seenCompletion: false, teachingState: {}, tool: { description: '', parameterType: 'string', required: false, parameterDescription: '', confirmed: false } };
  return !inherited && identity ? planBudgetMigration(value, `${identity.workspaceId}/${identity.levelId}`, identity.levelId)! : value;
}
