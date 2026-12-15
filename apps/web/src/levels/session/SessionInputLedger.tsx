import { useState } from 'react';
import { SESSION_CONTROL_BOUNDS } from '@agent-learning/contracts';
import type { SessionControl, SessionControlState } from '../../local-backend/session-control';
import { sessionInputState } from '../../workspace/session-input-state';

export function SessionInputLedger({ state, controller, working, runs, readOnly = false, onAction, onContinue }: {
  state: SessionControlState; controller: SessionControl; working: boolean; /** 这一轮能不能运行。 */ runs: boolean; readOnly?: boolean;
  onAction(operation: () => Promise<unknown>, recovery?: boolean): void; onContinue(inputId: string): void;
}) {
  const [editing, setEditing] = useState<{ inputId: string; text: string } | null>(null);
  return <section aria-label="已发送的输入"><h4>已发送的输入</h4>{!state.archive?.inputs.length && <p>还没有。</p>}{[...state.archive?.inputs ?? []].sort((a, b) => a.sequence - b.sequence).map(input => {
    const operation = sessionInputState(input), edit = editing?.inputId === input.inputId ? editing : null;
    const blocked = readOnly || working || state.hasUnsavedResults;
    return <article className="session-pending" key={input.inputId} data-acceptance={operation.state}>
      <p>{input.text}</p><small>{({ initial: '当前任务', supplement: '补充', followUp: '下一任务' })[input.kind]} · {input.source === 'manual' ? '手动发送' : '自动发送'} · {operation.label}</small>
      <div className="actions">
        {operation.canEdit && <button disabled={blocked} onClick={() => setEditing({ inputId: input.inputId, text: input.text })}>编辑此输入</button>}
        {operation.canWithdraw && <button disabled={blocked} onClick={() => onAction(() => controller.withdraw(input.inputId))}>撤回</button>}
        {operation.canContinue && state.canStart && <button disabled={blocked || !runs} onClick={() => onContinue(input.inputId)}>查看并继续运行</button>}
      </div>
      {edit && <div>
        {!operation.canEdit && <p>这条输入已经不能改了，你改的文字还留在这里。</p>}
        <textarea aria-label="编辑待处理输入" value={edit.text} onChange={event => setEditing({ inputId: input.inputId, text: event.target.value })} />
        <button disabled={blocked || !operation.canEdit || !edit.text.trim() || [...edit.text].length > SESSION_CONTROL_BOUNDS.maxInputCodePoints} onClick={() => onAction(async () => { await controller.edit(input.inputId, edit.text); setEditing(null); })}>保存输入修改</button>
        <button onClick={() => setEditing(null)}>取消修改</button>
      </div>}
    </article>;
  })}</section>;
}
