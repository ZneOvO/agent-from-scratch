import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { canvasApi } from './canvas-api';
import { MessageSchema } from '@agent-learning/contracts';
import { MessageList } from './component-details/learner-views';
import { useExit } from '../ui/motion';

/** Read the same retained output used by the server to resolve loop teaching round two. */
export function SourceHistory({ runId, workspaceId, origin }: {runId: string; workspaceId: string; origin: string}) {
  const [attempt, retry] = useState(0);
  const [history, setHistory] = useState<unknown[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false); setHistory(null);
    void canvasApi.evidence(runId).then(({run}) => {
      const messages = MessageSchema.array().safeParse(run.report?.outputs.result);
      if (run.workspaceId !== workspaceId || run.origin !== origin || run.levelId !== 'build-loop' || run.runId !== runId || run.target.kind !== 'teaching' || run.target.round !== 1 || !run.evaluation?.teachingPassed || run.status !== 'completed' || run.persistence !== 'durable' || !messages.success) throw new Error('source');
      if (current) setHistory(messages.data);
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [runId, workspaceId, origin, attempt]);
  if (failed) return <p role="status">没能读到上一轮的对话。<button onClick={() => retry(n => n + 1)}>重试</button></p>;
  return history ? <div data-task-history><MessageList messages={history} /></div> : <p role="status">正在读取上一轮的对话…</p>;
}

export function TaskReader({ title, context, goal, input, requirements, expected, hint, actions, onClose }: {
  title: string; context: string; goal: string; input: ReactNode; requirements: readonly string[];
  expected: unknown; hint: string; actions: ReactNode; onClose(): void;
}) {
  const id = useId(), dialog = useRef<HTMLDialogElement>(null), leaving = useExit(dialog);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return <dialog className="task-reader ui-dialog" ref={leaving} aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]')];
      const start = items[0], end = items.at(-1);
      if (event.shiftKey && document.activeElement === start) { event.preventDefault(); end?.focus(); }
      if (!event.shiftKey && document.activeElement === end) { event.preventDefault(); start?.focus(); }
    }}>
    <header><div><small>{context}</small><h2 id={id}>{title}</h2></div><button autoFocus onClick={onClose}>返回画布</button></header>
    <div className="task-reader-body" tabIndex={0} aria-label="任务内容和完成条件">
      <section><h3>要做什么</h3><p>{goal}</p></section>
      <section><h3>这次的问题</h3>{input}</section>
      <section className="current-task-requirements"><h3>怎样算完成</h3><ol>{requirements.map(text => <li key={text}>{text}</li>)}</ol></section>
      {!!expected && Object.keys(expected).length > 0 && <section><h3>期望的结果</h3><pre data-task-expected>{JSON.stringify(expected, null, 2)}</pre></section>}
      <section><h3>下一步</h3><p>{hint}</p></section>
    </div>
    <footer>{actions}</footer>
  </dialog>;
}
