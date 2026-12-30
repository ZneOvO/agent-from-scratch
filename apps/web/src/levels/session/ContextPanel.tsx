// 会话页右边的上下文：教学窗口、现在用了多少、压缩、撤销、试两种设置。只有开了教学窗口的关卡才有。
// 数字和“下一次叫她之前会不会先压缩”都来自 controller.contextStatus()，和运行时用的是同一套规则。
// “最近一次运行，每次递给她多少”照存下的运行记录列：每次叫模型用了多少、半路在哪里压缩过。
import { useMemo } from 'react';
import type { CompactionRecord, SessionArchive } from '@agent-learning/contracts';
import { applyCompaction, CONTEXT_BOUNDS, reasoningText } from '@agent-learning/contracts';
import type { CompactionOptions } from '../../../../../packages/authoring/src';
import { ContextView } from '../../context/ContextView';
import type { ContextCall } from '../../context/ContextView';
import { formatTokens, withoutReasoning } from '../../context/context-usage';
import { useDemo } from '../../demo/entry';
import type { CompactionAttempt, SessionContextStatus } from '../../local-backend/context-status';
import { CenterDialog } from '../../ui/CenterDialog';
import { HelpTip } from '../../ui/HelpTip';
import type { CompactionBlock } from './level-06/compaction-ready';
import { contentNow } from './level-06/content-now';
import type { AskLine, TurnAsk } from './help-asks';
import type { ContextLesson } from './page';
import type { TrialColumn } from './trial-columns';
import { lastSteppedRun, runSteps } from './run-steps';
import { NO_INSTRUCTIONS } from './context-problems';
import './context-panel.css';

