// 引导里“对照”弹出的窗口：两次运行并排放，各看那次最后一回发给模型的消息（细案第三节）。
// 看最后一回：载入的历史、读到的手册、中途的补充都在里面。只读存档，不发请求。
// 有的关每边还要多放几块（第九关：她发的请求、最后一次测试、改了哪些行），由页面给 Extra。
import type { ComponentType } from 'react';
import type { SessionArchive } from '@agent-learning/contracts';
import { BeforeAfter } from '../guide/BeforeAfter';
import type { SessionCompare as Compare, SessionGuideNow, SessionRunRef } from './guide';
import { CapturedRequest, SessionDialog } from './parts';

/** 这次运行最后一回调用模型时发出去的消息记录。会话删了、旧记录里没有都是 null。 */
export function lastRequest(archives: readonly SessionArchive[], ref: SessionRunRef | null): { content: SessionArchive['evidence'][number]['content']; callId: string } | null {
  if (!ref) return null;
  const archive = archives.find(item => item.session.agentSessionId === ref.agentSessionId);
  const found = archive?.evidence.findLast(item => item.envelope.payload.kind === 'request' && item.envelope.payload.runId === ref.runId && item.envelope.payload.callId !== null);
  return found ? { content: found.content, callId: found.envelope.payload.callId! } : null;
}

/** Before：之前那次不是运行，是页面给的窗口（第十关任务 4 的冲突回放），左栏放它。 */
export function SessionCompareDialog({ compare, now, close, Extra, Before }: { compare: Compare; now: SessionGuideNow; close(): void; Extra?: ComponentType<{ now: SessionGuideNow; run: SessionRunRef }> | undefined; Before?: ComponentType<{ now: SessionGuideNow }> | undefined }) {
  const runs = compare.runs(now), before = lastRequest(now.archives, runs.before), after = lastRequest(now.archives, runs.after);
  const side = (run: SessionRunRef | null, request: typeof before) => request && run && <>{Extra && <Extra now={now} run={run} />}<CapturedRequest content={request.content} callId={request.callId} /></>;
  const left = side(runs.before, before) || (!runs.before && Before ? <Before now={now} /> : null);
  return <SessionDialog title="对照" close={close}>
    <p>两次运行里，{Extra ? '她做了什么，和' : ''}最后一回递给她的消息。左边是{compare.before}，右边是{compare.after}。</p>
    <BeforeAfter title="对照" before={{ label: compare.before, content: left, missing: compare.missing ?? '没试' }}
      after={{ label: compare.after, content: side(runs.after, after), missing: '还没有跑完的一次' }} />
  </SessionDialog>;
}
