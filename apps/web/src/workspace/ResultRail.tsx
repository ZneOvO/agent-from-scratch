import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { reasoningText } from '@agent-learning/contracts';
import type { ExecutionEvidence } from '@agent-learning/contracts';
import { Reasoning } from '../components/Reasoning';
import type { CanvasRunView } from './canvas-api';
import { ContextView, UsageLine } from '../context/ContextView';
import type { ContextCall } from '../context/ContextView';
import { StructuredValue } from './component-details/StructuredValue';
import { Icon } from '../ui/Icon';
import { useShowDevInfo } from '../ui/dev-info';
import { useExit } from '../ui/motion';

/** The results panel takes its own column beside the canvas, so it never covers editable nodes.
 * Its toggle lives in the canvas toolbar; the owner decides when it is open. */
export function ResultRail({ open, onClose, children }: { open: boolean; onClose(): void; children: ReactNode }) {
  const leaving = useExit<HTMLElement>();
  if (!open) return null;
  return <aside ref={leaving} id="workbench-results" className="result-rail" aria-label="结果" data-open="true" data-panel="results" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); }
  }}>
    <header className="result-rail-head"><h2>运行结果</h2><button className="icon-button" aria-label="收起结果" title="收起结果" onClick={onClose}><Icon name="close" /></button></header>
    <div className="result-rail-body">{children}</div>
  </aside>;
}

const noCalls: ExecutionEvidence['modelCalls'] = [];
export function RunResults(p: {
  run: CanvasRunView | null; phase: string; reason: string; historical: CanvasRunView | null;
  /** The question this run answered, shown above the answer. */
  question?: string;
  /** 这次运行里每次调用模型的记录。 */
  modelCalls?: ExecutionEvidence['modelCalls'];
  /** 第二关起才显示上下文由哪些部分组成；第一关只显示用量。 */
  showContext?: boolean;
  historyReason: string; evaluateHistory(): void; readOld: boolean; inspect(run: CanvasRunView, old: boolean): void;
  locked: boolean; clear(): void; restore(): void;
}) {
  const {run, historical} = p;
  const devInfo = useShowDevInfo();
  const calls = p.modelCalls ?? noCalls;
  const contextCalls = useMemo(() => calls.map((call): ContextCall => ({ id: call.response.callId, read: () => ({ request: call.request, usage: call.response.usage, firstRequest: calls[0]!.request }) })), [calls]);
  const outputs = run?.report?.outputs, entries = outputs && typeof outputs === 'object' ? Object.entries(outputs) : [];
  // A single text result reads as the answer itself; anything else keeps its structure.
  const answer = entries.length === 1 && typeof entries[0]![1] === 'string' ? entries[0]![1] as string : null;
  return <div className="workbench-output">
    <details open><summary>这次的结果 · {p.phase}{run && run.persistence !== 'durable' ? ' · 正在保存' : ''}</summary>
      {run ? <>
        {devInfo && <small>Run {run.runId} · 方法 {run.method.methodHash.slice(7,19)} · {run.target.kind === 'case' ? run.target.caseId : `教学 ${run.target.round}`}</small>}
        {p.reason && <p>{p.reason}</p>}
        {p.question && <div className="result-question"><strong>问题</strong><p>{p.question}</p></div>}
        {answer !== null ? <div className="result-answer"><strong>回答</strong><Reasoning text={reasoningText(calls.at(-1)?.response.message ?? {})} /><pre className="detail-text">{answer || '（空）'}</pre></div> : outputs ? <StructuredValue key={run.runId} value={outputs} label="收到的结果" expanded /> : <p>这次运行没有得到最终结果。双击组件，可以在“本轮详情”里看它收到和送出了什么。</p>}
        <UsageLine calls={calls} />
        {p.showContext && <ContextView key={run.runId} calls={contextCalls} />}
        <button onClick={() => p.inspect(run,false)}>查看每个组件收到和送出了什么</button>
      </> : <div className="ui-empty"><strong>还没有结果</strong><span>点“运行”后，这里会显示模型的回答。</span></div>}
    </details>
    {historical && <details className="workbench-history" aria-label="以前的运行">
      <summary>以前的运行</summary>{devInfo && <span>Run {historical.runId} · 原方法 {historical.method.methodHash.slice(7,19)}</span>}
      <button disabled={Boolean(p.historyReason)} title={p.historyReason || '用那次的运行记录评测'} onClick={p.evaluateHistory}>评测以前那次运行</button>
      {historical.evaluation && <span>评测结果：{historical.evaluation.summary}</span>}
    </details>}
    {p.readOld && historical && <button onClick={() => p.inspect(historical,true)}>查看以前的运行记录</button>}
    <CanvasReset locked={p.locked} clear={p.clear} restore={p.restore} />
  </div>;
}

/** 清空画布，或者换回上次通过的方案。都先问一句。 */
export function CanvasReset({ locked, clear, restore, undoCarry }: { locked: boolean; clear(): void; restore(): void; /** 从演示带方案过来时换下过一份，才有这个。 */ undoCarry?: (() => void) | undefined }) {
  const [confirm, setConfirm] = useState<'clear' | 'restore' | 'undoCarry' | null>(null);
  return <div className={`canvas-reset${confirm ? ' ui-confirm' : ''}`}>{confirm ? <>
      <p>{confirm === 'clear' ? '清空画布上所有组件和连线？之后可以撤销。' : confirm === 'restore' ? '用上次通过的方案替换现在的画布？' : '换回你带走演示方案以前自己搭的那份？现在画布上的不留。'}</p>
      <button disabled={locked} onClick={() => { if (confirm === 'clear') clear(); else if (confirm === 'restore') restore(); else undoCarry?.(); setConfirm(null); }}>{confirm === 'clear' ? '清空' : confirm === 'restore' ? '恢复' : '换回来'}</button>
      <button onClick={() => setConfirm(null)}>取消</button>
    </> : <>
      <button disabled={locked} onClick={() => setConfirm('clear')}>清空画布重新搭</button>
      <button disabled={locked} onClick={() => setConfirm('restore')}>恢复上次通过的方案</button>
      {undoCarry && <button disabled={locked} onClick={() => setConfirm('undoCarry')}>换回带走以前的方案</button>}
    </>}</div>;
}
