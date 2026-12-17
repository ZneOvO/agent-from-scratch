// “会话”里的上下文：教学窗口、现在用了多少、压缩、撤销、试两种设置。只有开了教学窗口的关卡才有。
// 数字和“下次会不会自动压缩”都来自 controller.contextStatus()，和运行时用的是同一套规则。
import { useMemo, useState } from 'react';
import type { CompactionRecord, SessionArchive } from '@agent-learning/contracts';
import { applyCompaction, CONTEXT_BOUNDS, ModelRequestSchema, reasoningText } from '@agent-learning/contracts';
import { compactionOptionsOf } from '../../../../../packages/authoring/src';
import type { CompactionOptions } from '../../../../../packages/authoring/src';
import { ContextView } from '../../context/ContextView';
import type { ContextCall } from '../../context/ContextView';
import { formatTokens, withoutReasoning } from '../../context/context-usage';
import type { CompactionAttempt, SessionContextStatus } from '../../local-backend/context-status';
import { HelpTip } from '../../ui/HelpTip';
import type { ContextLesson } from './page';
import './context-panel.css';

/** “现在”：下次运行会带上的内容。系统提示和工具定义沿用最近一次调用的。 */
function currentContext(archive: SessionArchive, status: SessionContextStatus): ContextCall {
  return { id: 'now', label: '现在：下次运行会带上这些，还没算新任务', read() {
    const last = archive.evidence.filter(item => item.envelope.payload.kind === 'request').map(item => ModelRequestSchema.safeParse(item.content.request)).findLast(item => item.success)?.data;
    const messages = [...last?.messages.filter(message => message.role === 'system') ?? [], ...status.messages];
    // 上一次的真实用量量的就是现在这份上下文时才用它；刚压缩完就只能估。
    // 已用量存下来时就去掉了思考，这里只把消息里的思考去掉，不能再减一遍。
    const plain = withoutReasoning({ request: { messages, tools: last?.tools ?? [] }, usage: null, firstRequest: { messages } });
    return { ...plain, usage: status.usedTokens === null ? null : { inputTokens: status.usedTokens, outputTokens: null, totalTokens: null }, lastSent: last ?? null };
  } };
}
interface Props {
  archive: SessionArchive; calls: readonly ContextCall[]; status: SessionContextStatus; attempt: CompactionAttempt | undefined; lesson: ContextLesson; round: number;
  /** 正在运行、正在保存、看教学时都不能动。 */
  disabled: boolean;
  onCompact(): void; onUndo(): void; onTry(options: CompactionOptions): void; onChoose(record: CompactionRecord): void;
  /** 前后翻了一次。 */
  onMove?(): void;
}
export function ContextPanel({ archive, calls, status, attempt, lesson, round, disabled, onCompact, onUndo, onTry, onChoose, onMove }: Props) {
  const now = useMemo(() => currentContext(archive, status), [archive, status]), all = useMemo(() => [...calls.map(call => ({ ...call, read: () => { const content = call.read(); return content && withoutReasoning(content); } })), now], [calls, now]);
  const thinks = useMemo(() => archive.history.messages.some(message => message.role === 'assistant' && reasoningText(message) !== ''), [archive]);
  const { compaction, usedTokens, windowTokens, threshold, remainingTokens, willCompact } = status;
  const here = attempt?.sessionId === archive.session.agentSessionId ? attempt : undefined, empty = archive.history.groups.length === 0;
  if (empty && calls.length === 0) return null;
  return <ContextView calls={all} window={{ tokens: windowTokens, threshold }} {...(onMove ? { onMove } : {})}>
    {usedTokens !== null && usedTokens > windowTokens && <p className="context-next" data-tone="danger">放不下了：再接着运行，还会超出教学窗口停下来。先压缩。</p>}
    {thinks && <p className="context-note">模型的思考不算在教学窗口里，这里没有列出来。</p>}
    {threshold && <p className="context-next">下次运行：{willCompact ? <><strong>会先自动压缩</strong>（上次用了 {formatTokens(usedTokens!)} token，超过 {formatTokens(threshold.tokens)}）</> : <><strong>不会自动压缩</strong>{remainingTokens !== null ? `（离阈值还差 ${formatTokens(remainingTokens)} token）` : '（刚压缩过，还没有新的用量）'}</>}</p>}
    {round >= lesson.compactFromRound && <div className="context-actions">
      <button className="primary" disabled={disabled || empty} onClick={onCompact}>压缩</button>
      <button disabled={disabled || !status.canUndo} onClick={onUndo}>撤销这次压缩</button>
      <HelpTip topic="contextCompact" />
    </div>}
    {here?.status === 'running' && <p role="status">{here.trigger === 'trial' ? '正在试写摘要…' : '正在写摘要…'}</p>}
    {here?.status === 'failed' && <p role="alert">{here.reason?.message ?? '摘要没写成。'}上下文没有变，可以再试一次。</p>}
    {compaction && <section className="context-summary" aria-label="现在用的摘要"><p>已整理：约 {formatTokens(compaction.estimatedTokens.before)} → 约 {formatTokens(compaction.estimatedTokens.after)} token。原文还在会话里。</p><SummaryText record={compaction} /></section>}
    {round >= lesson.compareRound && <CompareTrials archive={archive} status={status} lesson={lesson} disabled={disabled || empty} open={round === lesson.compareRound} onTry={onTry} onChoose={onChoose} />}
  </ContextView>;
}
function SummaryText({ record }: { record: CompactionRecord }) {
  return <details><summary>看摘要</summary>{record.userMessages.length > 0 && <><small>留下的用户原话，{record.userMessages.length} 条</small>{record.userMessages.map((text, index) => <pre key={index} className="detail-text">{text}</pre>)}</>}<small>模型写的摘要</small><pre className="detail-text">{record.summary}</pre></details>;
}

