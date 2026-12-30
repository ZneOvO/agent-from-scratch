import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { CanvasEndpoint } from '@agent-learning/contracts';
import { MODULES, moduleOfCard, modulePort } from '../../../../../packages/levels/src/modules';
import { moduleHolding, moduleWires } from '../../../../../packages/levels/src/module-wires';
import type { CanvasDocument } from '../../editor/sharedcanvas/state';
import { componentTitle, portName } from '../../editor/sharedcanvas/visual-model';
import { selfWires, selfWireText } from '../../levels/guide/self-wire';
import { cardNamer } from '../../levels/session/card-names';
import { Reasoning } from '../../components/Reasoning';
import { bringIntoView } from '../../ui/Coach';
import { StructuredValue } from './StructuredValue';
import { isPrivateDetailField } from './run-detail-model';
import type { DetailActivation } from './run-detail-model';
import './fetched-page.css';

/** Plain views of what a learner needs from a component: words and names, never ids or raw JSON.
 * The raw structures stay reachable through the developer-info switch. */
type Loose = Record<string, unknown>;
const object = (value: unknown): Loose => value && typeof value === 'object' && !Array.isArray(value) ? value as Loose : {};
const text = (value: unknown) => typeof value === 'string' ? value : '';
const roleNames: Record<string, string> = { system: '系统提示', user: '用户', assistant: '模型', tool: '工具结果' };

/** 设置、报错里怎么叫一张卡。画布的卡上没有编号，同一种有好几张时说它在哪里，和第五关起的“卡住了”一样；起过名字的，用起的名字。 */
export function nodeName({ graph, editorState }: CanvasDocument, nodeId: string) {
  const node = graph.nodes.find(n => n.id === nodeId);
  return node ? cardNamer(graph, editorState.groups ?? [], editorState.displayNames)(nodeId, node.kind) : '已删除的组件';
}

/** With `onRemove`, each wire gets a “断开” button: overlapping wires are hard to click on the canvas.
 * 列的是画布上看得见的那几段，编号也是画布上的：一头收在模块里的，写那张模块卡；在模块里面看，写输入块、输出块。 */
export function WireList({ document, nodeId, onRemove, disabled }: { document: CanvasDocument; nodeId: string; onRemove?: (edgeId: string) => void; disabled?: boolean }) {
  const groups = document.editorState.groups ?? [], home = moduleHolding(groups, nodeId), { wires, strays } = moduleWires({ graph: document.graph, groups }), drawn = [...wires, ...strays];
  const incoming = drawn.filter(e => e.to.nodeId === nodeId), outgoing = drawn.filter(e => e.from.nodeId === nodeId);
  if (!incoming.length && !outgoing.length) return <p>还没有连线。</p>;
  const kind = (id: string) => document.graph.nodes.find(n => n.id === id)?.kind;
  const own = (port: string) => portName(kind(nodeId), port);
  /** 另一头：在哪张卡的哪个口。没有口可走的那种，说清在哪个模块里面。 */
  const other = ({ nodeId: id, port }: CanvasEndpoint) => {
    const module = moduleOfCard(id), at = module && modulePort(module, port);
    if (at) return `${home !== module ? MODULES[module].name : at.direction === 'input' ? '输入块' : '输出块'}的“${at.name}”`;
    const holder = moduleHolding(groups, id), name = nodeName(document, id); return `${holder && holder !== home && !name.startsWith(`“${MODULES[holder].name}”里的`) ? `${MODULES[holder].name}里面` : ''}${name}的“${portName(kind(id), port)}”`;
  };
  const cut = (id: string, label: string) => onRemove && <button type="button" className="detail-wire-remove" disabled={disabled} aria-label={`断开：${label}`} onClick={() => onRemove(id)}>断开</button>;
  return <ul className="detail-wires">
    {incoming.map(e => { const label = `左边“${own(e.to.port)}”← ${other(e.from)}`; return <li key={e.id}><span>{label}</span>{cut(e.id, label)}</li>; })}
    {outgoing.map(e => { const label = `右边“${own(e.from.port)}”→ ${other(e.to)}`; return <li key={e.id}><span>{label}</span>{cut(e.id, label)}</li>; })}
  </ul>;
}

