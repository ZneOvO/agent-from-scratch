import type { LevelManifest } from '@agent-learning/contracts';
import type { SessionRound } from '../../../../../packages/levels/src';
import type { SessionControllerState } from '../../workspace/session-controller';
import { sessionInputState } from '../../workspace/session-input-state';
import { sessionTaskInputs, latestSessionReport } from '../../workspace/current-task';
import { CurrentTaskCard } from '../../workspace/CurrentTaskCard';
import { ROUND_COPY, TOPIC_TITLE } from './round-copy';

type Kind = 'initial' | 'supplement' | 'followUp';
const names = { initial: '当前任务', supplement: '补充', followUp: '下一任务' };
export function SessionTaskCard({ state, round, text, next, progress, onInput, onTutorial }: { state: SessionControllerState; round: SessionRound; level?: LevelManifest; text(kind: Kind): string; next?: string; progress?: { topic: keyof typeof TOPIC_TITLE; done: boolean }[]; onInput(): void; onTutorial?(): void }) {
  const archive = state.archive?.session.agentSessionId === state.selectedSession ? state.archive : null;
  const copy = ROUND_COPY[round];
  const observingSelected = state.run?.connection.agentSessionId === state.selectedSession;
  const selectedRun = observingSelected ? state.run!.connection.runId : latestSessionReport(archive)?.runId;
  const consumed = selectedRun ? sessionTaskInputs(archive, state.selectedSession ?? '', selectedRun) : [];
  const pending = sessionTaskInputs(archive, state.selectedSession ?? '').filter(input => !input.consumedByRunId);
  const kinds: Kind[] = round >= 5 ? ['initial', 'supplement', 'followUp'] : round >= 4 ? ['initial', 'supplement'] : ['initial'];
  const drafts = kinds.filter(kind => text(kind));
  const running = state.activeSession ? state.sessions.find(item => item.agentSessionId === state.activeSession)?.name ?? '一个会话' : null;
  return <CurrentTaskCard identity={`第 ${round} 轮 · ${copy.title}`} goal={copy.goal} {...(next ? { next } : {})} requirements={<>
    <ol>{copy.steps.map(step => <li key={step}>{step}</li>)}</ol>
    {progress && <ul className="session-progress" aria-label="A 和 B 的进度">{progress.map(item => <li key={item.topic} data-done={item.done}>{item.done ? '✓' : '○'} {TOPIC_TITLE[item.topic]}：{item.done ? '这一轮做完了' : '还没做完'}</li>)}</ul>}
  </>} input={<>
    <p><strong>正在查看：</strong>{archive ? `${archive.session.name}（${TOPIC_TITLE[archive.session.topic]}）` : '尚未选择会话'}</p>
    <p><strong>正在运行：</strong>{running ?? '没有'}</p>
    {!archive ? <p>先到“会话”新建并选中一个会话。</p> : <>
      {drafts.length === 0 ? <p>输入框是空的。</p> : drafts.map(kind => <article key={kind} data-input-source="editor"><small>{names[kind]} · 还没发送</small><pre>{text(kind)}</pre></article>)}
      {selectedRun && <><small>{observingSelected ? '这次运行用到的输入' : '最近一次运行用到的输入'}</small>{consumed.length === 0 ? <p>这次运行的输入记录暂时看不到。</p> : consumed.map(input => <article key={input.inputId} data-input-source="consumed" data-run-id={input.consumedByRunId}><small>{names[input.kind]} · {sessionInputState(input, state.commands).label}</small><pre>{input.text}</pre></article>)}</>}
      {pending.map(input => <article key={input.inputId} data-input-source="ledger" data-acceptance={sessionInputState(input, state.commands).state}><small>{names[input.kind]} · {sessionInputState(input, state.commands).label}</small><pre>{input.text}</pre></article>)}
    </>}
    <button onClick={onInput}>去会话编辑输入</button>
  </>}><p className="session-card-note">{round < 5 ? '前四轮只用来学习，不算成绩。A 和 B 都做完后，到“课程”进入下一轮。' : '第 5 轮的作品要拿去评测。评测只检查已经做好的作品，不会再调用模型。'}</p>{onTutorial && <button onClick={onTutorial}>查看这一轮的图解</button>}</CurrentTaskCard>;
}