/** “现在”：下次运行会带上的内容。 */
const currentContext = (archive: SessionArchive, status: SessionContextStatus): ContextCall => ({ id: 'now', label: '现在：下次运行会带上这些，还没算新任务', read: () => contentNow(archive, status) });
/** 右边的上下文还是空的时候。正在跑的，不说“还没叫过她”。 */
export const NoContext = ({ running }: { running: boolean }) => <p className="session-side-empty">{running ? '跑完，这里就写着她手里有什么、各占多少。' : '还没叫过她。跑一次，这里就写着她手里有什么、各占多少。'}</p>;
/** 还压不了的时候，按钮灰着，这一句说清先做什么。点“接线页”就过去。 */
const Unready = ({ block, onWiring }: { block: CompactionBlock; onWiring?: (() => void) | undefined }) => <p className="context-note">{block === 'summary' ? '先把压缩接好' : '先把接线改好'}，在<button type="button" className="chat-link" onClick={onWiring}>接线页</button>。</p>;
interface Props {
  archive: SessionArchive; calls: readonly ContextCall[]; status: SessionContextStatus; attempt: CompactionAttempt | undefined; lesson: ContextLesson; round: number;
  /** 这个会话里最近开始的是哪一次运行，单独的压缩也算。 */
  run?: string | null;
  /** 正在运行、正在保存、看教学时都不能动。 */
  disabled: boolean;
  /** 她正在这个会话里跑。 */
  running?: boolean;
  /** 现在压不了的原因（./level-06/compaction-ready.ts）。能压缩是 null。 */
  unready?: CompactionBlock | null;
  /** 去接线页接。 */
  onWiring?(): void;
  onCompact(): void; onUndo(): void;
  /** 打开“试两种设置”。 */
  onTrials(): void;
  /** 前后翻了一次。 */
  onMove?(): void;
  /** 演示里“帮我做这一步”替他翻时，说一声翻到哪。 */
  turnAsks?: AskLine<TurnAsk>;
}
export function ContextPanel({ archive, calls, status, attempt, lesson, round, run = null, disabled, running = false, unready = null, onWiring, onCompact, onUndo, onTrials, onMove, turnAsks }: Props) {
  const now = useMemo(() => currentContext(archive, status), [archive, status]), all = useMemo(() => [...calls.map(call => ({ ...call, read: () => { const content = call.read(); return content && withoutReasoning(content); } })), now], [calls, now]);
  const thinks = useMemo(() => archive.history.messages.some(message => message.role === 'assistant' && reasoningText(message) !== ''), [archive]);
  const { compaction, usedTokens, windowTokens, threshold, remainingTokens, willCompact } = status;
  const steps = useMemo(() => { const runId = lastSteppedRun(archive); return runId ? runSteps(archive, runId, windowTokens) : []; }, [archive, windowTokens]), sentence = steps.length ? lesson.runSentence?.(archive, steps) ?? null : null;
  const about = status.estimated ? '约 ' : '', demo = Boolean(useDemo()?.active);
  const here = attempt?.sessionId === archive.session.agentSessionId ? attempt : undefined, empty = archive.history.groups.length === 0;
  // 超出窗口时提示里只有输入。只在当前用量仍是这一回时，解释没存下的回复为什么也占了用量。
  const last = steps.at(-1);
  const stoppedInput = last?.kind === 'call' && last.over && last.callId === status.lastUsage?.callId ? last.tokens : null;
  if (empty && calls.length === 0) return <NoContext running={running} />;
  const taught = round >= lesson.compactFromRound, block = taught ? unready : null;
  const actions = <>{taught && <div className="context-actions">
      <button className="primary" disabled={disabled || empty || !!block} onClick={onCompact}>压缩</button>
      <button disabled={disabled || !status.canUndo} onClick={onUndo}>撤销</button>
      {round >= lesson.compareRound && <button type="button" data-look-open="trials" onClick={onTrials}>试两种设置</button>}
      <HelpTip topic="contextCompact" />
    </div>}
    {block && <Unready block={block} onWiring={onWiring} />}
    {here?.status === 'running' && <p role="status">{here.trigger === 'trial' ? '正在试写摘要…' : '正在写摘要…'}</p>}
    {here?.status === 'failed' && <p role="alert">{here.reason?.message ?? '摘要没写成。'}上下文没有变，可以再试一次。</p>}</>;
  return <ContextView calls={all} run={run} window={{ tokens: windowTokens, threshold }} actions={actions} {...(onMove ? { onMove } : {})} {...(turnAsks ? { turnAsks } : {})}>
    {usedTokens !== null && usedTokens > windowTokens && <p className="context-next" data-tone="danger">放不下了：再接着运行，还会超出教学窗口停下来。{!taught ? null : block === 'summary' ? '压缩还没接好，先去接。' : block ? '接线还跑不起来，先去改。' : '先压缩。'}</p>}
    {stoppedInput !== null && usedTokens !== null && usedTokens > stoppedInput && <p className="context-note context-stopped-usage">上次输入 {about}{formatTokens(stoppedInput)}，未保存的回复 {about}{formatTokens(usedTokens - stoppedInput)}，共用 {about}{formatTokens(usedTokens)} token。</p>}
    {thinks && <p className="context-note">模型的思考不算在教学窗口里，这里没有列出来。</p>}
    {threshold && <p className="context-next">用到 {formatTokens(threshold.tokens)} token（窗口的 {threshold.percent}%）就先压缩，这条线叫阈值。{willCompact ? <>下一次叫她之前，<strong>会先压缩</strong>（上次用了{about || ' '}{formatTokens(usedTokens!)} token，超过阈值 {formatTokens(threshold.tokens)}）</> : remainingTokens !== null ? <><strong>还差{about || ' '}{formatTokens(remainingTokens)} token 到阈值</strong>，下一次叫她之前不用压缩。</> : usedTokens === null ? <>刚压缩过，或者还没叫过她：还没有新的用量，下一次叫她之前不用压缩。</> : <>超过了阈值 {formatTokens(threshold.tokens)}，可是没有旧内容可以压缩：下一次叫她之前不会压缩。</>}</p>}
    {steps.length > 0 && <section className="context-steps" aria-label="最近一次运行，每次递给她多少"><h4>最近一次运行，每次递给她多少<small>单位是 token{demo && '。演示里的数是一个模型的，您的模型会不一样'}</small></h4>
      <ol>{steps.map(step => { const read = step.readUrls.flatMap(url => lesson.readLabel?.(url) ?? []).join(''); return step.kind === 'call'
        ? <li key={step.callId} data-over={step.over}><span>第 {step.number} 次</span><strong>{step.estimated ? '约 ' : ''}{formatTokens(step.tokens)}</strong>{read && <small>读了{read}</small>}{step.over && <small>放不下，停在这里</small>}</li>
        : <li key={step.callId} data-tidy="true">{read && `读了${read}，`}压缩：约 {formatTokens(step.before)} → 约 {formatTokens(step.after)}</li>; })}</ol>
      {sentence && <p>{sentence}</p>}
    </section>}
    {compaction && <section className="context-summary" aria-label="现在用的摘要"><p>已压缩：约 {formatTokens(compaction.estimatedTokens.before)} → 约 {formatTokens(compaction.estimatedTokens.after)} token。这两个数只算对话，系统提示和工具定义不在里面。原文还在会话里。</p><SummaryText record={compaction} /></section>}
  </ContextView>;
}
function SummaryText({ record, recent = [] }: { record: CompactionRecord; recent?: readonly string[] }) {
  return <details>
    <summary>{recent.length ? '看摘要和近期原话' : '看摘要'}</summary>
    {record.userMessages.length > 0 && <><small>从旧内容里留下的用户原话，{record.userMessages.length} 条</small>{record.userMessages.map((text, index) => <pre key={index} className="detail-text">{text}</pre>)}</>}
    <small>模型写的摘要</small><pre className="detail-text">{record.summary}</pre>
    {recent.length > 0 && <><small>近期没压缩的用户原话，{recent.length} 条</small>{recent.map((text, index) => <pre key={index} className="detail-text">{text}</pre>)}</>}
  </details>;
}

