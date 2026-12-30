// 第 1–4 关运行记录的浏览器存储（IndexedDB）。
// 规则：启动键幂等、完成记录不可替换、判定只记一次、通关记录要求全部用例通过。
// 记录不签名，读取时也不复核证据摘要：数据就在用户自己的浏览器里，用户本来就能改，防不住也不需要防。
import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase, IDBPTransaction } from 'idb';
import { z } from 'zod';
import { AcceptedCaseSchema, CallRecordSchema, CanvasCompletionSchema, CanvasEditorStateSchema, CanvasFault, CanvasSourceMapSchema, CanvasTargetSchema, ExecutionEvidenceSchema, FixedInputSchema, MethodRevisionSchema, NonSensitiveJsonSchema, PreparedRunSchema, RunInputIdentitySchema, RunReceiptSchema, RunReportSchema, sha256Hex, utf8ByteLength } from '@agent-learning/contracts';
import type { AcceptedCase, CanvasAttemptScope, CanvasCompletion, CanvasJudgment, RunReceipt, RunReport } from '@agent-learning/contracts';
import { stableJson } from '../../../../packages/capabilities/src';
import { CANVAS_EVALUATOR_VERSION, CANVAS_TASKSET_VERSION, canvasLevelEdition } from '../../../../packages/levels/src/canvas-tasks';

export const CanvasSnapshotSchema = z.strictObject({
  version: z.literal('2.0.0'), workspaceId: z.uuid(), intentId: z.string(), levelId: z.string(),
  origin: z.enum(['real', 'test']), createdAt: z.string(), method: MethodRevisionSchema, input: FixedInputSchema,
  inputIdentity: RunInputIdentitySchema, target: CanvasTargetSchema, editorState: CanvasEditorStateSchema,
  prepared: PreparedRunSchema, sourceMap: CanvasSourceMapSchema,
});
export type CanvasSnapshot = z.infer<typeof CanvasSnapshotSchema>;
export const CanvasPayloadSchema = z.strictObject({
  snapshot: CanvasSnapshotSchema, report: RunReportSchema, evidence: ExecutionEvidenceSchema,
  calls: z.array(z.strictObject({ record: CallRecordSchema, request: NonSensitiveJsonSchema, response: NonSensitiveJsonSchema.nullable() })),
});
export type CanvasPayload = z.infer<typeof CanvasPayloadSchema>;
export interface CanvasStoredRun { runId: string | null; status: RunReport['status']; snapshot: CanvasSnapshot; payload: CanvasPayload | null; receipt: RunReceipt | null; error: string | null }
export interface CanvasStoreOptions {
  workspaceId: string; origin: 'real' | 'test';
  /** 数据库名。默认按来源和工作区分开，所以体验模式和正式模式的进度互不相干。 */
  databaseName?: string;
  maxEvidenceBytes?: number;
  /** 返回 true 表示这个页面是当前唯一的本地后端，可以把上次没跑完的运行标成"已中断"。
   * 默认用 Web Locks：另一个标签页还开着时返回 false，不去动它正在跑的运行。 */
  claim?: (name: string) => Promise<boolean>;
}

interface RunRow {
  intentId: string; requestKey: string; requestDigest: string; runId: string | null; status: RunReport['status'];
  snapshot: CanvasSnapshot; payload: CanvasPayload | null; receipt: RunReceipt | null; error: string | null;
  createdAt: string; seq: number;
}
/**
 * edition：在这一关第几版的画布上做的，没写就是第 1 版。对不上现在的版本，等于没练过。
 * after：点过“重走这一关”。序号到它为止的运行都是上一遍的：留着给通关记录作证，不再算“最近一次”。
 */
