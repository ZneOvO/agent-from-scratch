import { DatabaseSync } from 'node:sqlite';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { AcceptedCaseSchema, CanvasCompletionSchema, CanvasEditorStateSchema, CanvasSourceMapSchema, ExecutionEvidenceSchema, FixedInputSchema, MethodRevisionSchema, PreparedRunSchema, RunInputIdentitySchema, RunReceiptSchema, RunReportSchema, CallRecordSchema, NonSensitiveJsonSchema } from '@agent-learning/contracts';
import type { AcceptedCase, CanvasCompletion, RunReport } from '@agent-learning/contracts';
import { CanvasFault, CanvasTargetSchema, type CanvasJudgment, type CanvasAttemptScope } from './protocol';
import { canonical } from '../session';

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
export interface CanvasStoredRun { runId: string | null; status: RunReport['status']; snapshot: CanvasSnapshot; payload: CanvasPayload | null; receipt: z.infer<typeof RunReceiptSchema> | null; error: string | null }
export type StorageBoundary = 'before-reserve' | 'after-reserve' | 'before-evidence' | 'after-evidence' | 'before-complete-commit' | 'after-complete-commit' | 'before-evaluate-commit' | 'after-evaluate-commit' | 'before-ack' | 'after-ack';
export interface CanvasStoreOptions { directory: string; workspaceId: string; origin: 'real' | 'test'; receiptKey: string; boundary?: (point: StorageBoundary) => void; maxEvidenceBytes?: number }
type Row = Record<string, string | number | null | Uint8Array>;
const json = (value: unknown) => JSON.stringify(value);
export const canvasDigest = (value: unknown) => `sha256:${createHash('sha256').update(json(value)).digest('hex')}`;

/** One serialized queue, SQLite FULL synchronous transactions, immutable evidence blobs.
 * No display-trace retention policy is allowed to delete this namespace. */
