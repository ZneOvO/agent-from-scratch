// 第十一关的评测记录存在浏览器里：一轮一条，按工作区和关卡版本分开：关卡升了版，以前的留着不读。存之前照规则核一遍，读出来读不懂的跳过。细案第十节。
import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import { AnniversaryRoundSchema } from '@agent-learning/contracts';
import type { AnniversaryRound } from '@agent-learning/contracts';
import { integratedLevel } from '../../../../packages/levels/src/integrated-level';

const shelf = (workspace: string) => `${workspace}@${integratedLevel.version}::`;
const key = (workspace: string, roundId: string) => `${shelf(workspace)}${roundId}`;

export class RoundStore {
  private readonly db: Promise<IDBPDatabase>;
  constructor(databaseName = 'agent-learning-rounds-v1') { this.db = openDB(databaseName, 1, { upgrade(db) { db.createObjectStore('rounds'); } }); }

  /** 存一轮（同一轮再存就盖掉上一份）。不合规则的不存，抛错。 */
  async save(workspace: string, round: AnniversaryRound): Promise<void> {
    const value = AnniversaryRoundSchema.parse(round);
    await (await this.db).put('rounds', structuredClone(value), key(workspace, value.roundId));
  }

  /** 这个工作区的每一轮，最近开始的在前。 */
  async list(workspace: string): Promise<AnniversaryRound[]> {
    const db = await this.db, range = IDBKeyRange.bound(shelf(workspace), `${shelf(workspace)}\uffff`);
    const rounds = (await db.getAll('rounds', range)).flatMap(value => { const parsed = AnniversaryRoundSchema.safeParse(value); return parsed.success ? [parsed.data] : []; });
    return rounds.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  async latest(workspace: string): Promise<AnniversaryRound | null> { return (await this.list(workspace))[0] ?? null; }
}
