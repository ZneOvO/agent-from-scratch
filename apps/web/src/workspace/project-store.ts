// 派件程序：第九关员工读、改、跑测试的那个项目。存在浏览器里，一个工作区一份。
// 单独一个数据库，不动学习者已有的库。演示另用一个库名。
// 项目页和五个项目工具都从这里读写；每次运行开始和结束各存一份快照，“对照”和项目页用。细案见 docs/plans/browser-only/level-09-spec.md 第五、八节。
import { openDB } from 'idb';
import { applyProjectChange, applyProjectMerge, ProjectDraftIdSchema, ProjectFilesSchema, ProjectStateSchema } from '@agent-learning/contracts';
import type { ProjectAccess, ProjectChange, ProjectDraftId, ProjectFiles, ProjectMerge, ProjectMergeOutcome, ProjectOutcome, ProjectState, SandboxTestResult } from '@agent-learning/contracts';
import { dispatchDraft, initialProject } from '../../../../packages/levels/src/dispatch-program';

/** 一次运行前后的项目。after 在运行结束时补上；运行中途关了页面就没有 after。baseline：运行开始时项目是从哪份底稿来的。 */
export interface ProjectSnapshot { runId: string; before: ProjectFiles; after?: ProjectFiles; baseline?: ProjectDraftId }
/** 每个工作区最多留多少次运行的快照，多了扔最早的。 */
export const MAX_PROJECT_SNAPSHOTS = 30;

export class ProjectStore {
  private readonly db;
  constructor(databaseName = 'agent-learning-project-v1') {
    this.db = openDB(databaseName, 1, { upgrade(db) { db.createObjectStore('projects'); db.createObjectStore('snapshots'); } });
  }
  /** 现在的项目。还没存过，或者存的东西读不懂时，是进关时的底稿一；不报错，也不覆盖原来那份，等下一次改动时才写。 */
  async read(workspace: string): Promise<ProjectState> { return parsed(await (await this.db).get('projects', workspace)); }
  /**
   * 改一次程序。读、算、存在同一个事务里做，两个窗口同时改也不会互相盖掉。
   * 不收的改动（找不到、出现不止一次、没有这个文件）不写；存不进去就抛错，调用的地方照实告诉学习者或模型。
   */
  async apply(workspace: string, change: ProjectChange): Promise<{ state: ProjectState; outcome: ProjectOutcome }> {
    return this.update(workspace, current => {
      const next = applyProjectChange(current.files, change);
      return { state: next.outcome.ok ? { ...current, files: next.files, revision: current.revision + 1 } : current, outcome: next.outcome };
    });
  }
  /** 合进一个帮手副本里的改动（第十关）。和 apply 一样在一个事务里读、核对、写：她那边又改了就不写，全写或全不写。 */
  async merge(workspace: string, merge: ProjectMerge): Promise<{ state: ProjectState; outcome: ProjectMergeOutcome }> {
    return this.update(workspace, current => {
      const next = applyProjectMerge(current.files, merge);
      return { state: next.outcome.ok && next.outcome.paths.length ? { ...current, files: next.files, revision: current.revision + 1 } : current, outcome: next.outcome };
    });
  }
  /** 恢复底稿：把程序换成那一份底稿原来的样子，现在的改动都丢掉。 */
  async restore(workspace: string, draft: ProjectDraftId): Promise<ProjectState> {
    return (await this.update(workspace, current => ({ state: { version: 1, baseline: draft, files: dispatchDraft(draft), revision: current.revision + 1 }, outcome: null }))).state;
  }
  /** 第十一关：换成题里的一份项目（上午底稿、下午开始、上午做完），底稿编号照旧，版本号加一。 */
  async load(workspace: string, files: ProjectFiles): Promise<ProjectState> {
    return (await this.update(workspace, current => ({ state: { ...current, files: { ...files }, revision: current.revision + 1 }, outcome: null }))).state;
  }
  /** 运行开始时存一份。同一次运行再存会盖掉前一份（这次运行的 after 也一起丢掉）。 */
  async snapshotBefore(workspace: string, runId: string, files: ProjectFiles, baseline?: ProjectDraftId): Promise<void> {
    await this.updateSnapshots(workspace, list => [...list.filter(item => item.runId !== runId), { runId, before: { ...files }, ...(baseline ? { baseline } : {}) }].slice(-MAX_PROJECT_SNAPSHOTS));
  }
  /** 运行结束时补上 after。没有这次运行的 before 就不存：没法对照。 */
  async snapshotAfter(workspace: string, runId: string, files: ProjectFiles): Promise<void> {
    await this.updateSnapshots(workspace, list => list.map(item => item.runId === runId ? { ...item, after: { ...files } } : item));
  }
  /** 存着的全部快照，先跑的在前。 */
  async snapshots(workspace: string): Promise<ProjectSnapshot[]> { return snapshots(await (await this.db).get('snapshots', workspace)); }
  async snapshot(workspace: string, runId: string): Promise<ProjectSnapshot | null> {
    return snapshots(await (await this.db).get('snapshots', workspace)).find(item => item.runId === runId) ?? null;
  }
  /** 给一次运行用：五个工具通过它读、改程序，跑测试交给 runTests（沙箱）。 */
  forRun(workspace: string, runTests: (files: ProjectFiles) => Promise<SandboxTestResult>): ProjectAccess {
    return { files: async () => (await this.read(workspace)).files, apply: async change => (await this.apply(workspace, change)).outcome, merge: async merge => (await this.merge(workspace, merge)).outcome, runTests };
  }

  private async update<T>(workspace: string, change: (current: ProjectState) => { state: ProjectState; outcome: T }): Promise<{ state: ProjectState; outcome: T }> {
    const tx = (await this.db).transaction('projects', 'readwrite'); void tx.done.catch(() => undefined);
    try {
      const current = parsed(await tx.store.get(workspace)), next = change(current);
      if (next.state !== current) await tx.store.put(next.state, workspace);
      await tx.done;
      return next;
    } catch (error) { try { tx.abort(); } catch { /* 事务已经结束 */ } throw error; }
  }
  private async updateSnapshots(workspace: string, change: (list: ProjectSnapshot[]) => ProjectSnapshot[]): Promise<void> {
    const tx = (await this.db).transaction('snapshots', 'readwrite'); void tx.done.catch(() => undefined);
    try {
      await tx.store.put(change(snapshots(await tx.store.get(workspace))), workspace);
      await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* 事务已经结束 */ } throw error; }
  }
}
function parsed(value: unknown): ProjectState { const result = ProjectStateSchema.safeParse(value); return result.success ? result.data : initialProject(); }
/** 读不懂的快照扔掉，读得懂的留着。 */
function snapshots(value: unknown): ProjectSnapshot[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown): ProjectSnapshot[] => {
    if (typeof item !== 'object' || item === null) return [];
    const { runId, before, after, baseline } = item as Record<string, unknown>;
    const files = ProjectFilesSchema.safeParse(before), later = after === undefined ? null : ProjectFilesSchema.safeParse(after), draft = ProjectDraftIdSchema.safeParse(baseline);
    if (typeof runId !== 'string' || !files.success || later?.success === false) return [];
    return [{ runId, before: files.data, ...(later ? { after: later.data! } : {}), ...(draft.success ? { baseline: draft.data } : {}) }];
  });
}
