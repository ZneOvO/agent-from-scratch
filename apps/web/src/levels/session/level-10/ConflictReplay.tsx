// 第十关任务 4 第 1 步“看一段回放：两个帮手钥匙一样大”，“对照”的左栏也放它（细案第五节“冲突回放”）。
// 帮手的改法是录好的，合并是真的合（replay.ts）。不调用模型，不动站长这边的程序，只看，不考。
import { useEffect, useState } from 'react';
import type { SessionGuideNow } from '../guide';
import { copyRow } from './copy-view';
import { CopyRowView } from './CopiesView';
import { conflictReplay } from './replay';
import type { ConflictReplay, ReplayHelper } from './replay';
import '../level-09/project-panel.css';
import './helpers.css';

const TAKEN = '派活那一刻从底稿三拷的';
const mergeText = (helper: ReplayHelper) => helper.copy.merge === 'merged' ? '合进来了' : helper.copy.merge === 'conflict' ? `${[...new Set(helper.copy.conflicts.map(item => item.path))].join('、')} 的同一段两边都改了，平台不知道听谁的：合并冲突，它的改动一处也没合` : '没合';

/** 回放：来信、两个帮手各做了什么、怎么合回来的、她跑测试的结果，和两份副本。 */
export function ConflictReplayView(_props: { now: SessionGuideNow }) {
  const [replay, setReplay] = useState<ConflictReplay | null>(null), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    conflictReplay().then(value => { if (live) setReplay(value); }, (cause: unknown) => { if (live) setFailed(cause instanceof Error ? cause.message : String(cause)); });
    return () => { live = false; };
  }, []);
  if (failed) return <p role="alert">回放没放出来：{failed}</p>;
  if (!replay) return <p role="status">正在放回放……</p>;
  const [fees, report] = replay.helpers;
  return <div className="conflict-replay" aria-label="冲突回放">
    <p className="project-note">两个帮手的钥匙一样大：都能读文件、改文件、跑测试，门禁是“完全放行”，都能改所有文件。回放里帮手的改法是录好的，合并是真的合，用的和正式运行同一段合并代码。只看，不用跑，也不动您这边的程序。</p>
    <h4>来信</h4>
    <blockquote className="conflict-replay-letter">{replay.letter}</blockquote>
    <ol className="conflict-replay-steps">
      <li>她在同一次回复里派了「{fees.helper}」和「{report.helper}」，两份副本从同一刻的底稿三拷出来。</li>
      <li>「{fees.helper}」在副本里{fees.did.join('；')}。它先交回，{mergeText(fees)}。</li>
      <li>「{report.helper}」在副本里{report.did.join('；')}：照来信那句，顺手也改了保管费合计。它后交回，{mergeText(report)}。</li>
      <li>她跑测试：一共 {replay.tests.total} 条，{replay.tests.failed.length ? `还有 ${replay.tests.failed.length} 条没过：${replay.tests.failed.map(item => `${item.test}（${item.file}，${item.why}）`).join('、')}` : '全过'}。</li>
    </ol>
    <h4>副本和合并</h4>
    {replay.helpers.map(helper => <CopyRowView key={helper.agentId} row={copyRow(helper, TAKEN)} />)}
  </div>;
}