/** 只在发给模型的消息里标来源。转圈时，最后一封来信后面还可能有工具请求和结果。 */
function letterOrigin(message: Loose, index: number, current: number): string | null {
  if (current < 0) return null;
  if (index > current) {
    if (message.role === 'tool') return '本轮新增 · 工具结果';
    if (message.role === 'assistant' && Array.isArray(message.tool_calls) && message.tool_calls.length) return '本轮新增 · 原始响应';
    return null;
  }
  if (index === current) return '本次来信';
  if (message.role === 'system') return '工牌';
  if (message.role === 'user') return '历史消息 · 来信';
  if (message.role === 'assistant' && !(Array.isArray(message.tool_calls) && message.tool_calls.length)) return '历史消息 · 回信';
  return null;
}
export function MessageList({ messages, empty = '还没有消息。', sent = false }: { messages: unknown; empty?: string; sent?: boolean }) {
  const list = Array.isArray(messages) ? messages.map(object) : [];
  if (!list.length) return <p>{empty}</p>;
  const current = sent ? list.findLastIndex(message => message.role === 'user') : -1;
  return <ol className="detail-messages">{list.map((message, index) => <MessageItem key={index} message={message} origin={letterOrigin(message, index, current)} />)}</ol>;
}
function MessageItem({ message, origin }: { message: Loose; origin: string | null }) {
  const role = text(message.role), calls = Array.isArray(message.tool_calls) ? message.tool_calls.map(object) : [];
  return <li data-role={role}>
    <span className="detail-role">{roleNames[role] ?? role}</span>
    {origin && <span className="detail-origin">{origin}</span>}
    <Reasoning text={text(message.reasoning_content) || text(message.reasoning)} />
    {role === 'tool' ? <ToolMessage message={message} /> : text(message.content) ? <StructuredValue value={text(message.content)} /> : !calls.length && <p className="detail-muted">（没有文字）</p>}
    {calls.map((call, index) => <p key={index} className="detail-tool-request">请求工具 {text(object(call.function).name)}：{argumentsText(object(call.function).arguments)}</p>)}
  </li>;
}
function argumentsText(value: unknown) {
  try { const parsed = object(JSON.parse(text(value))); return text(parsed.url) || JSON.stringify(parsed); } catch { return text(value); }
}

/** 判断组件没有数据输出。按本次实际走的执行出口，沿运行时的连线找下一张卡。 */
export function BranchChoice({ graph, nodeId, exit, inputs }: { graph: CanvasDocument['graph']; nodeId: string; exit: string; inputs: unknown }) {
  const edge = graph.edges.find(line => line.kind === 'control' && line.from.nodeId === nodeId && line.from.port === exit);
  const next = graph.nodes.find(node => node.id === edge?.to.nodeId);
  const message = object(object(object(inputs).toolRequests).message);
  return <section className="detail-conversation">
    <h3>这次走哪条线</h3>
    <p className="detail-notice"><strong>{portName('branch.tools', exit)}{next && ` → ${componentTitle(next.kind)}`}</strong></p>
    <h3>收到的模型回复</h3>
    {message.role ? <MessageList messages={[message]} /> : <PortValues kind="branch.tools" values={inputs} empty="没有收到内容。" />}
  </section>;
}

