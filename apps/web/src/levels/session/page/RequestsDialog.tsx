// “看每次递给她什么”：一次运行里叫了她几次，每一次递过去的是哪几段（session-page-spec.md 第二节）。
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { isHelperAgent, ModelRequestSchema } from '@agent-learning/contracts';
import type { ModelRequest, SessionArchive } from '@agent-learning/contracts';
import { JsonInspector } from '../../../components/ReadContent';
import { CenterDialog } from '../../../ui/CenterDialog';
import { useShowDevInfo } from '../../../ui/dev-info';
import { SentTools } from '../../../workspace/component-details/learner-views';
import { herRequests } from '../level-10/helper-runs';
import type { SessionChatRules } from '../page';
import { LazyDetails } from '../parts';
import { BlockList } from './RequestBlocks';
import type { ChatRules } from './chat-items';

/** 一次：递过去的东西存下了没有，是不是写摘要的那次。 */
export interface RequestTurn { readonly callId: string; readonly request: Pick<ModelRequest, 'messages' | 'tools'> | null; readonly summary: boolean }
export function requestTurns(archive: SessionArchive, runId: string): RequestTurn[] {
  const report = archive.reports.find(item => item.runId === runId), kept = new Map(herRequests(archive).filter(item => item.envelope.payload.runId === runId).map(item => [item.envelope.payload.callId, item.content.request]));
  const summaries = new Map((archive.context?.compactions ?? []).filter(item => item.runId === runId).map(item => [item.callId, item.request]));
  const calls = report ? report.calls.filter(call => call.kind === 'model' && !isHelperAgent(call.agentId)).map(call => call.callId) : [...kept.keys()].flatMap(id => id ? [id] : []);
  return calls.map(callId => { const found = ModelRequestSchema.safeParse(kept.get(callId) ?? summaries.get(callId)); return { callId, request: found.success ? found.data : null, summary: summaries.has(callId) }; });
}
export function RequestsDialog({ archive, runId, rules, chat, parts, close }: { archive: SessionArchive; runId: string; rules: ChatRules; chat?: SessionChatRules | undefined; /** 第五关没有右边一栏，“各占多少”放在这里。 */ parts?: ((callId: string) => ReactNode) | undefined; close(): void }) {
  const turns = useMemo(() => requestTurns(archive, runId), [archive, runId]), [at, setAt] = useState(0), dev = useShowDevInfo(), turn = turns[Math.min(at, turns.length - 1)];
  const report = archive.reports.find(item => item.runId === runId), groups = archive.history.groups.filter(group => group.runId === runId);
  // 第五关的“各占多少”里已有工具定义。其余关展示当次请求带的目录，和下方按顺序排列的消息分开。
  const tools = parts ? [] : turn?.request?.tools ?? [];
  return <CenterDialog icon="send" title="每次递给她什么" close={close} className="session-dialog requests-dialog">
    {turns.length > 1 && <nav className="requests-turns" aria-label="第几次">{turns.map((item, index) => <button key={item.callId} type="button" aria-pressed={index === at} onClick={() => setAt(index)}>第 {index + 1} 次{item.summary && '，写摘要'}</button>)}</nav>}
    {!turn ? <p>这次还没叫到她，什么都没递过去。</p> : <section aria-label={`第 ${at + 1} 次递过去的`}>
      {turns.length === 1 && turn.request && <p>只叫了她一次。递过去的是这些，从上往下。</p>}
      {turn.request ? <>
        {!turn.summary && parts?.(turn.callId)}
        {tools.length > 0 && <LazyDetails className="request-tools" title={`随消息一起递过去的工具目录（${tools.length} 项）`}>{() => <SentTools tools={tools} />}</LazyDetails>}
        <BlockList key={turn.callId} messages={turn.request.messages} rules={rules} chat={chat} label="递过去的一段一段" />
      </> : <p>{turns.length === 1 && '只叫了她一次。'}这次调用记下了，但递给她的消息没有存进会话。</p>}
    </section>}
    {dev && <LazyDetails title="开发信息">{() => <><p>运行 {runId} · 会话版本 {archive.history.revision}</p><ol>{turns.map(item => <li key={item.callId}>{item.callId}</li>)}</ol>
      {turn?.request && <JsonInspector value={turn.request} label="这一次的请求" />}
      {groups.map(group => <LazyDetails key={group.messageGroupId} title={group.kind === 'toolBatch' ? '完整工具组' : '完整回答'}>{() => <JsonInspector value={group} label="完整历史组协议" />}</LazyDetails>)}
      {report && <LazyDetails title={`实际 Run · ${report.status}`}>{() => <JsonInspector value={report} label="实际 Run 协议" />}</LazyDetails>}</>}</LazyDetails>}
  </CenterDialog>;
}
