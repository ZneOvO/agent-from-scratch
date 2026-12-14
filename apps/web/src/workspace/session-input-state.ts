import type { SessionInput } from '@agent-learning/contracts';
import type { StoredCommand } from './session-db';

export type InputAcceptance = 'draft' | 'rejected' | 'unknown' | 'awaitingPersistence' | 'accepted' | 'consumed' | 'withdrawn';
/** Ledger authority is shared by the controller and view. Missing legacy metadata is unknown. */
export function sessionInputState(input: SessionInput, commands: readonly StoredCommand[]) {
  const related = commands.filter(command => !command.removed && command.request.inputId === input.inputId);
  const command = [...related].reverse().find(command => !command.result || command.result.state === 'unknown' || command.result.state === 'awaitingPersistence')
    ?? related.find(command => command.commandId === input.commandId);
  let state: InputAcceptance;
  if (input.state === 'consumed' || input.effectiveCallId) state = 'consumed';
  else if (input.state === 'withdrawn') state = 'withdrawn';
  else if (command?.dispatch === 'unsent' && !command.result && command.operation === 'submitInput') state = 'draft';
  else if (command?.result?.state === 'rejected' && command.operation === 'submitInput' && !command.result.input && input.sequence === 0) state = 'rejected';
  else if (command && (!command.result || command.result.state === 'unknown')) state = 'unknown';
  else if (command?.result?.state === 'awaitingPersistence') state = 'awaitingPersistence';
  else if (input.acceptedAt && ['pending', 'paused'].includes(input.state)) state = 'accepted';
  else if (command?.result?.input || input.sequence > 0) state = 'awaitingPersistence';
  else state = 'unknown';
  const local = state === 'draft' || state === 'rejected';
  const label = state === 'accepted' && input.state === 'paused' ? '已暂停，要你手动继续' : ({ draft: '还没发出去', rejected: '没发出去，文字还留着', unknown: '不确定发没发出去，请点“查一下有没有发出去”', awaitingPersistence: '已发出，正在保存', accepted: '已收到，等着处理', consumed: input.effectiveCallId ? '已生效' : '已读取，还没发给模型', withdrawn: '已撤回' })[state];
  return { state, label, local, canEdit: local || state === 'accepted', canRemove: local, canResubmit: local, canWithdraw: state === 'accepted' || state === 'awaitingPersistence', canContinue: state === 'accepted' && input.kind !== 'supplement', queryCommandId: state === 'unknown' || state === 'awaitingPersistence' ? command?.commandId ?? input.commandId : null };
}
