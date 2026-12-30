import { useState } from 'react';
import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
import { reasoningText } from '@agent-learning/contracts';
import type { ExecutionEvidence } from '@agent-learning/contracts';
import { MarkdownText } from '../../components/ModelReply';
import { Reasoning } from '../../components/Reasoning';
import { UsageLine } from '../../context/ContextView';
import type { CanvasRunView } from '../../workspace/canvas-api';
import { isMessages, MessageList, savedToolResults, toolResults, ToolResults } from '../../workspace/component-details/learner-views';
import { StructuredValue } from '../../workspace/component-details/StructuredValue';
import { BeforeAfter } from '../guide/BeforeAfter';
import { AnswerCards, answerCards } from './AnswerCards';
import { GuestLetterText } from './GuestLetterText';
import '../guide/task-done.css';

const noCalls: ExecutionEvidence['modelCalls'] = [];
type Compare = { before: string; after: string; was: string | null; missing: string; empty?: string; /** 两栏下面照抄资料里的一句，看哪边和它对得上。 */ source?: { title: string; quote: string } };

/** 这段回信里带着 JSON（登记单、资料卡）。整段是、前后多了字、包在 ``` 里、写坏了的都算。 */
export function carriesJson(text: string): boolean {
  if (/^\s*(?:\{|\[\s*[{"]|```json)/im.test(text)) return true;
  try { const value: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); return typeof value === 'object' && value !== null; } catch { return false; }
}
/** 回信的字：按格式显示，不露出星号。资料卡读得出来就画成卡片。别的带 JSON 的照原样：多一个字、多一个 ``` 程序都读不了，学习者得看得见。原文在“看模型收到了什么”里。 */
function ReplyText({ text }: { text: string }) {
  const cards = answerCards(text);
  return cards ? <AnswerCards cards={cards} source={text} /> : carriesJson(text) ? <pre>{text}</pre> : <MarkdownText text={text} />;
}

/**
 * 这次运行有没有东西交到出口。每跑完一个组件，它的输出就先写进 outputs（packages/runtime/src/runtime.ts），
 * 所以没跑完、半路停下或出错时，里面是别的组件的输出，头一样就是客人自己的信。实际输出写的那一项叫 result，有它才算到了出口。
 */
function delivered(run: CanvasRunView): boolean {
  const outputs = run.report?.outputs;
  return Boolean(outputs) && (!['failed', 'cancelled', 'interrupted'].includes(run.status) || 'result' in outputs!);
}

/** 导入那次取回的资料收成一行时写的话：取回了哪几份。 */
function foldedFetch(before: string, was: string): string {
  const titles = [...new Set([...was.matchAll(/"title":\s*"((?:[^"\\]|\\.)*)",\s*"textContent"/g)].flatMap(([, title]) => { try { return [`《${JSON.parse(`"${title}"`) as string}》`]; } catch { return []; } }))];
  return `${before}：${titles.length > 1 ? `取回${titles.join('')}` : titles.length ? `只取回${titles[0]}一份` : '没取回资料'}`;
}

function onlyOutput(run: CanvasRunView | null): unknown {
  const values = Object.values(run?.report?.outputs ?? {});
  return values.length === 1 ? values[0] : undefined;
}

/** 第三关可能先拿到请求，接上工具才拿到原文。出口的实际内容优先于模型最后一次说的话。 */
export function letterOutcome(run: CanvasRunView | null, calls?: ExecutionEvidence['modelCalls']) {
  const output = onlyOutput(run), results = toolResults(output);
  if (results) return results.every(result => result.status === 'success')
    ? { title: '工具取回的资料', status: '已取回资料' }
    : { title: '工具执行结果', status: '有资料没取到' };
  if (calls?.at(-1)?.response.message.tool_calls?.length) return { title: '这次的工具请求', status: '已提出工具请求' };
  return typeof output === 'string' && output.trim()
    ? { title: '这次的回信', status: '回信到了' }
    : { title: '这次的结果', status: '运行完成' };
}

/** 回信本身：有前后对照就两次并排放，没有就只放这一次的回信。右边的运行结果、“放大看”和任务完成页都用它。
 * narrow：右边那一栏窄，两次上下排。之前是取回的一长篇原文时，这一次的放上面，原文收成一行（第四轮走查第 4 条）。 */
export function LetterReply(p: { run: CanvasRunView; model: string | null; modelCalls?: ExecutionEvidence['modelCalls'] | undefined; compare?: Compare | undefined; narrow?: boolean }) {
  const outputs = p.run.report?.outputs, only = onlyOutput(p.run);
  const answer = typeof only === 'string' ? only : null, fetched = toolResults(only);
  const reasoning = <Reasoning text={reasoningText(p.modelCalls?.at(-1)?.response.message ?? {})} />;
  const content = answer !== null ? <ReplyText text={answer || p.compare?.empty || '（空）'} /> : fetched ? <ToolResults key={p.run.runId} results={fetched} /> : isMessages(only) ? <MessageList messages={only} /> : null;
  const rest = <StructuredValue key={p.run.runId} value={outputs ?? {}} label="收到的结果" expanded />;
  if (p.compare) {
    // 取回来的原文不是模型写的，不标模型。
    const { was } = p.compare, earlier = was === null ? null : savedToolResults(was);
    return <>{reasoning}<BeforeAfter
      before={{ label: p.compare.before, content: was === null ? null : earlier ?? <ReplyText text={was || '（空）'} />, missing: p.compare.missing, folded: p.narrow && was !== null && earlier ? foldedFetch(p.compare.before, was) : undefined }}
      after={{ label: `${p.compare.after}${!fetched && p.model ? `（${p.model}）` : ''}`, content: content ?? rest }} />
      {p.compare.source && <p className="compare-source">《{p.compare.source.title}》里写着：<q>{p.compare.source.quote}</q></p>}</>;
  }
  if (content === null) return rest;
  return <div className="letter-answer"><small>{answer !== null ? `回信 · 模型的回复${p.model ? `（${p.model}）` : ''}` : fetched ? '工具取回的资料' : '收到的消息'}</small>{answer !== null && reasoning}{content}</div>;
}

/** 第四关试跑时，先看两次更新，再去读出口的原文。用这次实际写入的条数，不能从画布上放了几张推断。 */
function RoundLog({ run, record }: { run: CanvasRunView; record: ExecutionEvidence | null }) {
  if (!record || record.runId !== run.runId || run.method.levelId !== 'build-loop') return null;
  const { nodes, edges } = run.method.canonicalSolution;
  if (nodes.some(node => node.kind === 'history.loop')) return null;
  const writes = new Set(nodes.filter(node => node.kind === 'round.append').map(node => node.id));
  const rows = record.activations.flatMap(item => {
    const count = item.outputs?.count;
    if (!writes.has(item.nodeId) || typeof count !== 'number') return [];
    const source = edges.find(edge => edge.to.nodeId === item.nodeId && edge.to.port === 'content')?.from;
    const requests = record.modelCalls[0]?.response.message.tool_calls;
    const results = toolResults(item.inputs.content);
    const titles = results?.flatMap(result => {
      const data = result.value;
      return data && typeof data === 'object' && 'title' in data && typeof data.title === 'string' ? [`《${data.title}》`] : [];
    });
    const text = source?.port === 'response'
      ? requests?.length ? `模型的工具请求 · ${requests.map(request => request.function.name).join('、')}` : '模型的回复'
      : !results ? '没有工具结果' : results.some(result => result.status !== 'success') ? '工具结果 · 有资料没取到' : `工具结果${titles?.join('、') ?? ''}`;
    return [{ id: item.activationId, count, text }];
  });
  if (!rows.length) return null;
  return <section className="round-log" aria-label="本轮新增上下文">
    <strong>本轮新增上下文 · {rows.at(-1)!.count} 条</strong>
    <ol>{rows.map(row => <li key={row.id}>{row.text}</li>)}</ol>
    <p>模型调用了 {record.modelCalls.length} 次</p>
  </section>;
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
  record?: ExecutionEvidence | null;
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
  // 没跑完不放回信，只说正在等。
  const run = p.run, waiting = p.running || run?.status === 'queued' || run?.status === 'running';
  const answered = run && !waiting && delivered(run) ? { run, model: p.model, modelCalls: p.modelCalls, compare: p.compare } : null;
  const log = answered && <RoundLog run={answered.run} record={p.record ?? null} />;
  const asked = <GuestLetterText label={p.label} text={p.letter} format={p.format} />;
  if (big && !answered) setBig(false);
  return <div className="letter-results">
    {answered ? <>
      {asked}
      {log}
      <LetterReply {...answered} narrow />
      <UsageLine calls={p.modelCalls ?? noCalls} />
      {p.explainTokens && <p className="letter-asked">token 是模型算长度的单位，大约一两个汉字算 1 个。话费就按它算。</p>}
      <div className="letter-actions"><button type="button" onClick={() => setBig(true)}>放大看</button><button type="button" onClick={p.inspectModel}>看模型收到了什么</button></div>
    </> : <>{p.arrived && <section className="letter-arrived" aria-label="新来的信"><strong>已换成新来的信</strong><GuestLetterText text={p.letter} format={p.format} /></section>}<div className="ui-empty"><strong>{waiting ? '正在等回信' : '还没有回信'}</strong><span>{waiting ? '回答到了就显示在这里。' : p.run ? '这次运行没有得到回答。' : '点“运行”后，这里会显示模型的回答。'}</span></div></>}
    {big && answered && <CenterDialog icon="mail" className="letter-big" kicker="运行结果" title={letterOutcome(answered.run, p.modelCalls).title} close={() => setBig(false)}>
      <div className="letter-results">{asked}{log}<LetterReply {...answered} /></div>
    </CenterDialog>}
    {p.children}
  </div>;
}