export interface TrialsDialogProps {
  archive: SessionArchive; status: SessionContextStatus; attempt: CompactionAttempt | undefined; lesson: ContextLesson; disabled: boolean;
  /** 和面板上一样：还压不了的原因，和去接线页。 */
  unready?: CompactionBlock | null; onWiring?(): void;
  /** 两栏现在的设置和结果。关了窗口也留着，由页面拿着（./trial-columns.ts）。 */
  columns: readonly TrialColumn[]; onChange(index: number, value: CompactionOptions): void;
  onTry(index: number): void; onChoose(record: CompactionRecord): void; close(): void;
}
/** 清单上没留下的一条，后面写什么：交代过、压没了的写“丢了”；清单自己写了说法的，照它的。 */
const goneText = ({ gone = '（丢了）' }: { readonly label: string; readonly gone?: string }) => gone;
/** “试两种设置”的窗口：同一段历史，用两种设置各压缩一次，并排看大小和丢了什么。 */
export function TrialsDialog({ archive, status, attempt: latest, lesson, disabled: locked, unready = null, onWiring, columns, onChange, onTry, onChoose, close }: TrialsDialogProps) {
  const attempt = latest?.sessionId === archive.session.agentSessionId ? latest : undefined, disabled = locked || archive.history.groups.length === 0;
  return <CenterDialog icon="sliders" title="试两种设置" className="session-dialog trials-dialog" close={close}><div className="context-compare" data-look="trials">
    {status.compaction && status.compaction.trigger !== 'trial' && <p>现在的上下文已经压缩过。先点“撤销”，让两种设置压缩同一段对话。</p>}
    <p>各试一次，比一比大小。清单一起核对摘要、用户原话和没压缩的近期内容。点“用这份”才生效。</p>
    {unready && <Unready block={unready} onWiring={onWiring} />}
    {attempt?.trigger === 'trial' && attempt.status === 'running' && <p role="status">正在试写摘要…</p>}
    {attempt?.trigger === 'trial' && attempt.status === 'failed' && <p role="alert">{attempt.reason?.message ?? '摘要没写成。'}可以再试一次。</p>}
    <div className="context-trials">{columns.map(({ title, value, record }, index) => {
      const chosen = !!record && status.compaction?.compactionId === record.compactionId;
      // 清单核对的是整个压缩结果。最近说的话可能没进摘要，也要能在这里核对。
      const preview = record && applyCompaction(archive.history.groups, record);
      const recent = preview?.groups.flatMap(group => group.messages.flatMap(message => message.role === 'user' && message.content ? [message.content] : [])) ?? [];
      return <section key={title} aria-label={title} data-chosen={chosen}>
        <h4>{title}</h4>
        <CompactionFields compact value={value} disabled={disabled} name={title} onChange={patch => onChange(index, { ...value, ...patch })} />
        {!value.instructions.trim() && <p role="alert">{NO_INSTRUCTIONS}</p>}
        <button disabled={disabled || !!unready || !value.instructions.trim()} onClick={() => onTry(index)}>{record ? '再试一次' : '试一次'}</button>
        {record && preview && <div className="context-trial-result">
          <p>对话<strong>约 {formatTokens(record.estimatedTokens.after)} token</strong>（压缩前约 {formatTokens(record.estimatedTokens.before)}）</p>
          <ul>{lesson.checklist(preview.messages, archive).map(item => <li key={item.label} data-kept={item.kept}><span aria-hidden="true">{item.kept ? '✓' : '✗'}</span> {item.label}{!item.kept && goneText(item)}</li>)}</ul>
          <SummaryText record={record} recent={recent} />
          <button className={chosen ? '' : 'primary'} disabled={disabled || chosen} onClick={() => onChoose(record)}>{chosen ? '正在用这份' : '用这份'}</button>
        </div>}
      </section>;
    })}</div>
  </div></CenterDialog>;
}

