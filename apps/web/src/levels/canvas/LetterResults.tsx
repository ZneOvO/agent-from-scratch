import { useState } from 'react';
import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
import { reasoningText } from '@agent-learning/contracts';
import type { ExecutionEvidence } from '@agent-learning/contracts';
import { MarkdownText } from '../../components/ModelReply';
import { Reasoning } from '../../components/Reasoning';
import { UsageLine } from '../../context/ContextView';
import type { CanvasRunView } from '../../workspace/canvas-api';
import { StructuredValue } from '../../workspace/component-details/StructuredValue';
import { BeforeAfter } from '../guide/BeforeAfter';
import { GuestLetterText } from './GuestLetterText';
import '../guide/task-done.css';

const noCalls: ExecutionEvidence['modelCalls'] = [];
type Compare = { before: string; after: string; was: string | null; missing: string; empty?: string };

/** 这段回信里带着 JSON（登记单、资料卡）。整段是、前后多了字、包在 ``` 里、写坏了的都算。 */
export function carriesJson(text: string): boolean {
  if (/^\s*(?:\{|\[\s*[{"]|```json)/im.test(text)) return true;
  try { const value: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); return typeof value === 'object' && value !== null; } catch { return false; }
}
/** 回信的字：按格式显示，不露出星号。带 JSON 的照原样：多一个字、多一个 ``` 程序都读不了，学习者得看得见。原文在“看模型收到了什么”里。 */
const ReplyText = ({ text }: { text: string }) => carriesJson(text) ? <pre>{text}</pre> : <MarkdownText text={text} />;

/** 回信本身：有前后对照就两次并排放，没有就只放这一次的回信。右边的运行结果、“放大看”和任务完成页都用它。 */
export function LetterReply(p: { run: CanvasRunView; model: string | null; modelCalls?: ExecutionEvidence['modelCalls'] | undefined; compare?: Compare | undefined }) {
  const outputs = p.run.report?.outputs, entries = outputs && typeof outputs === 'object' ? Object.entries(outputs) : [];
  const answer = entries.length === 1 && typeof entries[0]![1] === 'string' ? entries[0]![1] as string : null;
  const reasoning = <Reasoning text={reasoningText(p.modelCalls?.at(-1)?.response.message ?? {})} />;
  if (p.compare) return <>{reasoning}<BeforeAfter
    before={{ label: p.compare.before, content: p.compare.was === null ? null : <ReplyText text={p.compare.was || '（空）'} />, missing: p.compare.missing }}
    after={{ label: `${p.compare.after}${p.model ? `（${p.model}）` : ''}`, content: answer !== null ? <ReplyText text={answer || p.compare.empty || '（空）'} /> : <StructuredValue key={p.run.runId} value={outputs ?? {}} label="收到的结果" expanded /> }} /></>;
  return answer !== null ? <div className="letter-answer"><small>回信 · 模型的回复{p.model && `（${p.model}）`}</small>{reasoning}<ReplyText text={answer || '（空）'} /></div> : <StructuredValue key={p.run.runId} value={outputs ?? {}} label="收到的结果" expanded />;
}

/** 跟着任务走的关卡用的运行结果：回信放最大，来信只是提一句。真实的回信只标模型，不标员工。 */
export function LetterResults(p: {
  run: CanvasRunView | null;
  /** 这次运行回的是哪封信，前面写“来信”还是“您的信”。 */
  label: string; letter: string;
  /** 信开头那段格式要求，折起来显示。没有就不写。 */
  format?: string | undefined;
  /** 这次运行用的模型名称。 */
  model: string | null;
  modelCalls?: ExecutionEvidence['modelCalls'];
  running: boolean;
  /** 这封信刚换上来，还没跑：没有回信的地方先摆出它。 */
  arrived?: boolean;
  /** 讲不讲 token 是什么。讲到它的那个任务才写。 */
  explainTokens: boolean;
  inspectModel(): void;
  /** 前后对照：这封信先前跑过的那次（was，没跑过是 null）和这一次并排放。 */
  compare?: Compare;
  children: ReactNode;
}) {
  // 右边一栏窄，回信和对照能放到屏幕中间看（访谈记录意见 6）。
  const [big, setBig] = useState(false);
  const run = p.run, outputs = run?.report?.outputs;
  const reply = run && outputs ? <LetterReply run={run} model={p.model} modelCalls={p.modelCalls} compare={p.compare} /> : null;
  const asked = <GuestLetterText label={p.label} text={p.letter} format={p.format} />;
  return <div className="letter-results">
    {reply ? <>
      {asked}
      {reply}
      <UsageLine calls={p.modelCalls ?? noCalls} />
      {p.explainTokens && <p className="letter-asked">token 是模型算长度的单位，大约一两个汉字算 1 个。话费就按它算。</p>}
      <div className="letter-actions"><button type="button" onClick={() => setBig(true)}>放大看</button><button type="button" onClick={p.inspectModel}>看模型收到了什么</button></div>
    </> : <>{p.arrived && <section className="letter-arrived" aria-label="新来的信"><strong>已换成新来的信</strong><GuestLetterText text={p.letter} format={p.format} /></section>}<div className="ui-empty"><strong>{p.running ? '正在等回信' : '还没有回信'}</strong><span>{p.running ? '回答到了就显示在这里。' : p.run ? '这次运行没有得到回答。' : '点“运行”后，这里会显示模型的回答。'}</span></div></>}
    {big && reply && <CenterDialog className="letter-big" kicker="运行结果" title="这次的回信" close={() => setBig(false)}>
      <div className="letter-results">{asked}{reply}</div>
    </CenterDialog>}
    {p.children}
  </div>;
}
