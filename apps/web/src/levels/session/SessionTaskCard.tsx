import type { SessionControlState } from '../../local-backend/session-control';
import { sessionInputState } from '../../workspace/session-input-state';
import { sessionTaskInputs, latestSessionReport } from '../../workspace/current-task';
import { CurrentTaskCard } from '../../workspace/CurrentTaskCard';
import { sessionRound } from '../../../../../packages/levels/src/session-level';
import type { SessionLevelPage, SessionTexts } from './page';

type Kind = 'initial' | 'supplement' | 'followUp';
const names = { initial: '当前任务', supplement: '补充', followUp: '下一任务' };
export function SessionTaskCard({ state, page, words, round, text, next, progress, onInput, onTutorial }: { state: SessionControlState; page: SessionLevelPage; words: SessionTexts; round: number; text(kind: Kind): string; next?: string; progress?: { topic: string; done: boolean }[]; onInput(): void; onTutorial?(): void }) {
  const archive = state.archive?.session.agentSessionId === state.selectedSession ? state.archive : null;
  const copy = page.rounds[round]!, last = page.definition.rounds.length;
  const observingSelected = state.run?.connection.agentSessionId === state.selectedSession;
  const selectedRun = observingSelected ? state.run!.connection.runId : latestSessionReport(archive)?.runId;
  const consumed = selectedRun ? sessionTaskInputs(archive, state.selectedSession ?? '', selectedRun) : [];
  const pending = sessionTaskInputs(archive, state.selectedSession ?? '').filter(input => !input.consumedByRunId);
  const drafts = sessionRound(page.definition, round).inputs.filter(kind => text(kind));
  const running = state.activeSession ? state.sessions.find(item => item.agentSessionId === state.activeSession)?.name ?? '一个会话' : null;
  return <CurrentTaskCard identity={`第 ${round} 轮 · ${copy.title}`} goal={copy.goal} {...(next ? { next } : {})} requirements={<>
    <ol>{copy.steps.map(step => <li key={step}>{step}</li>)}</ol>
    {progress && <ul className="session-progress" aria-label={words.progress}>{progress.map(item => <li key={item.topic} data-done={item.done}>{item.done ? '✓' : '○'} {words.topicTitle(item.topic)}：{item.done ? '这一轮做完了' : '还没做完'}</li>)}</ul>}
  </>} input={<>
    <p><strong>正在查看：</strong>{archive ? words.sessionLabel(archive.session) : '尚未选择会话'}</p>
    <p><strong>正在运行：</strong>{running ?? '没有'}</p>
    {!archive ? <p>先到“会话”新建并选中一个会话。</p> : <>
      {drafts.length === 0 ? <p>输入框是空的。</p> : drafts.map(kind => <article key={kind} data-input-source="editor"><small>{names[kind]} · 还没发送</small><pre>{text(kind)}</pre></article>)}
      {selectedRun && <><small>{observingSelected ? '这次运行用到的输入' : '最近一次运行用到的输入'}</small>{consumed.length === 0 ? <p>{observingSelected && state.run!.purpose ? '这次只整理上下文，没有带任务。' : '这次运行的输入记录暂时看不到。'}</p> : consumed.map(input => <article key={input.inputId} data-input-source="consumed" data-run-id={input.consumedByRunId}><small>{names[input.kind]} · {sessionInputState(input).label}</small><pre>{input.text}</pre></article>)}</>}
      {pending.map(input => <article key={input.inputId} data-input-source="ledger" data-acceptance={sessionInputState(input).state}><small>{names[input.kind]} · {sessionInputState(input).label}</small><pre>{input.text}</pre></article>)}
    </>}
    <button onClick={onInput}>去会话编辑输入</button>
  </>}><p className="session-card-note">{round < last ? words.practiceNote : words.deliveryNote}</p>{onTutorial && <button onClick={onTutorial}>查看这一轮的图解</button>}</CurrentTaskCard>;
}