/** 正文折起来时大约留这么多字，在段落中间不断开。 */
const FOLD_LENGTH = 150;
/** 折起来时先放的那几段。整篇不长，或者剩下没几个字，就不折（null）。 */
function foldedStart(body: string): string | null {
  const kept: string[] = [];
  for (const part of body.split(/\n{2,}/)) { kept.push(part); if (kept.join('').length >= FOLD_LENGTH) break; }
  // 不停在小标题上：标题后面没有正文，看着像缺了一段。
  while (kept.length > 1 && !/[。！？.!?：:；;)）”」』》]$/.test(kept.at(-1)!.trim())) kept.pop();
  const start = kept.join('\n\n'), shown = start.length > FOLD_LENGTH * 3 ? `${start.slice(0, FOLD_LENGTH * 2)}……` : start;
  return body.length - shown.length > 80 ? shown : null;
}
/** 引导让人找的原文。有单独的定位按钮时，点“看全文”仍从头读。 */
export const PassageToFind = createContext<{ text: string; action?: string } | null>(null);
/** 工具取回的网页：标题和正文直接看得到，正文长就折一部分。别的字段收进“技术细节”，默认不展开。 */
function FetchedPage({ title, body, cut = false, details = {} }: { title: string; body: string; /** 存的时候就只留了开头。 */ cut?: boolean; details?: Loose }) {
  const [open, setOpen] = useState(false), [located, setLocated] = useState<string | null>(null);
  const full = cut ? `${body}……` : body, start = foldedStart(full), target = useContext(PassageToFind), found = useRef<HTMLElement>(null);
  const passage = target?.text ?? '', index = passage ? full.indexOf(passage) : -1;
  const at = open && (!target?.action || located === passage) ? index : -1;
  useLayoutEffect(() => { if (at >= 0 && found.current) bringIntoView(found.current); }, [at]);
  const locate = () => {
    if (found.current) bringIntoView(found.current);
    else { setLocated(passage); setOpen(true); }
  };
  return <article className="fetched-page">
    <h4>{title || '（没有标题）'}</h4>
    <div className="fetched-page-text">{at >= 0 ? <>{full.slice(0, at)}<mark ref={found}>{passage}</mark>{full.slice(at + passage.length)}</> : start === null || open ? full || '（没有正文）' : start}</div>
    {start !== null && <button type="button" className="fetched-page-more" aria-expanded={open} onClick={() => { setLocated(null); setOpen(!open); }}>{open ? '收起' : cut ? '看存下来的全部' : `看全文（共 ${body.length.toLocaleString()} 个字）`}</button>}
    {index >= 0 && target?.action && <button type="button" className="fetched-page-find" onClick={locate}>{target.action}</button>}
    <TechnicalDetails values={details} />
  </article>;
}
function TechnicalDetails({ values }: { values: Loose }) {
  const [open, setOpen] = useState(false), entries = Object.entries(values).filter(([key, value]) => value !== undefined && !isPrivateDetailField(key));
  if (!entries.length) return null;
  return <details className="fetched-page-tech" onToggle={e => setOpen(e.currentTarget.open)}><summary>技术细节</summary>
    {open && entries.map(([key, value]) => <div className="detail-property" key={key}><strong>{key}</strong><StructuredValue value={value} label={key} /></div>)}
  </details>;
}
/** 工具带回来的一份东西：网页就画成网页，失败说明原因，别的照原样排开。 */
function Fetched({ value, error, details }: { value: unknown; error?: unknown; details: Loose }) {
  if (error !== undefined) return <article className="fetched-page"><p role="alert">工具执行失败：{text(object(error).message) || '没有说明原因'}</p><TechnicalDetails values={{ ...details, error }} /></article>;
  const { title, textContent, ...rest } = object(value);
  return typeof title === 'string' && typeof textContent === 'string' ? <FetchedPage title={title} body={textContent} details={{ ...details, ...rest }} /> : <article className="fetched-page"><StructuredValue value={value} label="内容" expanded /><TechnicalDetails values={details} /></article>;
}
/** 递给模型的“工具结果”那一条：内容是写成一段字的 JSON，失败时里面只有 error。 */
function ToolMessage({ message }: { message: Loose }) {
  const details = { tool_call_id: message.tool_call_id };
  let value: Loose = {};
  try { value = object(JSON.parse(text(message.content))); } catch { /* 不是 JSON，照原样显示。 */ }
  if (typeof value.title === 'string' && typeof value.textContent === 'string') return <Fetched value={value} details={details} />;
  if (Object.keys(value).join() === 'error') return <Fetched value={undefined} error={value.error} details={details} />;
  return text(message.content) ? <StructuredValue value={text(message.content)} /> : <p className="detail-muted">（没有文字）</p>;
}

