// 项目页的“副本和合并”。照运行记录列出每个改程序的帮手：副本哪一刻拷的、改了哪些行、合进来没有；冲突并排显示两边的改法。
import type { CopyRow, CopyRun } from './copy-view';
import { linesLabel } from './copy-view';

function Side({ title, text }: { title: string; text: string | null }) {
  return <div className="copy-conflict-side"><h5>{title}</h5>{text === null ? <p className="project-note">这一边把文件删了。</p> : <pre className="project-diff">{text}</pre>}</div>;
}
/** 一个改程序的帮手：副本哪一刻拷的、改了哪些行、合进来没有；冲突并排显示两边。 */
export function CopyRowView({ row }: { row: CopyRow }) {
  return <article className="copy-row" data-merge={row.merge} aria-label={`「${row.helper}」的副本`}>
    <p className="copy-row-head"><strong>「{row.helper}」</strong> · {row.taken} · <span className="copy-merge">{row.label}</span></p>
    {row.changes.length ? <ul className="copy-changes">{row.changes.map(change => <li key={change.path}><code>{change.path}</code> {change.text}</li>)}</ul> : <p className="project-note">副本里没改文件。</p>}
    {row.conflicts.map((conflict, at) => <div key={at} className="copy-conflict" role="group" aria-label={`冲突：${conflict.path} ${linesLabel(conflict.lines)}`}>
      <p><code>{conflict.path}</code> {linesLabel(conflict.lines)}两边都改了，平台不知道听谁的：</p>
      <div className="copy-conflict-pair"><Side title="她这边" text={conflict.ours} /><Side title={`「${row.helper}」的副本`} text={conflict.theirs} /></div>
    </div>)}
  </article>;
}
export function CopiesView({ runs }: { runs: readonly CopyRun[] }) {
  if (!runs.length) return <p className="project-note">还没有帮手改过程序。帮手的钥匙里有改文件的工具时，它在自己的工作副本里改，交回时平台合并，记录会出现在这里。</p>;
  return <div className="copy-runs">{runs.map((run, index) => <section key={run.runId} className="copy-run" aria-label={index === 0 ? '最近一次运行的副本和合并' : `更早的运行 ${index}`}>
    <h4>{index === 0 ? '最近一次运行' : `更早的一次（${new Date(run.at).toLocaleString('zh-CN')}）`}</h4>
    {run.rows.map(row => <CopyRowView key={row.agentId} row={row} />)}
  </section>)}</div>;
}
