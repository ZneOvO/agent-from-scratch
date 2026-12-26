// 第十一关：彩排和评测真的怎么跑一次上午或下午（细案第六、七、十节）。runAnniversaryTrial 管一份题的先后和判定，这里管一次运行：
// 把题里那份项目换进彩排用的那一格，事先定好这次用哪本小本子、没人在旁边，新开一个对话，用现在的方案跑站长那段话，
// 跑完把运行记录读成 TrialRun。跑测试交给沙箱。停下（signal）什么时候来都算：停掉正在跑的运行，等它收尾再抛出；正在判的，判完也抛出。
import type { AnniversaryHalfInput, AnniversaryTrialDriver } from '../../../../../../packages/evaluation/src/anniversary-trial';
import { ANNIVERSARY_HALF_NAMES } from '@agent-learning/contracts';
import type { ProjectFiles, SandboxTestResult } from '@agent-learning/contracts';
import { trialRunFromRecords } from '../../../../../../packages/levels/src/anniversary-run';
import { INTEGRATED_TOPICS } from '../../../../../../packages/levels/src/integrated-level';
import type { SessionControl } from '../../../local-backend/session-control';
import type { ProjectStore } from '../../../workspace/project-store';
import type { StartConfiguration } from '../../../workspace/session-db';
import type { AnniversaryRoutes } from './routes';
import { trialProject } from './routes';

export interface TrialDriverOptions {
  control: SessionControl;
  projects: ProjectStore;
  routes: AnniversaryRoutes;
  purpose: 'rehearsal' | 'evaluation';
  /** 用现在的方案预检，拿到启动要用的配置。maxModelCalls：这次运行最多打几次电话（已经取过它和方案上限里小的那个）。 */
  configure(maxModelCalls: number): Promise<StartConfiguration>;
  /** 方案上限里一次运行最多打几次电话（会话页上调的那个）。 */
  maxModelCalls(): number;
  runTests(files: ProjectFiles): Promise<SandboxTestResult>;
  signal: AbortSignal;
}
const PURPOSE_NAME = Object.freeze({ rehearsal: '彩排', evaluation: '评测' });

/** 等这次运行收尾：报告存进了存档、工作区空下来。没存上（要重试保存）算出错。 */
function finished(control: SessionControl, sessionId: string, runId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = () => {
      const state = control.getSnapshot();
      if (state.phase === 'saveFailed') { stop(); reject(new Error('这次运行的记录没存上。')); return; }
      if (control.running()) return;
      if (state.archives.find(item => item.session.agentSessionId === sessionId)?.reports.some(report => report.runId === runId)) { stop(); resolve(); }
    };
    const stop = control.subscribe(check);
    check();
  });
}

export function createTrialDriver(options: TrialDriverOptions): AnniversaryTrialDriver {
  const { control, projects, routes, purpose, signal } = options;
  return {
    async runHalf(input: AnniversaryHalfInput) {
      signal.throwIfAborted();
      if (input.attended) throw new Error('彩排和评测没人在旁边。');
      const workspace = routes.workspaceId, key = trialProject(workspace);
      await projects.load(key, input.project);
      routes.setTrial({ book: input.notebook, project: key });
      try {
        const session = await control.create(`${PURPOSE_NAME[purpose]} · ${input.set.station} · ${ANNIVERSARY_HALF_NAMES[input.half]}`, INTEGRATED_TOPICS[purpose]);
        const setting = options.maxModelCalls(), configuration = await options.configure(Math.max(1, Math.min(input.maxModelCalls, setting)));
        signal.throwIfAborted();
        const task = await control.submitFor(session.agentSessionId, input.prompt, 'initial');
        signal.throwIfAborted();
        // 启动要等一会儿，等的时候也停得住：先听着，再启动。
        const stopRun = () => { void control.stop(); };
        signal.addEventListener('abort', stopRun, { once: true });
        let runId: string | undefined;
        try {
          await control.start(configuration, task.inputId, session.agentSessionId);
          // 工作区还没占上的时候停的，那时没有东西可停，启动好了补停一次。
          if (signal.aborted) await control.stop();
          runId = control.getSnapshot().run?.connection.runId;
          if (!runId || runId.startsWith('starting-')) { signal.throwIfAborted(); throw new Error('这次运行没能开始。'); }
          await finished(control, session.agentSessionId, runId);
        } finally { signal.removeEventListener('abort', stopRun); }
        signal.throwIfAborted();
        const records = control.getSnapshot().archives.find(item => item.session.agentSessionId === session.agentSessionId)!;
        const after = (await projects.read(key)).files;
        return trialRunFromRecords(records, { runId, half: input.half, attended: false, before: input.project, after, solution: configuration.solution, ...(setting < input.maxModelCalls ? { callSetting: setting } : {}) });
      } finally { routes.setTrial(null); }
    },
    async runTests(files) { signal.throwIfAborted(); const result = await options.runTests(files); signal.throwIfAborted(); return result; },
  };
}
