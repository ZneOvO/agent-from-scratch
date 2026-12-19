// 第九关的派件程序交给会话控制用的样子：五个工具读改哪一份、每次运行前后各存一份快照、交付时拿出这次运行前后的项目。
// 项目本身存在浏览器里（workspace/project-store.ts），测试在沙箱里跑。细案第五节、第十节。
import { withBaselineTests } from '@agent-learning/contracts';
import type { ProjectAccess, ProjectFiles, ProjectRunRecord, SandboxTestResult } from '@agent-learning/contracts';
import { dispatchDraft } from '../../../../packages/levels/src/dispatch-program';
import type { ProjectStore } from '../workspace/project-store';

/**
 * access：给一次运行的五个工具用。begin、end：运行开始（读任务之前）、结束（存运行记录之前）各存一份项目。
 * record：交付时固定进快照的这次运行前后的项目，配上原测试的结果（底稿里的 tests/ 配上运行结束时的程序）。
 */
export interface SessionProjectService {
  /** topic：这次运行所在会话的主题。第十一关按主题挑练习用的项目还是彩排、评测用的项目；别的关卡不看它。 */
  access(topic?: string): ProjectAccess;
  begin(runId: string, topic?: string): Promise<void>;
  end(runId: string, topic?: string): Promise<void>;
  record(runId: string, topic?: string): Promise<ProjectRunRecord | null>;
}
export function createSessionProject(store: ProjectStore, workspaceId: string, runTests: (files: ProjectFiles) => Promise<SandboxTestResult>): SessionProjectService {
  return {
    access: () => store.forRun(workspaceId, runTests),
    async begin(runId) { const state = await store.read(workspaceId); await store.snapshotBefore(workspaceId, runId, state.files, state.baseline); },
    async end(runId) { if (await store.snapshot(workspaceId, runId)) await store.snapshotAfter(workspaceId, runId, (await store.read(workspaceId)).files); },
    async record(runId) {
      const snapshot = await store.snapshot(workspaceId, runId);
      if (!snapshot) return null;
      const baseline = snapshot.baseline ?? 'draft-1';
      // 沙箱打不开就不写 original，交付检查会说“还没用原测试检查过”，不给成绩。
      const original = snapshot.after ? await runTests(withBaselineTests(snapshot.after, dispatchDraft(baseline))).catch(() => undefined) : undefined;
      return { runId, baseline, before: snapshot.before, ...(snapshot.after ? { after: snapshot.after } : {}), ...(original ? { original } : {}) };
    },
  };
}
