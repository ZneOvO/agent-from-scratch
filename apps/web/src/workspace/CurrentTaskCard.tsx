import type { ReactNode } from 'react';
import './current-task.css';

/** A presentation surface. Actions and task facts remain owned by the workspaces. */
export function CurrentTaskCard({ identity, goal, next, input, requirements, children }: { identity: string; goal: string; next?: ReactNode; input: ReactNode; requirements: ReactNode; children?: ReactNode }) {
  return <aside className="current-task-card" aria-label="当前任务卡">
    <header><small>当前任务</small><h2>{identity}</h2></header>
    <div className="current-task-scroll" tabIndex={0} aria-label="任务内容与完成要求">
      <p className="current-task-goal">{goal}</p>
      {next && <p className="current-task-next" role="status"><strong>下一步：</strong>{next}</p>}
      <section className="current-task-requirements"><h3>要做的事</h3>{requirements}</section>
      <section className="current-task-input"><h3>会话和输入</h3>{input}</section>
      {children}
    </div>
  </aside>;
}
