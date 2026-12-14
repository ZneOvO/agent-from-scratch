import { useState } from 'react';
import { SESSION_CONTROL_BOUNDS } from '@agent-learning/contracts';
import type { SessionController, SessionControllerState } from '../../workspace/session-controller';
import { sessionInputState } from '../../workspace/session-input-state';

export function SessionInputLedger({ state, controller, working, round, readOnly = false, onAction, onContinue }: {
  state: SessionControllerState; controller: SessionController; working: boolean; round: number; readOnly?: boolean;
  onAction(operation: () => Promise<unknown>, recovery?: boolean): void; onContinue(inputId: string): void;
}) {
  const [editing, setEditing] = useState<{ inputId: string; text: string } | null>(null);
  return <section aria-label="输入操作账本"><h4>已发送的输入</h4>{!state.archive?.inputs.length && <p>还没有。</p>}{state.archive?.inputs.map(input => {
    const operation = sessionInputState(input, state.commands), edit = editing?.inputId === input.inputId ? editing : null;
    const preserved = !operation.local ? state.preservedEdits[input.inputId] : undefined;
    const blocked = readOnly || working || state.hasUnsavedResults;
    const activeHere = state.activeSession === input.agentSessionId && state.run && ['starting', 'running'].includes(state.run.status);
    return <article className="session-pending" key={input.inputId} data-acceptance={operation.state}>
      <p>{input.text}</p><small>{({ initial: '当前任务', supplement: '补充', followUp: '下一任务' })[input.kind]} · {input.source === 'manual' ? '手动发送' : '自动发送'} · {operation.label}</small>
      <div className="actions">
        {operation.canEdit && <button disabled={blocked} onClick={() => setEditing({ inputId: input.inputId, text: preserved ?? input.text })}>{operation.local ? '编辑草稿' : '编辑此输入'}</button>}
        {operation.canRemove && <button disabled={blocked} onClick={() => onAction(() => controller.removeDraft(input.inputId))}>移除草稿</button>}
        {operation.canResubmit && <button disabled={blocked || (input.kind !== 'initial' && !activeHere)} onClick={() => onAction(() => controller.resubmitDraft(input.inputId, input.text))}>重新提交草稿</button>}
        {operation.canWithdraw && <button disabled={blocked} onClick={() => onAction(() => controller.withdraw(input.inputId))}>撤回</button>}
        {operation.canContinue && state.canStart && <button disabled={blocked || round === 1} onClick={() => onContinue(input.inputId)}>查看并继续运行</button>}
        {operation.queryCommandId && <button disabled={working || state.hasUnsavedResults} onClick={() => onAction(() => controller.resolveCommand(operation.queryCommandId!), true)}>查一下有没有发出去</button>}
      </div>
      {operation.local && input.kind !== 'initial' && !activeHere && <p>文字还留着。现在没有正在运行的任务能接收它，可以改一改或移除。</p>}
      {edit && <div>
        {!operation.canEdit && <p>这条输入已经不能改了，你改的文字还留在这里。</p>}
        <textarea aria-label="编辑待处理输入" value={edit.text} onChange={event => setEditing({ inputId: input.inputId, text: event.target.value })} />
        <button disabled={blocked || !operation.canEdit || !edit.text.trim() || [...edit.text].length > SESSION_CONTROL_BOUNDS.maxInputCodePoints} onClick={() => onAction(async () => { await controller.edit(input.inputId, edit.text); setEditing(null); })}>{operation.local ? '保存草稿修改' : '保存输入修改'}</button>
        <button onClick={() => setEditing(null)}>取消修改</button>
      </div>}
      {!edit && preserved !== undefined && <details open><summary>没用上的修改（还留着）</summary><textarea aria-label="未应用的修改文字" readOnly value={preserved} /></details>}
    </article>;
  })}</section>;
}