interface TeachingRow { levelId: string; completedRounds: number; edition?: number; after?: number }
const roundsOf = (levelId: string, row: TeachingRow | undefined): number => row && (row.edition ?? 1) === canvasLevelEdition(levelId) ? row.completedRounds : 0;
interface CanvasDB extends DBSchema {
  metadata: { key: string; value: { key: string; value: unknown } };
  runs: { key: string; value: RunRow; indexes: { requestKey: string; runId: string; order: [string, number] } };
  judgments: { key: string; value: CanvasJudgment };
  accepted: { key: [string, string, string, string]; value: { key: [string, string, string, string]; body: AcceptedCase } };
  completions: { key: [string, string, string]; value: { key: [string, string, string]; body: CanvasCompletion } };
  lastPassed: { key: string; value: { levelId: string; body: CanvasCompletion } };
  teaching: { key: string; value: TeachingRow };
}
type Database = IDBPDatabase<CanvasDB>;
type RecordStore = 'runs' | 'judgments' | 'accepted' | 'completions' | 'lastPassed' | 'teaching';
// 跨仓库的读写都开在同一组仓库上，这样辅助函数只需要认一种事务类型。
const RECORD_STORES: RecordStore[] = ['runs', 'judgments', 'accepted', 'completions', 'lastPassed', 'teaching'];
type RecordTransaction<Mode extends IDBTransactionMode = IDBTransactionMode> = IDBPTransaction<CanvasDB, RecordStore[], Mode>;

export const canvasDigest = (value: unknown) => `sha256:${sha256Hex(JSON.stringify(value))}`;
export const canvasDatabaseName = (workspaceId: string, origin: 'real' | 'test') => `agent-learning-canvas-runs-v1-${origin}-${workspaceId}`;

/** 页面存活期间一直占着这把锁；页面关闭或崩溃时浏览器自动放开。没有 Web Locks 的环境按"只有我"处理。 */
export function claimWithWebLocks(name: string): Promise<boolean> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return Promise.resolve(true);
  return new Promise<boolean>(resolve => {
    void locks.request(name, { ifAvailable: true }, lock => {
      resolve(lock !== null);
      return lock === null ? undefined : new Promise<void>(() => undefined);
    }).catch(() => resolve(true));
  });
}

/** 所有写入排成一条队，一次只做一件；每件事在一个 IndexedDB 事务里完成。 */
export class CanvasStore {
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;
  private constructor(private readonly db: Database, readonly options: CanvasStoreOptions) {}

  static async open(options: CanvasStoreOptions): Promise<CanvasStore> {
    const name = options.databaseName ?? canvasDatabaseName(options.workspaceId, options.origin);
    const db = await openDB<CanvasDB>(name, 1, {
      upgrade(database) {
        database.createObjectStore('metadata', { keyPath: 'key' });
        const runs = database.createObjectStore('runs', { keyPath: 'intentId' });
        runs.createIndex('requestKey', 'requestKey', { unique: true });
        // runId 为 null 的行不进索引，所以"还没拿到运行号"的预留行不会互相冲突。
        runs.createIndex('runId', 'runId', { unique: true });
        runs.createIndex('order', ['createdAt', 'seq']);
        database.createObjectStore('judgments', { keyPath: 'runId' });
        database.createObjectStore('accepted', { keyPath: 'key' });
        database.createObjectStore('completions', { keyPath: 'key' });
        database.createObjectStore('lastPassed', { keyPath: 'levelId' });
        database.createObjectStore('teaching', { keyPath: 'levelId' });
      },
    });
    try {
      const scope = { version: '2.0.0', workspaceId: options.workspaceId, origin: options.origin };
      const saved = await db.get('metadata', 'scope');
      if (saved && stableJson(saved.value) !== stableJson(scope)) throw new CanvasFault('WORKSPACE_SCOPE', '浏览器里保存的运行记录属于另一份学习进度，当前页面不能使用。', 403);
      if (!saved) await db.put('metadata', { key: 'scope', value: scope });
      // 页面关掉以后，运行不可能接着跑。重新打开时只把没跑完的标成"已中断"，不重跑。
      if (await (options.claim ?? claimWithWebLocks)(`${name}/owner`)) {
        const tx = db.transaction('runs', 'readwrite');
        for (let cursor = await tx.store.openCursor(); cursor; cursor = await cursor.continue()) {
          if (cursor.value.status === 'queued' || cursor.value.status === 'running') await cursor.update({ ...cursor.value, status: 'interrupted', error: 'PROCESS_INTERRUPTED' });
        }
        await tx.done;
      }
      return new CanvasStore(db, options);
    } catch (error) { db.close(); throw error; }
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(() => { if (this.closed) throw new CanvasFault('STORAGE_CLOSED', '浏览器存储已经关闭，请刷新页面。', 500); return work(); });
    this.queue = result.catch(() => undefined); return result;
  }
  private rowRun(row: RunRow): CanvasStoredRun {
    let snapshot: CanvasSnapshot;
    try { snapshot = CanvasSnapshotSchema.parse(row.snapshot); }
    catch { throw new CanvasFault('EVIDENCE_INVALID', '这次运行保存的方案或输入已经损坏。', 409); }
    if (snapshot.workspaceId !== this.options.workspaceId || snapshot.origin !== this.options.origin || snapshot.intentId !== row.intentId) throw new CanvasFault('WORKSPACE_SCOPE', '这次运行属于另一份学习进度，当前页面不能读取。', 403);
    const payload = row.payload, receipt = row.receipt;
    if (payload !== null) {
      if (receipt === null || receipt.runId !== row.runId || payload.report.runId !== row.runId || payload.evidence.runId !== row.runId || receipt.levelId !== snapshot.levelId || receipt.methodHash !== snapshot.method.methodHash || receipt.status !== row.status || receipt.status !== payload.report.status) throw new CanvasFault('EVIDENCE_INVALID', '这次运行的记录缺失或已经损坏。不会自动重跑，请重新运行。', 409);
    } else if (row.status === 'completed') throw new CanvasFault('EVIDENCE_MISSING', '这次运行缺少完整的运行记录，不能评测。', 409);
    return { runId: row.runId, status: row.status, snapshot, payload, receipt, error: row.error };
  }

