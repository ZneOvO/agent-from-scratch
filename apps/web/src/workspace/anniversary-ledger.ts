// 第十一关练习和彩排的记录存在浏览器里：练习时每次上午、下午跑完判的那几条，每次彩排的判定八条。按工作区和关卡版本分开，一条一格：关卡升了版，以前的留着不读。
// 引导拿它看任务做到哪了，会话页拿它显示判定和对照。读出来读不懂的跳过。评测的那一轮另存在 round-store.ts。
import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import { z } from 'zod';
import { AnniversaryCheckSchema, AnniversaryHalfSchema, AnniversarySetIdSchema, AnniversaryTrialSchema, AnniversaryVerdictSchema, SandboxTestResultSchema, TrialRunSchema } from '@agent-learning/contracts';
import { integratedLevel } from '../../../../packages/levels/src/integrated-level';

const Id = z.string().min(1).max(200), At = z.string().min(1).max(40);
/**
 * 练习时跑完的一次：上午判第 1、2 条；下午配上它接着的那次上午，判 8 条，判第 3–8 条看。
 * morningRunId：下午接着的那次上午（找不到就是 null，下午只判不了）。
 */
export const PracticeRecordSchema = z.strictObject({
  runId: Id, sessionId: Id, setId: AnniversarySetIdSchema, half: AnniversaryHalfSchema, at: At,
  run: TrialRunSchema, tests: SandboxTestResultSchema, checks: z.array(AnniversaryCheckSchema),
  morningRunId: Id.nullable(),
});
export type PracticeRecord = z.infer<typeof PracticeRecordSchema>;
/** 一次彩排：判了 8 条，或者有一次运行线断了，记未完成。 */
export const RehearsalRecordSchema = z.discriminatedUnion('status', [
  z.strictObject({ rehearsalId: Id, setId: AnniversarySetIdSchema, at: At, status: z.literal('judged'), trial: AnniversaryTrialSchema, verdict: AnniversaryVerdictSchema }),
  z.strictObject({ rehearsalId: Id, setId: AnniversarySetIdSchema, at: At, status: z.literal('incomplete'), half: AnniversaryHalfSchema, reason: z.string().min(1), runs: z.array(TrialRunSchema).max(2) }),
]);
export type RehearsalRecord = z.infer<typeof RehearsalRecordSchema>;
export interface AnniversaryLedgerValue { readonly practice: readonly PracticeRecord[]; readonly rehearsals: readonly RehearsalRecord[] }
export const EMPTY_LEDGER: AnniversaryLedgerValue = Object.freeze({ practice: [], rehearsals: [] });
const shelf = (workspace: string) => `${workspace}@${integratedLevel.version}`;
/** 每样最多留多少条：最近的留下。 */
const KEEP = 40;

const parsed = <T>(schema: z.ZodType<T>, values: unknown): T[] => Array.isArray(values) ? values.flatMap(value => { const result = schema.safeParse(value); return result.success ? [result.data] : []; }) : [];
function read(value: unknown): AnniversaryLedgerValue {
  const raw = (value ?? {}) as { practice?: unknown; rehearsals?: unknown };
  return { practice: parsed(PracticeRecordSchema, raw.practice), rehearsals: parsed(RehearsalRecordSchema, raw.rehearsals) };
}

export class AnniversaryLedger {
  private readonly db: Promise<IDBPDatabase>;
  constructor(databaseName = 'agent-learning-anniversary-v1') { this.db = openDB(databaseName, 1, { upgrade(db) { db.createObjectStore('ledger'); } }); }

  async read(workspace: string): Promise<AnniversaryLedgerValue> { return read(await (await this.db).get('ledger', shelf(workspace))); }

  /** 练习和彩排的记录都清掉：重走第十一关。 */
  async clear(workspace: string): Promise<void> { await (await this.db).delete('ledger', shelf(workspace)); }

  /** 记一次练习。同一次运行再记就盖掉上一条。 */
  async addPractice(workspace: string, record: PracticeRecord): Promise<AnniversaryLedgerValue> {
    const value = PracticeRecordSchema.parse(record);
    return this.update(workspace, ledger => ({ ...ledger, practice: [...ledger.practice.filter(item => item.runId !== value.runId), value].slice(-KEEP) }));
  }
  /** 记一次彩排。 */
  async addRehearsal(workspace: string, record: RehearsalRecord): Promise<AnniversaryLedgerValue> {
    const value = RehearsalRecordSchema.parse(record);
    return this.update(workspace, ledger => ({ ...ledger, rehearsals: [...ledger.rehearsals.filter(item => item.rehearsalId !== value.rehearsalId), value].slice(-KEEP) }));
  }

  private async update(workspace: string, change: (value: AnniversaryLedgerValue) => AnniversaryLedgerValue): Promise<AnniversaryLedgerValue> {
    const db = await this.db, tx = db.transaction('ledger', 'readwrite');
    const next = change(read(await tx.store.get(shelf(workspace))));
    await tx.store.put(structuredClone(next), shelf(workspace));
    await tx.done;
    return next;
  }
}
