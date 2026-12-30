// 可用列表：学习者放进去、模型能看到名称和用途的那几份 Skill。存在浏览器里，一个工作区一份。
// 单独一个数据库，不动学习者已有的库。演示另用一个库名。
// 现在还没有页面用它；第七关的 Skill 页和运行会从这里读。细案见 docs/plans/browser-only/level-07-spec.md 第九、十节。
import { openDB } from 'idb';
import { checkSkill, checkSkillList, SkillSchema, tidySkill } from '@agent-learning/contracts';
import type { Skill, SkillIssue } from '@agent-learning/contracts';

/** origin：示例加进来的，还是自己导入的。example：从哪份示例来的，改了名称也记得，“恢复成示例”用；导入的是 null。 */
export interface StoredSkill extends Skill { origin: 'example' | 'imported'; example: string | null }
interface SkillShelf { version: 1; skills: StoredSkill[] }
/** 不收或者改不了的时候抛出。issues 里的 message 可以直接给学习者看。 */
export class SkillStoreError extends Error {
  constructor(readonly issues: readonly SkillIssue[]) { super(issues.map(issue => issue.message).join(' ')); this.name = 'SkillStoreError'; }
}
const NOT_FOUND = '可用列表里没有这一份 Skill，可能已经在另一个窗口移走了。';

export class SkillStore {
  private readonly db;
  constructor(databaseName = 'agent-learning-skills-v1') { this.db = openDB(databaseName, 1, { upgrade(db) { db.createObjectStore('shelves'); } }); }
  /** 可用列表，按加入的先后排。 */
  async list(workspace: string): Promise<StoredSkill[]> { return ((await (await this.db).get('shelves', workspace)) as SkillShelf | undefined)?.skills ?? []; }
  /** 读、改、存在同一个事务里做，两个窗口同时改也不会互相盖掉。change 抛错就什么都不存。 */
  private async change(workspace: string, change: (skills: StoredSkill[]) => StoredSkill[]): Promise<StoredSkill[]> {
    const tx = (await this.db).transaction('shelves', 'readwrite'); void tx.done.catch(() => undefined);
    try {
      const skills = change(((await tx.store.get(workspace)) as SkillShelf | undefined)?.skills ?? []);
      await tx.store.put({ version: 1, skills } satisfies SkillShelf, workspace); await tx.done;
      return skills;
    } catch (error) { try { tx.abort(); } catch { /* 事务已经结束 */ } throw error; }
  }
  /** 放进可用列表。格式不对、重名、满了都不收。example 是它来自哪份示例；自己导入的不填。 */
  async add(workspace: string, skill: Skill, example: string | null = null): Promise<StoredSkill[]> {
    const next = accepted(skill);
    return this.change(workspace, skills => { refuse(checkSkillList(skills, next.name)); return [...skills, { ...next, origin: example === null ? 'imported' : 'example', example }]; });
  }
  /** 改名称、用途或正文。name 是它现在的名称；改完位置不变。 */
  async update(workspace: string, name: string, skill: Skill): Promise<StoredSkill[]> {
    const next = accepted(skill);
    return this.change(workspace, skills => {
      const index = skills.findIndex(item => item.name === name);
      if (index < 0) throw new Error(NOT_FOUND);
      refuse(checkSkillList(skills, next.name, name));
      return skills.map((item, position) => position === index ? { ...next, origin: item.origin, example: item.example } : item);
    });
  }
  /** 恢复成示例的原样。original 是那份示例；名称被别的 Skill 占了就不恢复。 */
  async restore(workspace: string, name: string, original: Skill): Promise<StoredSkill[]> {
    return this.change(workspace, skills => {
      const index = skills.findIndex(item => item.name === name);
      if (index < 0 || skills[index]!.example !== original.name) throw new Error(NOT_FOUND);
      refuse(checkSkillList(skills, original.name, name));
      return skills.map((item, position) => position === index ? { ...accepted(original), origin: 'example', example: original.name } : item);
    });
  }
  /** 清空可用列表：重走第七关。 */
  async clear(workspace: string): Promise<void> { await (await this.db).delete('shelves', workspace); }
  /** 移走。列表里本来就没有也不算错。 */
  remove(workspace: string, name: string): Promise<StoredSkill[]> { return this.change(workspace, skills => skills.filter(item => item.name !== name)); }
}
function refuse(issues: readonly SkillIssue[]): void { if (issues.length > 0) throw new SkillStoreError(issues); }
function accepted(skill: Skill): Skill { const next = tidySkill(skill); refuse(checkSkill(next)); return SkillSchema.parse(next); }
