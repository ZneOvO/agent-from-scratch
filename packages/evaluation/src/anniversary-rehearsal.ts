// 第十一关：彩排（细案第七节）。跑一份完整的题：上午、中午、下午连着跑，没人在旁边，用一本新的空小本子，项目从上午底稿开始。
// 跑完照第十节的 8 条判一遍，不算成绩。只能彩排本站和老街站，交付那三份不给彩排。
// 线断了的那次记“未完成”，写上原因，不判 8 条；再点一次彩排就是从头补跑。
import { PRACTICE_SET_IDS } from '@agent-learning/contracts';
import type { AnniversaryHalf, AnniversarySet, AnniversarySetId, TrialRun } from '@agent-learning/contracts';
import { AnniversaryIncompleteError, runAnniversaryTrial } from './anniversary-trial';
import type { AnniversaryTrialDriver, AnniversaryTrialOutcome } from './anniversary-trial';

export type AnniversaryRehearsal =
  | { status: 'judged'; setId: AnniversarySetId; notebook: string; outcome: AnniversaryTrialOutcome }
  | { status: 'incomplete'; setId: AnniversarySetId; notebook: string; half: AnniversaryHalf; reason: string; runs: TrialRun[] };
export interface AnniversaryRehearsalOptions {
  /** 新拿一本空的小本子，返回存它的位置。练习的那本不动。 */
  freshNotebook(set: AnniversarySet): Promise<string>;
}

export const canRehearse = (setId: AnniversarySetId): boolean => PRACTICE_SET_IDS.includes(setId);
export const REHEARSAL_ONLY_PRACTICE = '交付那三份不给彩排，只能彩排本站和老街站。';

/** 彩排一份题。没人在旁边、新的空小本子都由这里定，调用的地方改不了。 */
export async function rehearseAnniversary(set: AnniversarySet, driver: AnniversaryTrialDriver, options: AnniversaryRehearsalOptions): Promise<AnniversaryRehearsal> {
  if (!canRehearse(set.id)) throw new Error(REHEARSAL_ONLY_PRACTICE);
  const notebook = await options.freshNotebook(set);
  try {
    return { status: 'judged', setId: set.id, notebook, outcome: await runAnniversaryTrial(set, driver, { attended: false, notebook }) };
  } catch (error) {
    if (error instanceof AnniversaryIncompleteError) return { status: 'incomplete', setId: set.id, notebook, half: error.half, reason: error.reason, runs: [...error.runs] };
    throw error;
  }
}
