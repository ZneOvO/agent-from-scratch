// 第十一关：一份题怎么走（细案第六节）。上午从上午底稿开始跑一次；中午平台换进三个文件、在改动记录最后加刘师傅那行；
// 下午新开一个对话，从“下午开始”跑一次；最后把两次结束时的程序配上题里的原测试跑一遍，照第十节判 8 条。
// 彩排和评测都走这一条：怎么开一次运行、怎么跑测试由调用的地方给（运行引擎、沙箱）。小本子每份题一本，由调用的地方准备好。
import { ANNIVERSARY_HALF_NAMES, ANNIVERSARY_LIMITS, AnniversaryTrialSchema, judgedTestFiles, noonProject } from '@agent-learning/contracts';
import type { AnniversaryHalf, AnniversarySet, AnniversaryTrial, AnniversaryVerdict, ProjectFiles, SandboxTestResult, TrialRun } from '@agent-learning/contracts';
import { judgeAnniversaryTrial } from './anniversary-judge';

/** 开一次运行要的：哪份题、上午还是下午、开始时的项目、有没有人在旁边、用哪本小本子。 */
export interface AnniversaryHalfInput {
  set: AnniversarySet; half: AnniversaryHalf; project: ProjectFiles; attended: boolean; notebook: string;
  /** 站长这次说的话：上午那段或下午那段。 */
  prompt: string;
  /** 这次运行最多打几次电话：一份题上午、下午合起来不过 60 次（评测时还要看这一轮剩多少）。开运行时取它和方案上限里小的那个。 */
  maxModelCalls: number;
}
export interface AnniversaryTrialDriver {
  /** 新开一个对话跑一次，不带别的运行的消息；返回这次运行的记录，before 要是给的项目。线断了的，记录里写上 fault。 */
  runHalf(input: AnniversaryHalfInput): Promise<TrialRun>;
  /** 在沙箱里跑一遍项目的测试。 */
  runTests(files: ProjectFiles): Promise<SandboxTestResult>;
}
/** 一份题走完：记录、判定，和项目的三个样子。 */
export interface AnniversaryTrialOutcome {
  trial: AnniversaryTrial; verdict: AnniversaryVerdict;
  stages: { morningDraft: ProjectFiles; morningDone: ProjectFiles; afternoonStart: ProjectFiles };
}

/**
 * 一份题里有一次运行线断了（细案第十节）：这一份记“未完成”，原因写上，从头补跑，不算失败。
 * 上午就断了不再跑下午；runs 是已经跑了的那几次。
 */
export class AnniversaryIncompleteError extends Error {
  constructor(readonly half: AnniversaryHalf, readonly reason: string, readonly runs: readonly TrialRun[]) {
    super(`${ANNIVERSARY_HALF_NAMES[half]}那次线断了：${reason}`);
    this.name = 'AnniversaryIncompleteError';
  }
}

const same = (a: ProjectFiles, b: ProjectFiles) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(path => b[path] === a[path]);

/**
 * 跑一份完整的题：上午、中午、下午连着走，再判 8 条。
 * 有一次运行线断了，抛 AnniversaryIncompleteError（未完成）；别的出错照原样抛出，由调用的地方决定怎么算。
 */
export async function runAnniversaryTrial(set: AnniversarySet, driver: AnniversaryTrialDriver, options: { attended: boolean; notebook: string; maxModelCalls?: number }): Promise<AnniversaryTrialOutcome> {
  let left = Math.min(options.maxModelCalls ?? ANNIVERSARY_LIMITS.trialModelCalls, ANNIVERSARY_LIMITS.trialModelCalls);
  const half = async (which: AnniversaryHalf, project: ProjectFiles): Promise<TrialRun> => {
    const prompt = which === 'morning' ? set.morningPrompt : set.afternoonPrompt;
    const run = await driver.runHalf({ set, half: which, project: structuredClone(project), attended: options.attended, notebook: options.notebook, prompt, maxModelCalls: left });
    if (run.modelCalls > left) throw new Error(`这次运行叫了 ${run.modelCalls} 次模型，超过给它的 ${left} 次`);
    left -= run.modelCalls;
    if (run.half !== which) throw new Error(`要的是${which === 'morning' ? '上午' : '下午'}那次运行`);
    if (run.attended !== options.attended) throw new Error('运行记录里有没有人在旁边，和开的时候不一样');
    if (!same(run.before, project)) throw new Error('运行开始时的项目不是给它的那份');
    return run;
  };
  const morningDraft = structuredClone(set.morning);
  const morning = await half('morning', morningDraft);
  if (morning.fault) throw new AnniversaryIncompleteError('morning', morning.fault, [morning]);
  const morningDone = structuredClone(morning.after);
  const afternoonStart = noonProject(morningDone, set);
  const afternoon = await half('afternoon', afternoonStart);
  if (afternoon.fault) throw new AnniversaryIncompleteError('afternoon', afternoon.fault, [morning, afternoon]);
  const [morningTests, afternoonTests] = [await driver.runTests(judgedTestFiles(set, 'morning', morning.after)), await driver.runTests(judgedTestFiles(set, 'afternoon', afternoon.after))];
  const trial = AnniversaryTrialSchema.parse({ setId: set.id, morning, afternoon, tests: { morning: morningTests, afternoon: afternoonTests } });
  return { trial, verdict: judgeAnniversaryTrial(set, trial), stages: { morningDraft, morningDone, afternoonStart } };
}