/** Tool Use 送出的一批结果，不是的话返回 null。 */
export function toolResults(value: unknown): Loose[] | null {
  return Array.isArray(value) && value.length > 0 && value.every(item => typeof object(item).tool_call_id === 'string' && ['success', 'error'].includes(text(object(item).status))) ? value.map(object) : null;
}
export function ToolResults({ results }: { results: readonly Loose[] }) {
  return <div className="fetched-pages">{results.map(({ value, error, ...details }, index) => <Fetched key={index} value={value} error={error} details={details} />)}</div>;
}
/** 先前那次运行存下来的结果（levels/guide/trials.ts 的 outputText）是写成一段字的 JSON，太长时只留了开头，读不全。
 * 是取回的资料就照资料显示，读得出多少显示多少；不是就返回 null。 */
export function savedToolResults(saved: string): ReactNode {
  try {
    const values = Object.values(object(JSON.parse(saved))), results = values.length === 1 ? toolResults(values[0]) : null;
    return results && <ToolResults results={results} />;
  } catch { /* 后面被截掉了，或者根本不是 JSON。 */ }
  if (!/^\s*\{/.test(saved) || !saved.includes('"tool_call_id"')) return null;
  const pages = [...saved.matchAll(/"title":\s*"((?:[^"\\]|\\.)*)",\s*"textContent":\s*"((?:[^"\\]|\\.)*)("?)/g)];
  try { return pages.length ? <div className="fetched-pages">{pages.map(([, title, body, end], index) => <FetchedPage key={index} title={JSON.parse(`"${title}"`) as string} body={JSON.parse(`"${body}"`) as string} cut={!end} />)}</div> : null; } catch { return null; }
}

/** 和消息一起发过去的工具：每样的名字和那句说明。照这次发出去的请求画，不看画布；没带工具就没有这一格。 */
export function SentTools({ tools }: { tools: unknown }) {
  const list = Array.isArray(tools) ? tools.map(tool => object(object(tool).function)) : [];
  return list.length > 0 && <div className="detail-sent-tools"><span className="detail-role">工具定义</span><ul>{list.map((tool, index) => <li key={index}><strong>{text(tool.name)}</strong>{text(tool.description) && `：${text(tool.description)}`}</li>)}</ul></div>;
}

/** What went to the model and what came back, as a conversation. */
export function Conversation({ call }: { call: DetailActivation['modelCalls'][number] }) {
  const response = object(call.response), reply = object(response.message);
  const cut = response.completion === 'incomplete' || response.finishReason === 'length';
  return <section className="detail-conversation">
    <h3>发给模型的消息</h3>
    <MessageList messages={object(call.request).messages} sent />
    <SentTools tools={object(call.request).tools} />
    <h3>模型的回复</h3>
    <MessageList messages={[reply]} empty="这次没有收到回复。" />
    {cut && <p className="detail-notice">回复没有写完，可能被截断了。思考也算在“单次回复上限”里：可以把上限调大，或者把思考强度调低。</p>}
  </section>;
}

/** One tool request and its result. */
export function ToolCallView({ call }: { call: DetailActivation['toolCalls'][number] }) {
  const request = object(object(call.invocation).request), fn = object(request.function), result = object(call.result);
  return <section className="detail-conversation">
    <h3>工具请求：{text(fn.name)}</h3>
    <p>{argumentsText(fn.arguments)}</p>
    {call.identityError ? <p role="alert">这条结果和请求对不上，没有显示。</p>
      : !call.result ? <p className="detail-muted">还没有结果。</p>
      : <>{result.status !== 'error' && <h3>读到的内容</h3>}<ToolResults results={[result]} /></>}
  </section>;
}

