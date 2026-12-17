// 记忆：员工记下的站长的工作习惯。存在浏览器里，一个工作区一份，不跟着某一关的方案走，后面几关用的是同一份。
// 单独一个数据库，不动学习者已有的库。演示另用一个库名。
// 现在还没有关卡用它；第八关的记忆页和三个工具会从这里读写。细案见 docs/plans/browser-only/level-08-spec.md 第九节。
import { openDB } from 'idb';
import { applyMemoryAction, emptyMemoryBook, MemoryBookSchema } from '@agent-learning/contracts';
import type { MemoryAccess, MemoryAction, MemoryBook, MemoryOutcome } from '@agent-learning/contracts';

export class MemoryStore {
  private readonly db;
  constructor(databaseName = 'agent-learning-memory-v1') { this.db = openDB(databaseName, 1, { upgrade(db) { db.createObjectStore('books'); } }); }
  /** 整个本子。存的东西读不懂时当成空的，不报错，也不覆盖原来那份，等下一次改动时才写。 */
  async read(workspace: string): Promise<MemoryBook> { return parsed(await (await this.db).get('books', workspace)); }
  /**
   * 做一次改动。读、算、存在同一个事务里做，两个窗口同时改也不会互相盖掉。
   * 不收的改动（原话不对、满了、编号不对）不写；存不进去就抛错，调用的地方照实告诉学习者或模型。
   */
  async apply(workspace: string, action: MemoryAction): Promise<{ book: MemoryBook; outcome: MemoryOutcome }> {
    const tx = (await this.db).transaction('books', 'readwrite'); void tx.done.catch(() => undefined);
    try {
      const current = parsed(await tx.store.get(workspace)), next = applyMemoryAction(current, action);
      if (next.book !== current) await tx.store.put(next.book, workspace);
      await tx.done;
      return next;
    } catch (error) { try { tx.abort(); } catch { /* 事务已经结束 */ } throw error; }
  }
  /** 给一次运行用：三个工具通过它改本子。message 是这次运行站长发的那条消息。 */
  forRun(workspace: string, message: string): MemoryAccess {
    return { message, apply: async action => (await this.apply(workspace, action)).outcome };
  }
}
function parsed(value: unknown): MemoryBook { const result = MemoryBookSchema.safeParse(value); return result.success ? result.data : emptyMemoryBook(); }