const sameOptions = (a: CompactionOptions, b: CompactionOptions) => a.instructions === b.instructions && a.keepRecentTokens === b.keepRecentTokens && a.keepUserMessages === b.keepUserMessages;
/** 同一段历史，用两种设置各整理一次，并排看大小和丢了什么。 */
function CompareTrials({ archive, status, lesson, disabled, open, onTry, onChoose }: { archive: SessionArchive; status: SessionContextStatus; lesson: ContextLesson; disabled: boolean; open: boolean; onTry(options: CompactionOptions): void; onChoose(record: CompactionRecord): void }) {
  const [options, setOptions] = useState(() => lesson.trials.map(trial => ({ ...trial.options })));
  const change = (index: number, patch: Partial<CompactionOptions>) => setOptions(previous => previous.map((item, i) => i === index ? { ...item, ...patch } : item));
  return <details className="context-compare" open={open}><summary>试两种设置</summary>
    {status.compaction && status.compaction.trigger !== 'trial' && <p>现在的上下文已经整理过。先点“撤销这次压缩”，让两种设置整理同一段对话。</p>}
    <p>各试一次，比一比大小，再看站长的要求还在不在。试的结果不影响现在的上下文。</p>
    <div className="context-trials">{lesson.trials.map((trial, index) => {
      const value = options[index]!, record = status.trials.findLast(item => sameOptions(compactionOptionsOf(item), value)), chosen = !!record && status.compaction?.compactionId === record.compactionId;
      return <section key={trial.title} aria-label={trial.title} data-chosen={chosen}>
        <h4>{trial.title}</h4>
        <CompactionFields value={value} disabled={disabled} name={trial.title} onChange={patch => change(index, patch)} />
        <button disabled={disabled} onClick={() => onTry(value)}>{record ? '再试一次' : '试一次'}</button>
        {record && <div className="context-trial-result">
          <p><strong>约 {formatTokens(record.estimatedTokens.after)} token</strong>（整理前约 {formatTokens(record.estimatedTokens.before)}）</p>
          <ul>{lesson.checklist(applyCompaction(archive.history.groups, record).messages).map(item => <li key={item.label} data-kept={item.kept}><span aria-hidden="true">{item.kept ? '✓' : '✗'}</span> {item.label}{!item.kept && '（丢了）'}</li>)}</ul>
          <SummaryText record={record} />
          <button className={chosen ? '' : 'primary'} disabled={disabled || chosen} onClick={() => onChoose(record)}>{chosen ? '正在用这份' : '用这份'}</button>
        </div>}
      </section>;
    })}</div>
  </details>;
}

/** 压缩的三项设置。“接线”页和“试两种设置”共用。 */
export function CompactionFields({ value, disabled, name, onChange }: { value: CompactionOptions; disabled: boolean; /** 同一页里有几组时，用来区分无障碍名称。 */ name?: string; onChange(patch: Partial<CompactionOptions>): void }) {
  const label = (text: string) => name ? `${name}：${text}` : text, most = CONTEXT_BOUNDS.maxKeepRecentTokens;
  return <div className="compaction-fields">
    <label className="field"><span>压缩要求<HelpTip topic="compactionInstructions" /></span><textarea aria-label={label('压缩要求')} rows={4} maxLength={2000} disabled={disabled} value={value.instructions} onChange={event => onChange({ instructions: event.target.value })} /></label>
    <label className="field"><span>保留最近多少 token<HelpTip topic="keepRecent" /></span><input type="number" aria-label={label('保留最近多少 token')} min={0} max={most} step={100} disabled={disabled} value={value.keepRecentTokens} onChange={event => { const next = Math.round(Number(event.target.value)); if (Number.isFinite(next)) onChange({ keepRecentTokens: Math.min(most, Math.max(0, next)) }); }} /></label>
    <label className="compaction-check"><input type="checkbox" aria-label={label('保留用户原话')} disabled={disabled} checked={value.keepUserMessages} onChange={event => onChange({ keepUserMessages: event.target.checked })} />保留用户原话<HelpTip topic="keepUserMessages" /></label>
  </div>;
}
/** “接线”页里的压缩设置和阈值。改了就写进方案。 */
export function CompactionSettingsForm({ options, threshold, disabled, onSave }: { options: CompactionOptions; threshold: number | null; disabled: boolean; onSave(options: CompactionOptions, threshold: number | null): void }) {
  // 先改在这里，点“保存设置”才写进方案：每次写方案都会锁住页面一下，边打字边写会打断输入。
  const [value, setValue] = useState(options), [percent, setPercent] = useState(threshold);
  const dirty = !sameOptions(value, options) || percent !== threshold;
  const steps = Array.from({ length: (CONTEXT_BOUNDS.maxThresholdPercent - CONTEXT_BOUNDS.minThresholdPercent) / 5 + 1 }, (_, index) => CONTEXT_BOUNDS.minThresholdPercent + index * 5);
  return <section className="session-detail" aria-label="压缩设置"><h3>压缩设置</h3>
    <CompactionFields value={value} disabled={disabled} onChange={patch => setValue(previous => ({ ...previous, ...patch }))} />
    {percent !== null && <label className="field"><span>自动压缩阈值<HelpTip topic="compactionThreshold" /></span><select aria-label="自动压缩阈值" disabled={disabled} value={percent} onChange={event => setPercent(Number(event.target.value))}>{[...new Set([...steps, percent])].sort((a, b) => a - b).map(percent => <option key={percent} value={percent}>教学窗口的 {percent}%</option>)}</select></label>}
    <button disabled={disabled || !dirty} onClick={() => onSave(value, percent)}>保存设置</button>{dirty && <small> 改了还没保存。</small>}
  </section>;
}
