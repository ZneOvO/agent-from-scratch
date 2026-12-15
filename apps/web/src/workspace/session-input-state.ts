import type { SessionInput } from '@agent-learning/contracts';

export type InputAcceptance = 'saving' | 'accepted' | 'consumed' | 'withdrawn';
/** 一条输入现在的样子，和学习者能对它做什么。 */
export function sessionInputState(input: SessionInput) {
  const state: InputAcceptance = input.state === 'consumed' || input.effectiveCallId ? 'consumed' : input.state === 'withdrawn' ? 'withdrawn' : input.state === 'pendingSubmit' ? 'saving' : 'accepted';
  const label = state === 'accepted' && input.state === 'paused' ? '已暂停，要你手动继续' : ({ saving: '正在保存', accepted: '已收到，等着处理', consumed: input.effectiveCallId ? '已生效' : '已读取，还没发给模型', withdrawn: '已撤回' })[state];
  return { state, label, canEdit: state === 'accepted', canWithdraw: state === 'accepted', canContinue: state === 'accepted' && input.kind !== 'supplement' };
}