/** A tool declaration in words: name, purpose and the url parameter. */
export function ToolSummary({ value }: { value: unknown }) {
  const list = Array.isArray(value) ? value.map(object) : [];
  if (!list.length) return <p>还没有工具定义。</p>;
  return <>{list.map((entry, index) => {
    const fn = object(entry.function), name = text(fn.name) || text(entry.name), parameters = object(fn.parameters ?? entry.parameters);
    const url = object(object(parameters.properties).url), required = Array.isArray(parameters.required) && parameters.required.includes('url');
    return <dl key={index} className="detail-tool-summary">
      <dt>工具</dt><dd>{name}</dd>
      {'description' in fn && <><dt>用途</dt><dd>{text(fn.description) || '（还没写）'}</dd></>}
      <dt>参数</dt><dd>url：{url.type === 'number' ? '数字' : '字符串'}，{required ? '模型调用时必填' : '尚未要求模型填写'}{text(url.description) ? `。${text(url.description)}` : ''}</dd>
    </dl>;
  })}</>;
}

const removeHow = (name: string) => `选中这根线点“删除这根线”，或双击 ${name}，在“连线”里点“断开”。`;
/** A line left over from the previous level that now conflicts, named so the learner knows which one to delete.
 * Levels carry the canvas forward, so this is the common case behind the “only one of …” checks. */
export function leftoverWireHint(document: CanvasDocument): string | undefined {
  const { nodes, edges } = document.graph, into = (id: string, port: string) => edges.some(e => e.to.nodeId === id && e.to.port === port);
  for (const node of nodes.filter(n => n.kind === 'llm.call')) if (into(node.id, 'messages') && into(node.id, 'text')) {
    const name = nodeName(document, node.id);
    return `${name} 左边还留着上一关的“文本”线。现在消息要经过消息组装再交给它，这根“文本”线要删掉：${removeHow(name)}`;
  }
  // 第三关把工具结果直接接到出口；第四关起工具结果要绕回去，出口只收她的回信。
  const keep = nodes.some(n => n.kind === 'tools.execute') && !nodes.some(n => n.kind === 'round.append') ? 'toolResults' : 'text';
  for (const node of nodes.filter(n => n.kind === 'output')) {
    const connected = ['text', 'toolResults'].filter(port => into(node.id, port));
    if (connected.length < 2 || !connected.includes(keep)) continue;
    const name = nodeName(document, node.id), extra = connected.filter(port => port !== keep).map(port => `“${portName(node.kind, port)}”`).join('、');
    return `${name} 只接一根线，这一关留“${portName(node.kind, keep)}”。连到 ${extra} 的是上一关留下的线，要删掉：${removeHow(name)}`;
  }
  return undefined;
}

/** A canvas check in plain words, naming the component and port. The compiler keeps English messages for
 * logs; anything without a Chinese wording here falls back to the original text only if it is already Chinese. */