  reserve(requestKey: string, digest: string, snapshot: CanvasSnapshot) {
    return this.serial(async () => {
      const tx = this.db.transaction('runs', 'readwrite');
      const existing = await tx.store.index('requestKey').get(requestKey);
      if (existing) {
        await tx.done;
        if (existing.requestDigest !== digest) throw new CanvasFault('IDEMPOTENCY_CONFLICT', '同一个运行请求被用在了不同的方案或输入上。请重新点一次运行。', 409);
        return { created: false, run: this.rowRun(existing) };
      }
      const seq = await tx.store.count() + 1;
      await tx.store.add({ intentId: snapshot.intentId, requestKey, requestDigest: digest, runId: null, status: 'queued', snapshot, payload: null, receipt: null, error: null, createdAt: snapshot.createdAt, seq });
      await tx.done;
      return { created: true, run: { runId: null, status: 'queued' as const, snapshot, payload: null, receipt: null, error: null } satisfies CanvasStoredRun };
    });
  }
  attach(intentId: string, runId: string) {
    return this.serial(async () => {
      const tx = this.db.transaction('runs', 'readwrite');
      const row = await tx.store.get(intentId);
      if (row && row.runId === null && row.status === 'queued') await tx.store.put({ ...row, runId, status: 'running' });
      await tx.done;
    });
  }
  complete(intentId: string, payloadInput: CanvasPayload) {
    return this.serial(async () => {
      const payload = CanvasPayloadSchema.parse(payloadInput), text = JSON.stringify(payload);
      if (utf8ByteLength(text) > (this.options.maxEvidenceBytes ?? 64 * 1024 * 1024)) throw new CanvasFault('EVIDENCE_LIMIT', '这次运行的记录太大，浏览器里存不下，所以不能算作完成。', 413);
      const s = payload.snapshot, report = payload.report;
      const receipt = RunReceiptSchema.parse({ version: '2.0.0', workspaceId: s.workspaceId, runId: report.runId, levelId: s.levelId, methodHash: s.method.methodHash, input: s.inputIdentity, dependencyVersions: s.method.dependencyVersions.map(item => ({ id: item.id, version: item.version })), evaluatorVersion: CANVAS_EVALUATOR_VERSION, origin: s.origin, status: report.status, evidenceDigest: `sha256:${sha256Hex(text)}`, createdAt: s.createdAt, endedAt: report.endedAt });
      const tx = this.db.transaction('runs', 'readwrite');
      const row = await tx.store.get(intentId);
      if (!row || row.runId !== report.runId || row.payload !== null) { await tx.done; throw new CanvasFault('RUN_IMMUTABLE', '已经保存的运行记录不能替换。', 409); }
      await tx.store.put({ ...row, status: report.status, payload, receipt, error: null });
      await tx.done;
    });
  }
  fail(intentId: string, code: string) {
    return this.serial(async () => {
      const tx = this.db.transaction('runs', 'readwrite');
      const row = await tx.store.get(intentId);
      if (row && row.payload === null) await tx.store.put({ ...row, status: 'failed', error: code });
      await tx.done;
    });
  }
  get(runId: string) {
    return this.serial(async () => {
      const row = await this.db.getFromIndex('runs', 'runId', runId) ?? await this.db.get('runs', runId);
      return row ? this.rowRun(row) : undefined;
    });
  }
  private async newest(levelId: string, matches: (row: RunRow) => boolean): Promise<CanvasStoredRun | undefined> {
    const after = (await this.db.get('teaching', levelId))?.after ?? 0, tx = this.db.transaction('runs');
    for (let cursor = await tx.store.index('order').openCursor(null, 'prev'); cursor; cursor = await cursor.continue()) {
      if (cursor.value.snapshot.levelId === levelId && cursor.value.seq > after && matches(cursor.value)) return this.rowRun(cursor.value);
    }
    return undefined;
  }
  /** 最近一次尝试就是最近一次，失败的也算。启动前就失败的预留行没有运行号，不算尝试。 */
  latestAttempt(levelId: string, scope: CanvasAttemptScope) {
    return this.serial(() => this.newest(levelId, row => {
      const target = row.snapshot.target;
      if (row.runId === null || target.kind !== scope.kind) return false;
      return target.kind === 'teaching' ? scope.kind === 'teaching' && target.round === scope.round : scope.kind === 'case' && target.taskSetVersion === scope.taskSetVersion && target.caseId === scope.caseId;
    }));
  }
  latest(levelId: string, methodHash: string, inputIdentity: unknown, target: CanvasSnapshot['target']) {
    const identity = stableJson(inputIdentity);
    return this.serial(() => this.newest(levelId, row => {
      const s = row.snapshot;
      return s.method.methodHash === methodHash && stableJson(s.inputIdentity) === identity && s.target.kind === target.kind && (target.kind !== 'teaching' || s.target.kind === 'teaching' && s.target.round === target.round);
    }));
  }
  judgment(runId: string) { return this.serial(async () => await this.db.get('judgments', runId) ?? null); }
  teaching(levelId: string) { return this.serial(async () => roundsOf(levelId, await this.db.get('teaching', levelId))); }
  /** 重走这一关：练习从第一轮算起，以前的运行不再当成最近一次。通关记录和给它作证的运行都不动。 */
  restart(levelId: string) {
    return this.serial(async () => {
      const tx = this.db.transaction(RECORD_STORES, 'readwrite');
      await tx.objectStore('teaching').put({ levelId, completedRounds: 0, edition: canvasLevelEdition(levelId), after: await tx.objectStore('runs').count() });
      await tx.done;
    });
  }
  accepted(levelId: string, methodHash: string, version: string) {
    return this.serial(() => this.readAccepted(this.db.transaction(RECORD_STORES), levelId, methodHash, version));
  }
  private async hasEvidence<Mode extends IDBTransactionMode>(tx: RecordTransaction<Mode>, runId: string) {
    const row = await tx.objectStore('runs').index('runId').get(runId);
    return row !== undefined && row.payload !== null;
  }
  private async readAccepted<Mode extends IDBTransactionMode>(tx: RecordTransaction<Mode>, levelId: string, methodHash: string, version: string): Promise<AcceptedCase[]> {
    const rows = await tx.objectStore('accepted').getAll(IDBKeyRange.bound([levelId, methodHash, version], [levelId, methodHash, version, []]));
    const result: AcceptedCase[] = [];
    for (const row of rows) {
      const item = AcceptedCaseSchema.parse(row.body);
      if (item.levelId !== levelId || item.methodHash !== methodHash || item.case.taskSetVersion !== version || item.workspaceId !== this.options.workspaceId || item.origin !== this.options.origin) throw new CanvasFault('EVIDENCE_INVALID', '保存的成绩和当前的学习进度对不上。', 409);
      if (!await this.hasEvidence(tx, item.runId)) throw new CanvasFault('EVIDENCE_MISSING', '成绩对应的运行记录缺失。', 409);
      result.push(item);
    }
    return result;
  }
  private async checkCompletion<Mode extends IDBTransactionMode>(tx: RecordTransaction<Mode>, value: CanvasCompletion | undefined, levelId: string, methodHash?: string, version?: string): Promise<CanvasCompletion | null> {
    if (!value) return null;
    const completion = CanvasCompletionSchema.parse(value);
    if (completion.levelId !== levelId || completion.workspaceId !== this.options.workspaceId || methodHash && completion.method.methodHash !== methodHash || version && completion.taskSetVersion !== version || completion.acceptedCases.some(item => item.origin !== this.options.origin)) throw new CanvasFault('EVIDENCE_INVALID', '保存的通关记录和当前的学习进度对不上。', 409);
    for (const accepted of completion.acceptedCases) if (!await this.hasEvidence(tx, accepted.runId)) throw new CanvasFault('EVIDENCE_MISSING', '通关记录对应的运行记录缺失。', 409);
    return completion;
  }
  lastPassed(levelId: string) {
    return this.serial(async () => {
      const tx = this.db.transaction(RECORD_STORES);
      return this.checkCompletion(tx, (await tx.objectStore('lastPassed').get(levelId))?.body, levelId);
    });
  }
  completion(levelId: string, methodHash: string, version: string) {
    return this.serial(async () => {
      const tx = this.db.transaction(RECORD_STORES);
      return this.checkCompletion(tx, (await tx.objectStore('completions').get([levelId, methodHash, version]))?.body, levelId, methodHash, version);
    });
  }
  recordJudgment(input: { judgment: CanvasJudgment; snapshot: CanvasSnapshot; requiredCaseIds: string[]; accepted: AcceptedCase | null; teachingRound: number | null; editorState: z.infer<typeof CanvasEditorStateSchema> }) {
    return this.serial(async () => {
      const s = input.snapshot, version = s.inputIdentity.kind === 'case' ? s.inputIdentity.case.taskSetVersion : CANVAS_TASKSET_VERSION;
      let judgment = structuredClone(input.judgment), completion: CanvasCompletion | null = null;
      const tx = this.db.transaction(RECORD_STORES, 'readwrite');
      try {
        const prior = await tx.objectStore('judgments').get(judgment.runId);
        if (prior) { await tx.done; return { judgment: prior, completion: null }; }
        if (input.accepted) {
          const key: [string, string, string, string] = [s.levelId, s.method.methodHash, version, input.accepted.case.caseId];
          if (!await tx.objectStore('accepted').get(key)) await tx.objectStore('accepted').add({ key, body: input.accepted });
        }
        const taught = await tx.objectStore('teaching').get(s.levelId);
        if (input.teachingRound !== null && input.teachingRound === roundsOf(s.levelId, taught) + 1) await tx.objectStore('teaching').put({ ...taught, levelId: s.levelId, completedRounds: input.teachingRound, edition: canvasLevelEdition(s.levelId) });
        const accepted = await this.readAccepted(tx, s.levelId, s.method.methodHash, version);
        const complete = input.accepted !== null && accepted.length === input.requiredCaseIds.length && input.requiredCaseIds.every(id => accepted.some(item => item.case.caseId === id));
        if (complete && input.accepted) {
          const completionKey: [string, string, string] = [s.levelId, s.method.methodHash, version];
          const already = (await tx.objectStore('completions').get(completionKey))?.body ?? null;
          const last = (await tx.objectStore('lastPassed').get(s.levelId))?.body ?? null;
          if (!already) {
            completion = CanvasCompletionSchema.parse({ version: '2.0.0', workspaceId: s.workspaceId, levelId: s.levelId, method: s.method, taskSetId: input.accepted.case.taskSetId, taskSetVersion: version, acceptedCases: accepted, editorState: input.editorState, completedAt: judgment.evaluatedAt });
            await tx.objectStore('completions').add({ key: completionKey, body: completion });
            await tx.objectStore('lastPassed').put({ levelId: s.levelId, body: completion });
          } else completion = CanvasCompletionSchema.parse(already);
          judgment = { ...judgment, methodCompleted: true, levelCompleted: s.origin === 'real', firstCompletion: !last && !already };
        }
        await tx.objectStore('judgments').add(judgment);
        await tx.done;
      } catch (error) {
        // 任何一步出错都整体回滚：不会留下"记了成绩却没有判定"的半截状态。
        try { tx.abort(); } catch { /* 事务已经结束 */ }
        await tx.done.catch(() => undefined);
        throw error;
      }
      return { judgment, completion };
    });
  }
  async drain() { await this.queue; }
  async close() { await this.drain(); if (!this.closed) { this.closed = true; this.db.close(); } }
}
