import type { ReactNode } from 'react';
import { reasoningText } from '@agent-learning/contracts';
import type { ExecutionEvidence } from '@agent-learning/contracts';
import { Reasoning } from '../../components/Reasoning';
import { UsageLine } from '../../context/ContextView';
import type { CanvasRunView } from '../../workspace/canvas-api';
import { StructuredValue } from '../../workspace/component-details/StructuredValue';
import { BeforeAfter } from '../guide/BeforeAfter';

const noCalls: ExecutionEvidence['modelCalls'] = [];
/** 跟着任务走的关卡用的运行结果：回信放最大，来信只是提一句。真实的回信只标模型，不标员工。 */
export function LetterResults(p: {
  run: CanvasRunView | null;
  /** 这次运行回的是哪封信，前面写“来信”还是“你的信”。 */
  label: string; letter: string;
  /** 这次运行用的模型名称。 */
  model: string | null;
  modelCalls?: ExecutionEvidence['modelCalls'];
  running: boolean;
  /** 讲不讲 token 是什么。讲到它的那个任务才写。 */
  explainTokens: boolean;
  inspectModel(): void;
  /** 前后对照：这封信先前跑过的那次（was，没跑过是 null）和这一次并排放。 */
  compare?: { before: string; after: string; was: string | null; missing: string; empty?: string };
  children: ReactNode;
}) {
  const outputs = p.run?.report?.outputs, entries = outputs && typeof outputs === 'object' ? Object.entries(outputs) : [];
  const answer = entries.length === 1 && typeof entries[0]![1] === 'string' ? entries[0]![1] as string : null;
  return <div className="letter-results">
    {p.run && outputs ? <>
      <p className="letter-asked">{p.label}：{p.letter}</p>
      {p.compare ? <><Reasoning text={reasoningText(p.modelCalls?.at(-1)?.response.message ?? {})} /><BeforeAfter
        before={{ label: p.compare.before, content: p.compare.was === null ? null : <pre>{p.compare.was || '（空）'}</pre>, missing: p.compare.missing }}
        after={{ label: `${p.compare.after}${p.model ? `（${p.model}）` : ''}`, content: answer !== null ? <pre>{answer || p.compare.empty || '（空）'}</pre> : <StructuredValue key={p.run.runId} value={outputs} label="收到的结果" expanded /> }} /></>
      : answer !== null ? <div className="letter-answer"><small>回信 · 模型的回复{p.model && `（${p.model}）`}</small><Reasoning text={reasoningText(p.modelCalls?.at(-1)?.response.message ?? {})} /><pre>{answer || '（空）'}</pre></div> : <StructuredValue key={p.run.runId} value={outputs} label="收到的结果" expanded />}
      <UsageLine calls={p.modelCalls ?? noCalls} />
      {p.explainTokens && <p className="letter-asked">token 是模型算长度的单位，大约一两个汉字算 1 个。话费就按它算。</p>}
      <button type="button" onClick={p.inspectModel}>看模型收到了什么</button>
    </> : <div className="ui-empty"><strong>{p.running ? '正在等回信' : '还没有回信'}</strong><span>{p.running ? '回答到了就显示在这里。' : p.run ? '这次运行没有得到回答。' : '点“运行”后，这里会显示模型的回答。'}</span></div>}
    {p.children}
  </div>;
}