/** 划分历史的三项设置。双击那张卡和“试两种设置”共用。压缩要求那一格压矮：两组并排时，1080 高不用滚就看得到“用这份”。 */
export function CompactionFields({ value, disabled, name, compact = false, onChange }: { value: CompactionOptions; disabled: boolean; compact?: boolean; /** 同一页里有几组时，用来区分无障碍名称。 */ name?: string; onChange(patch: Partial<CompactionOptions>): void }) {
  const label = (text: string) => name ? `${name}：${text}` : text, most = CONTEXT_BOUNDS.maxKeepRecentTokens;
  return <div className="compaction-fields">
    <label className="field"><span>压缩要求<HelpTip topic="compactionInstructions" /></span><textarea aria-label={label('压缩要求')} rows={compact ? 2 : 5} maxLength={2000} disabled={disabled} value={value.instructions} onChange={event => onChange({ instructions: event.target.value })} /></label>
    <label className="field"><span>近期内容留多少 token<HelpTip topic="keepRecent" /></span><input type="number" aria-label={label('近期内容留多少 token')} min={0} max={most} step={100} disabled={disabled} value={value.keepRecentTokens} onChange={event => { const next = Math.round(Number(event.target.value)); if (Number.isFinite(next)) onChange({ keepRecentTokens: Math.min(most, Math.max(0, next)) }); }} /><small>一份资料大约 1,000。填 0，一段都不留。</small></label>
    <label className="compaction-check"><input type="checkbox" aria-label={label('留下您说过的原话')} disabled={disabled} checked={value.keepUserMessages} onChange={event => onChange({ keepUserMessages: event.target.checked })} />留下您说过的原话<HelpTip topic="keepUserMessages" /></label><small className="compaction-note">这一次交代她的那句，不管勾没勾都留着。</small>
  </div>;
}
const THRESHOLDS = Array.from({ length: (CONTEXT_BOUNDS.maxThresholdPercent - CONTEXT_BOUNDS.minThresholdPercent) / 5 + 1 }, (_, index) => CONTEXT_BOUNDS.minThresholdPercent + index * 5);
/** 检查用量的一项设置。windowTokens 是这一关窗口多大，百分之几合多少 token 直接写出来。 */
export function ThresholdField({ percent, windowTokens, disabled, onChange }: { percent: number; windowTokens: number; disabled: boolean; onChange(percent: number): void }) {
  return <label className="field"><span>阈值：用到多少就压缩<HelpTip topic="compactionThreshold" /></span><select aria-label="阈值：用到多少就压缩" disabled={disabled} value={percent} onChange={event => onChange(Number(event.target.value))}>{[...new Set([...THRESHOLDS, percent])].sort((a, b) => a - b).map(item => <option key={item} value={item}>窗口的 {item}%，{formatTokens(Math.floor(windowTokens * item / 100))} token</option>)}</select><small>窗口一共 {formatTokens(windowTokens)} token。剩下的那段，要放得下再读一份资料。</small></label>;
}
