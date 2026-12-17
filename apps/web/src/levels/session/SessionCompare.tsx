// 引导里“对照”弹出的窗口：两次运行并排放，各看那次最后一回发给模型的消息（细案第三节）。
// 看最后一回：载入的历史、读到的手册、中途的补充都在里面。只读存档，不发请求。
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

export function SessionCompareDialog({ compare, now, close }: { compare: Compare; now: SessionGuideNow; close(): void }) {
  const runs = compare.runs(now), before = lastRequest(now.archives, runs.before), after = lastRequest(now.archives, runs.after);
  return <SessionDialog title="对照" close={close}>
    <p>两次运行里，最后一回递给她的消息。左边是{compare.before}，右边是{compare.after}。</p>
    <BeforeAfter title="对照" before={{ label: compare.before, content: before && <CapturedRequest content={before.content} callId={before.callId} />, missing: compare.missing ?? '没试' }}
      after={{ label: compare.after, content: after && <CapturedRequest content={after.content} callId={after.callId} />, missing: '还没有跑完的一次' }} />
  </SessionDialog>;
}
