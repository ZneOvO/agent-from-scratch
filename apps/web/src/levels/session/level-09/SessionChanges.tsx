// 会话页右边的“这次动了什么”：最近一次运行改了哪些行、最后一次测试、她请求了什么（session-page-spec.md 第三节）。
import { permissionRequestText } from '@agent-learning/contracts';
import type { SessionArchive } from '@agent-learning/contracts';
import { lastTests } from '../../../../../../packages/levels/src/project-run';
import type { SessionGuideNow } from '../guide';
import { projectChanges } from './project-view';
import { Changes } from './ProjectPanel';
import { requestOutcomeText, requestsOf, snapshotOf, testsLine } from './records';

export function SessionChanges({ archive, now, running = false }: { archive: SessionArchive; now: SessionGuideNow; /** 她正在这个会话里跑。 */ running?: boolean }) {
  const report = archive.reports.at(-1);
  if (running || !report) return <p className="session-side-empty">{running ? '跑完，这里就写着她动了哪些文件。' : '还没跑过。跑一次，这里就写着她动了哪些文件。'}</p>;
  const run = { agentSessionId: archive.session.agentSessionId, runId: report.runId }, requests = requestsOf([archive], run), tests = lastTests(requests), snapshot = snapshotOf(now, run.runId);
  const changes = snapshot?.after ? projectChanges(snapshot.before, snapshot.after) : null;
  return <div className="session-changes">
    <section><h4>改了哪些行</h4>{!changes ? <p>这次运行前后的程序没有存下来。</p> : changes.length ? <Changes changes={changes} draftName="运行以前" /> : <p>程序一个字没动。</p>}</section>
    <section><h4>最后一次测试</h4><p>{tests ? `${testsLine(tests)}。` : '这次没跑测试。'}</p></section>
    <section><h4>她请求了什么</h4>{requests.length ? <ul>{requests.map(item => <li key={item.id}>{permissionRequestText(item)}<small>{requestOutcomeText(item)}</small></li>)}</ul> : <p>这次她没碰程序。</p>}</section>
  </div>;
}
