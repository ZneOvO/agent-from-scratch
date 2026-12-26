// 第十、十一关：两个文件要由两个帮手分头改、合进来。没合进来的那个，照记录说是哪个帮手没办成、为什么。
// 只管“卡住了”里写什么，判过还是没过不看这里。原因是平台写在帮手记录里的那句（contracts 的 helperFailureText），不替它猜。
import { decidePermission, helperCallsUsedUp, helperFailureText, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { PermissionSettings } from '@agent-learning/contracts';
import { SUBAGENTS_MODEL_CALLS } from '../../levels/src/subagents-level';

/** 派出去的一个帮手（一张单子一个），照派的先后排。 */
export interface HelperOutcome {
  helper: string;
  /** 没办成的原因。办完的、被停下的、记录里没写的是 null。 */
  reason: string | null;
  /** 它在副本里改了哪些文件，合没合进来都算。 */
  files: readonly string[];
  /** 它卡上的权限。方案里已经没有这张卡是 null。 */
  card: PermissionSettings | null;
}

const mayEdit = (card: PermissionSettings | null, path: string) => card !== null && decidePermission(card, { tool: 'edit_file', kind: 'edit', path }).effect !== 'deny';
const TOTAL_SPENT = helperFailureText({ kind: 'totalCalls' });
/** 一个帮手没办成的那句；是自己的次数用完了的，记下那次最多叫它几次；total 是总次数用完。 */
interface Failure { text: string; limit: number | null; total: boolean }
/**
 * 这个文件归谁、为什么没办成，一个帮手一句。动过它的那个帮手；谁也没动过，就是卡上让改它的。只动过别的那个文件的不算。
 * 看每个帮手最后派的那次：只要有一个不是没办成（合不上、没改动、被停下），就不是这个原因，一句也不说。
 */
function failures(path: string, files: readonly string[], helpers: readonly HelperOutcome[]): Failure[] {
  const touched = new Set(helpers.filter(run => run.files.includes(path)).map(run => run.helper)), runs = new Map<string, HelperOutcome[]>();
  for (const run of helpers) {
    if (!run.files.includes(path) && run.files.some(file => files.includes(file))) continue;
    if (touched.size ? touched.has(run.helper) : mayEdit(run.card, path)) runs.set(run.helper, [...runs.get(run.helper) ?? [], run]);
  }
  const found: Failure[] = [];
  for (const [helper, all] of runs) {
    const { reason } = all.at(-1)!, times = all.filter(run => run.reason === reason).length;
    if (reason === null) return [];
    found.push({ text: `帮手「${helper}」${times > 1 ? `派了 ${times} 次都没办成` : '没办成'}：${reason}。`, limit: helperCallsUsedUp(reason), total: reason === TOTAL_SPENT });
  }
  return found;
}

/** 这次运行叫模型的次数：“运行设置”里写的是几（记录里没有是 undefined），一共用了几。 */
export interface CallsSpent { setting: number | undefined; used: number }
/** 调高“模型调用次数”有没有用：用到了只剩留给她的那几次，设置又还没到最多。总次数里也算工具，是工具用完的不指。 */
const raisable = ({ setting, used }: CallsSpent) => setting !== undefined && setting < SUBAGENTS_MODEL_CALLS.maximum && used >= setting - SUBAGENT_LIMITS.reservedMainModelCalls;

/**
 * 接在“……没有从帮手的副本合进来。”后面的话。missing：没合进来的；files：要分头改的那两个；otherwise：说不清是谁没办成时照旧说的那句。
 * 有帮手是自己的次数用完了的，指去“帮手”页调高，或者改成不限；是总次数用完了的，指去“运行设置”，已经是最多的就不指。
 * explained：没合进来的每个文件都说清了是哪个帮手、为什么，没用上 otherwise。
 */
export function whyNotMerged(missing: readonly string[], files: readonly string[], helpers: readonly HelperOutcome[], calls: CallsSpent, otherwise: string): { text: string; explained: boolean } {
  const found = missing.map(path => failures(path, files, helpers)), all = found.flat(), explained = found.every(item => item.length > 0);
  const limits = all.flatMap(item => item.limit === null ? [] : [item.limit]);
  const own = !limits.length ? '' : `到“帮手”页把“最多叫它几次”${limits.some(limit => limit < SUBAGENT_LIMITS.maxModelCalls) ? '调高一些，或者' : ''}改成不限。`;
  const total = all.some(item => item.total) && raisable(calls) ? '点右上角的“运行设置”，把“模型调用次数”调高一些。' : '';
  return { text: `${[...new Set(all.map(item => item.text))].join('')}${own}${total}${explained ? '' : otherwise}`, explained };
}
