import type { SessionInput } from '@agent-learning/contracts';

export type InputAcceptance = 'saving' | 'accepted' | 'consumed' | 'withdrawn';
/** 这个会话的运行现在怎么样：正在跑的是哪一次（没在跑是 null），上一次怎么结束的。 */
export interface InputRun { readonly runId: string | null; readonly ended: string | null }
const words = (input: SessionInput, state: InputAcceptance, run: InputRun): string => {
  if (state === 'withdrawn') return '撤回了';
  if (state === 'saving') return '正在存';
  if (input.effectiveCallId) return '用上了';
  if (input.kind === 'initial') return state === 'consumed' ? '用上了' : '存下的输入';
  // 补充只归发它的那一次运行。那次没看到的，以后再跑也看不到。
  if (input.kind === 'supplement') return run.runId && input.runId === run.runId ? '补充，等她看' : state === 'consumed' ? '补充，看到了，没递给她' : '补充，她没看到';
  if (state === 'consumed') return '用上了';
  // 上一次停在那里的（paused），这次也不会自己开始，要您点。
  return run.runId && input.state === 'pending' ? '排队中' : run.ended === 'completed' ? '还在排队，没开始' : '停了，要您点开始';
};
/** 一条输入现在的样子，和学习者能对它做什么。 */
export function sessionInputState(input: SessionInput, run: InputRun = { runId: null, ended: 'completed' }) {
  const state: InputAcceptance = input.state === 'consumed' || input.effectiveCallId ? 'consumed' : input.state === 'withdrawn' ? 'withdrawn' : input.state === 'pendingSubmit' ? 'saving' : 'accepted';
  return { state, label: words(input, state, run), canEdit: state === 'accepted', canWithdraw: state === 'accepted', canContinue: state === 'accepted' && input.kind !== 'supplement' };
}
