import { circled } from './problems';
import type { ProblemState } from './problems';
import './guide-shared.css';

/** 引导顶上的问题清单。划掉的打一条线，留给下一关的灰着。`{员工}` 换成她现在的名字。 */
export function ProblemList({ problems, name }: { problems: readonly ProblemState[]; name: string }) {
  if (!problems.length) return null;
  const open = problems.filter(item => item.state === 'open').length;
  const later = problems.filter(item => item.state === 'later').length;
  return <section className="problem-list" aria-label="问题清单">
    <h3>问题清单 <small>{open ? `还有 ${open} 件` : later ? `${later} 件留到下一关` : '都解决了'}</small></h3>
    <ol>{problems.map(({ problem, number, state, note }) =>
      <li key={problem.id} data-state={state}><i aria-hidden="true">{circled(number)}</i><div>
        <span>{state === 'solved' ? <s>{problem.text.replaceAll('{员工}', name)}</s> : problem.text.replaceAll('{员工}', name)}{state === 'solved' && <span className="problem-done">（解决了）</span>}</span>
        {note && <small>{note}</small>}
      </div></li>)}</ol>
  </section>;
}