export class CanvasStore {
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;
  private constructor(private readonly db: DatabaseSync, readonly options: CanvasStoreOptions) {}
  static async open(options: CanvasStoreOptions): Promise<CanvasStore> {
    if (options.receiptKey.length < 32) throw new CanvasFault('RECEIPT_KEY_MISSING', '缺少持久验证密钥，无法验证或保存运行。', 500);
    await mkdir(options.directory, { recursive: true });
    const db = new DatabaseSync(join(options.directory, `${options.origin}.sqlite`));
    const store = new CanvasStore(db, options);
    try {
      db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
        CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS runs (intent_id TEXT PRIMARY KEY, request_key TEXT UNIQUE NOT NULL, request_digest TEXT NOT NULL, run_id TEXT UNIQUE, status TEXT NOT NULL, snapshot TEXT NOT NULL, snapshot_tag TEXT NOT NULL, payload TEXT, receipt TEXT, tag TEXT, error TEXT, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS judgments (run_id TEXT PRIMARY KEY, body TEXT NOT NULL, tag TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS accepted (level_id TEXT NOT NULL, method_hash TEXT NOT NULL, task_version TEXT NOT NULL, case_id TEXT NOT NULL, body TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY(level_id,method_hash,task_version,case_id));
        CREATE TABLE IF NOT EXISTS completions (level_id TEXT NOT NULL, method_hash TEXT NOT NULL, task_version TEXT NOT NULL, body TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY(level_id,method_hash,task_version));
        CREATE TABLE IF NOT EXISTS last_passed (level_id TEXT PRIMARY KEY, body TEXT NOT NULL, tag TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS teaching (level_id TEXT PRIMARY KEY, body TEXT NOT NULL, tag TEXT NOT NULL);`);
      const scope = { version: '2.0.0', workspaceId: options.workspaceId, origin: options.origin };
      const expected = store.sign(scope);
      const saved = db.prepare('SELECT value FROM metadata WHERE key=?').get('scope') as Row | undefined;
      if (saved && saved.value !== expected) throw new CanvasFault('WORKSPACE_SCOPE', '存储不属于当前 workspace、来源或持久密钥。', 403);
      db.prepare('INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)').run('scope', expected);
      // A terminated process cannot resume transports. Reopening only marks pending work interrupted.
      db.exec("UPDATE runs SET status='interrupted', error='PROCESS_INTERRUPTED' WHERE status IN ('queued','running')");
      return store;
    } catch (error) { db.close(); throw error; }
  }
  private sign(value: unknown) { return createHmac('sha256', this.options.receiptKey).update('agent-learning/canvas-v2\0').update(canonical({ workspaceId: this.options.workspaceId, origin: this.options.origin, value })).digest('hex'); }
  private verify(value: unknown, tag: unknown) { const a = Buffer.from(this.sign(value), 'hex'), b = Buffer.from(typeof tag === 'string' ? tag : '', 'hex'); if (a.length !== b.length || !timingSafeEqual(a, b)) throw new CanvasFault('EVIDENCE_INVALID', '持久证据认证失败；不会重新调用模型或工具。', 409); }
  private serial<T>(work: () => T): Promise<T> {
    const result = this.queue.then(() => { if (this.closed) throw new CanvasFault('STORAGE_CLOSED', '持久存储已关闭。', 500); return work(); });
    this.queue = result.catch(() => undefined); return result;
  }
  private transaction<T>(work: () => T): T { this.db.exec('BEGIN IMMEDIATE'); try { const value = work(); this.db.exec('COMMIT'); return value; } catch (error) { this.db.exec('ROLLBACK'); throw error; } }
  private rowRun(row: Row): CanvasStoredRun {
    let snapshot: CanvasSnapshot;
    try { snapshot = CanvasSnapshotSchema.parse(JSON.parse(String(row.snapshot))); this.verify(snapshot, row.snapshot_tag); }
    catch { throw new CanvasFault('EVIDENCE_INVALID', '冻结方法或输入快照认证失败。', 409); }
    if (snapshot.workspaceId !== this.options.workspaceId || snapshot.origin !== this.options.origin || snapshot.intentId !== row.intent_id) throw new CanvasFault('WORKSPACE_SCOPE', '运行不属于当前 workspace 或来源。', 403);
    let payload: CanvasPayload | null = null, receipt: z.infer<typeof RunReceiptSchema> | null = null;
    if (row.payload !== null) {
      try {
        payload = CanvasPayloadSchema.parse(JSON.parse(String(row.payload))); receipt = RunReceiptSchema.parse(JSON.parse(String(row.receipt)));
        this.verify(receipt, row.tag);
        if (receipt.evidenceDigest !== canvasDigest(payload) || canonical(payload.snapshot) !== canonical(snapshot) || receipt.runId !== row.run_id || payload.report.runId !== row.run_id || payload.evidence.runId !== row.run_id || receipt.workspaceId !== snapshot.workspaceId || receipt.origin !== snapshot.origin || receipt.levelId !== snapshot.levelId || receipt.methodHash !== snapshot.method.methodHash || canonical(receipt.input) !== canonical(snapshot.inputIdentity) || receipt.status !== row.status || receipt.status !== payload.report.status) throw Error('scope');
      } catch { throw new CanvasFault('EVIDENCE_INVALID', '完整证据缺失、损坏或身份不符；不会重跑。', 409); }
    } else if (row.status === 'completed') throw new CanvasFault('EVIDENCE_MISSING', '已完成运行缺少完整证据，不能评测。', 409);
    return { runId: row.run_id === null ? null : String(row.run_id), status: row.status as RunReport['status'], snapshot, payload, receipt, error: row.error === null ? null : String(row.error) };
  }
  reserve(requestKey: string, digest: string, snapshot: CanvasSnapshot) {
    return this.serial(() => {
      const existing = this.db.prepare('SELECT * FROM runs WHERE request_key=?').get(requestKey) as Row | undefined;
      if (existing) { if (existing.request_digest !== digest) throw new CanvasFault('IDEMPOTENCY_CONFLICT', '此启动键已用于不同方法或输入。', 409); return { created: false, run: this.rowRun(existing) }; }
      this.options.boundary?.('before-reserve');
      this.db.prepare('INSERT INTO runs(intent_id,request_key,request_digest,status,snapshot,snapshot_tag,created_at) VALUES(?,?,?,?,?,?,?)').run(snapshot.intentId, requestKey, digest, 'queued', json(snapshot), this.sign(snapshot), snapshot.createdAt);
      this.options.boundary?.('after-reserve');
      return { created: true, run: { runId: null, status: 'queued' as const, snapshot, payload: null, receipt: null, error: null } };
    });
  }
  attach(intentId: string, runId: string) { return this.serial(() => { this.db.prepare("UPDATE runs SET run_id=?,status='running' WHERE intent_id=? AND run_id IS NULL AND status='queued'").run(runId, intentId); }); }
  complete(intentId: string, payloadInput: CanvasPayload) {
    return this.serial(() => {
      this.options.boundary?.('before-evidence');
      const payload = CanvasPayloadSchema.parse(payloadInput), size = Buffer.byteLength(json(payload));
      if (size > (this.options.maxEvidenceBytes ?? 64 * 1024 * 1024)) throw new CanvasFault('EVIDENCE_LIMIT', '完整运行证据超过持久上限，未截断，不能报告可信完成。', 413);
      const s = payload.snapshot, report = payload.report;
      const receipt = RunReceiptSchema.parse({ version: '2.0.0', workspaceId: s.workspaceId, runId: report.runId, levelId: s.levelId, methodHash: s.method.methodHash, input: s.inputIdentity, dependencyVersions: s.method.dependencyVersions.map(item => ({ id: item.id, version: item.version })), evaluatorVersion: '2.0.0', origin: s.origin, status: report.status, evidenceDigest: canvasDigest(payload), createdAt: s.createdAt, endedAt: report.endedAt });
      this.transaction(() => {
        const row = this.db.prepare('SELECT * FROM runs WHERE intent_id=?').get(intentId) as Row | undefined;
        if (!row || row.run_id !== report.runId || row.payload !== null) throw new CanvasFault('RUN_IMMUTABLE', '运行完成记录不能替换。', 409);
        this.db.prepare('UPDATE runs SET status=?,payload=?,receipt=?,tag=?,error=NULL WHERE intent_id=?').run(report.status, json(payload), json(receipt), this.sign(receipt), intentId);
        this.options.boundary?.('after-evidence'); this.options.boundary?.('before-complete-commit');
      });
      this.options.boundary?.('after-complete-commit');
    });
  }
  fail(intentId: string, code: string) { return this.serial(() => { this.db.prepare("UPDATE runs SET status='failed',error=? WHERE intent_id=? AND payload IS NULL").run(code, intentId); }); }
  get(runId: string) { return this.serial(() => { const row = this.db.prepare('SELECT * FROM runs WHERE run_id=? OR intent_id=?').get(runId, runId) as Row | undefined; return row ? this.rowRun(row) : undefined; }); }
  /** No migration, status fallback, or scoring write: a failed latest attempt remains latest.
   * Reservations that failed before runtime.start have no run_id and are not attempts. */
  latestAttempt(levelId: string, scope: CanvasAttemptScope) {
    return this.serial(() => {
      const target = scope.kind === 'teaching'
        ? "json_extract(snapshot,'$.target.round')=?"
        : "json_extract(snapshot,'$.target.taskSetVersion')=? AND json_extract(snapshot,'$.target.caseId')=?";
      const parameters = scope.kind === 'teaching' ? [scope.round] : [scope.taskSetVersion, scope.caseId];
      const row = this.db.prepare(`SELECT * FROM runs WHERE run_id IS NOT NULL AND json_extract(snapshot,'$.levelId')=? AND json_extract(snapshot,'$.target.kind')=? AND ${target} ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(levelId, scope.kind, ...parameters) as Row | undefined;
      return row ? this.rowRun(row) : undefined;
    });
  }
  latest(levelId: string, methodHash: string, inputIdentity: unknown, target: CanvasSnapshot['target']) { return this.serial(() => { const rows = this.db.prepare('SELECT * FROM runs ORDER BY created_at DESC, rowid DESC').all() as Row[]; return rows.map(row => this.rowRun(row)).find(run => run.snapshot.levelId === levelId && run.snapshot.method.methodHash === methodHash && canonical(run.snapshot.inputIdentity) === canonical(inputIdentity) && run.snapshot.target.kind === target.kind && (target.kind !== 'teaching' || run.snapshot.target.kind === 'teaching' && run.snapshot.target.round === target.round)); }); }
  private readSigned<T>(table: string, where: string, args: string[], parse: (value: unknown) => T): T | null { const row = this.db.prepare(`SELECT body,tag FROM ${table} WHERE ${where}`).get(...args) as Row | undefined; if (!row) return null; const value: unknown = JSON.parse(String(row.body)); this.verify(value, row.tag); return parse(value); }
  private readJudgment(runId: string) { const result = this.readSigned('judgments', 'run_id=?', [runId], value => value as CanvasJudgment); if (result && result.runId !== runId) throw new CanvasFault('EVIDENCE_INVALID', '判定归属不符。', 409); return result; }
  judgment(runId: string) { return this.serial(() => this.readJudgment(runId)); }
  teaching(levelId: string) { return this.serial(() => this.readTeaching(levelId)); }
  private readTeaching(levelId: string): number { const value = this.readSigned('teaching', 'level_id=?', [levelId], value => z.strictObject({ levelId: z.string(), completedRounds: z.number().int().nonnegative() }).parse(value)); if (value && value.levelId !== levelId) throw new CanvasFault('EVIDENCE_INVALID', '教学记录关卡归属不符。', 409); return value?.completedRounds ?? 0; }
  accepted(levelId: string, methodHash: string, version: string) { return this.serial(() => this.readAccepted(levelId, methodHash, version)); }
  private readAccepted(levelId: string, methodHash: string, version: string): AcceptedCase[] {
    return (this.db.prepare('SELECT body,tag FROM accepted WHERE level_id=? AND method_hash=? AND task_version=? ORDER BY case_id').all(levelId, methodHash, version) as Row[]).map(row => { const value: unknown = JSON.parse(String(row.body)); this.verify(value, row.tag); const item = AcceptedCaseSchema.parse(value); if (item.levelId !== levelId || item.methodHash !== methodHash || item.case.taskSetVersion !== version || item.workspaceId !== this.options.workspaceId || item.origin !== this.options.origin) throw new CanvasFault('EVIDENCE_INVALID', '成绩归属不符。', 409); const run = this.db.prepare('SELECT * FROM runs WHERE run_id=?').get(item.runId) as Row | undefined; if (!run || !this.rowRun(run).payload) throw new CanvasFault('EVIDENCE_MISSING', '成绩引用的证据缺失。', 409); return item; });
  }
  private readCompletion(table: 'last_passed' | 'completions', levelId: string, methodHash?: string, version?: string) {
    const completion = this.readSigned(table, methodHash && version ? 'level_id=? AND method_hash=? AND task_version=?' : 'level_id=?', methodHash && version ? [levelId, methodHash, version] : [levelId], value => CanvasCompletionSchema.parse(value));
    if (completion) {
      if (completion.levelId !== levelId || completion.workspaceId !== this.options.workspaceId || methodHash && completion.method.methodHash !== methodHash || version && completion.taskSetVersion !== version || completion.acceptedCases.some(item => item.origin !== this.options.origin)) throw new CanvasFault('EVIDENCE_INVALID', '通关记录归属不符。', 409);
      for (const accepted of completion.acceptedCases) { const row = this.db.prepare('SELECT * FROM runs WHERE run_id=?').get(accepted.runId) as Row | undefined; if (!row || !this.rowRun(row).payload) throw new CanvasFault('EVIDENCE_MISSING', '通关记录引用的完整证据缺失。', 409); }
    }
    return completion;
  }
  lastPassed(levelId: string) { return this.serial(() => this.readCompletion('last_passed', levelId)); }
  completion(levelId: string, methodHash: string, version: string) { return this.serial(() => this.readCompletion('completions', levelId, methodHash, version)); }
  recordJudgment(input: { judgment: CanvasJudgment; snapshot: CanvasSnapshot; requiredCaseIds: string[]; accepted: AcceptedCase | null; teachingRound: number | null; editorState: z.infer<typeof CanvasEditorStateSchema> }) {
    return this.serial(() => {
      const prior = this.readJudgment(input.judgment.runId);
      if (prior) return { judgment: prior, completion: null };
      const s = input.snapshot, version = s.inputIdentity.kind === 'case' ? s.inputIdentity.case.taskSetVersion : '2.0.0';
      let judgment = structuredClone(input.judgment), completion: CanvasCompletion | null = null;
      this.transaction(() => {
        if (input.accepted) this.db.prepare('INSERT OR IGNORE INTO accepted VALUES(?,?,?,?,?,?)').run(s.levelId, s.method.methodHash, version, input.accepted.case.caseId, json(input.accepted), this.sign(input.accepted));
        if (input.teachingRound !== null && input.teachingRound === this.readTeaching(s.levelId) + 1) { const value = { levelId: s.levelId, completedRounds: input.teachingRound }; this.db.prepare('INSERT OR REPLACE INTO teaching VALUES(?,?,?)').run(s.levelId, json(value), this.sign(value)); }
        const accepted = this.readAccepted(s.levelId, s.method.methodHash, version);
        const complete = input.accepted !== null && accepted.length === input.requiredCaseIds.length && input.requiredCaseIds.every(id => accepted.some(item => item.case.caseId === id));
        if (complete) {
          const already = this.readSigned('completions', 'level_id=? AND method_hash=? AND task_version=?', [s.levelId, s.method.methodHash, version], value => CanvasCompletionSchema.parse(value));
          const last = this.readSigned('last_passed', 'level_id=?', [s.levelId], value => CanvasCompletionSchema.parse(value));
          if (!already) {
            completion = CanvasCompletionSchema.parse({ version: '2.0.0', workspaceId: s.workspaceId, levelId: s.levelId, method: s.method, taskSetId: input.accepted!.case.taskSetId, taskSetVersion: version, acceptedCases: accepted, editorState: input.editorState, completedAt: judgment.evaluatedAt });
            this.db.prepare('INSERT INTO completions VALUES(?,?,?,?,?)').run(s.levelId, s.method.methodHash, version, json(completion), this.sign(completion));
            this.db.prepare('INSERT OR REPLACE INTO last_passed VALUES(?,?,?)').run(s.levelId, json(completion), this.sign(completion));
          } else completion = already;
          judgment = { ...judgment, methodCompleted: true, levelCompleted: s.origin === 'real', firstCompletion: !last && !already };
        }
        this.db.prepare('INSERT INTO judgments VALUES(?,?,?)').run(judgment.runId, json(judgment), this.sign(judgment));
        this.options.boundary?.('before-evaluate-commit');
      });
      this.options.boundary?.('after-evaluate-commit'); return { judgment, completion };
    });
  }
  async drain() { await this.queue; }
  async close() { await this.drain(); if (!this.closed) { this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); this.db.close(); this.closed = true; } }
}