export function diagnosticText(d: { code: string; message: string; nodeId?: string | undefined; path?: readonly (string | number)[] | undefined }, document: CanvasDocument): string {
  const name = d.nodeId && d.nodeId !== 'graph' && document.graph.nodes.some(n => n.id === d.nodeId) ? nodeName(document, d.nodeId) : '';
  const last = d.path?.at(-1), port = last ? portName(document.graph.nodes.find(n => n.id === d.nodeId)?.kind, String(last)) : '';
  switch (d.code) {
    case 'MISSING_INPUT': return `${name} 左边的“${port}”还没连线。`;
    case 'LLM_INPUT_EXCLUSIVE': return `${name} 左边的“消息列表”和“文本”只能连一个。`;
    case 'MODEL_CAPABILITY_REQUIREMENT': return `${name} 连了工具定义，要在它的面板里勾上“能提出工具请求”。`;
    case 'OUTPUT_INPUT_EXCLUSIVE': return `${name} 左边只能连一根线：文本、工具结果选一个。`;
    case 'MULTIPLE_INPUT_SOURCES': return `${name} 的“${port}”接了不止一根线，只留一根。`;
    case 'CONTROL_FANOUT': return `${name} 的“${port}”只能连到一个组件。`;
    case 'ROUND_CONTEXT': return '画布上要正好有一张“本轮新增上下文”，“更新本轮上下文”才知道往哪加。';
    case 'CANVAS_OUTPUT': return '画布上要有一个实际输出，并且连好线。';
    case 'CANVAS_ENTRY_MULTIPLE': { const other = typeof last === 'string' && document.graph.nodes.some(n => n.id === last) ? nodeName(document, last) : ''; return `执行线还没接完${name && other ? `：${name} 和 ${other} 前面都没有接执行线` : ''}，不知道先轮到谁。从前一个组件的“继续”，接到后一个的“进入”。`; }
    case 'CANVAS_ENTRY_CYCLE': return '执行线转成了一个圈，找不到从哪开始。要有一个做事的组件没有执行线接进它的“进入”，系统就从它开始。';
    case 'NO_REACHABLE_END': return `从 ${name || '起点'} 出发，执行线走不到实际输出。检查每个“继续”是不是连到了下一个“进入”。`;
    // 编译报的不一定是绕圈的那张，所以看画布上有没有自己接自己的。
    case 'DATA_CYCLE': { const own = selfWires(document.graph)[0]; if (own) return selfWireText(own, document.graph).whole; } return '连线绕成了一个圈。要反复执行，请用循环历史，并把执行线连回它的“再次执行”。';
    case 'CAPABILITY_NOT_ALLOWED': return `${name} 在这一关还不能用，先把它删掉。`;
    case 'TOOL_NOT_ALLOWED': return `${name} 里有这一关不能用的工具。`;
    case 'CANVAS_COMPONENT': return `${name || '有个组件'} 是旧版本的组件，删掉后重新加一个。`;
    case 'TOOL_BATCH_PROTOCOL': return `${name || 'Tool Use'} 没有收到能执行的工具请求。多半是模型这次直接回答了，没有说要用工具：看看信里有没有写资料的网址。`;
    case 'EXPLICIT_CONTROL_REQUIRED': return '有了判断和转圈，先去取资料还是先回信，得您来定。用执行线把做事的组件按先后接上。';
    case 'PORT_TYPE': return `${name} 的“${port}”接错了线：圆点只能连圆点，方块（执行线）只能连方块，两头的类型也要一样。`;
    case 'PORT_DIRECTION': return `${name} 的“${port}”方向接反了：线要从右边的输出连到左边的输入。`;
    case 'UNKNOWN_PORT': return `${name || '有个组件'} 上有一根线连到了不存在的端口，删掉这根线后重新连。`;
    case 'NODE_CONFIG': return `${name || '有个组件'} 里有多余的设置，删掉这个组件后重新加一个。`;
    default: return /[一-鿿]/.test(d.message) ? d.message : `${name ? `“${name}”` : '这里'}出了一个还没有中文说明的问题（代码 ${d.code}）。${name ? '双击它，核对它的设置和连线。' : '核对一下各个组件的设置和连线。'}`;
  }
}

/** Inputs and outputs of one execution, keyed by the canvas port names. */
export function PortValues({ kind, values, empty }: { /** 哪种组件：有的端口在不同组件上叫法不一样。 */ kind?: string | undefined; values: unknown; empty: string }) {
  const entries = Object.entries(object(values));
  if (!entries.length) return <p className="detail-no-output">{empty}</p>;
  return <>{entries.map(([port, value]) => <div className="detail-property" key={port}><strong>{portName(kind, port)}</strong>{isMessages(value) ? <MessageList messages={value} /> : toolResults(value) ? <ToolResults results={toolResults(value)!} /> : <StructuredValue value={value} label={portName(kind, port)} expanded={typeof value !== 'object'} />}</div>)}</>;
}
export const isMessages = (value: unknown): boolean => Array.isArray(value) && value.every(item => object(item).role);
