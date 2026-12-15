// 演示里播放的参考方案：第 1–4 关每关一张连好线的图。
// 这些图和学习者自己搭出来的方案是同一种东西，照常经过预检、运行和判分。
import { NEW_MODEL_OUTPUT_TOKENS } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasGraph, CanvasNode, JsonObject, JsonValue } from '@agent-learning/contracts';
import { READ_WEBPAGE_DECLARATION } from '../../../../packages/integrations/src';
import type { CanvasLevelId } from '../../../../packages/levels/src/canvas-tasks';
import { officialConnection } from '../credentials/connection-controller';

const node = (id: string, kind: string, config: JsonObject = {}): CanvasNode => ({ id, kind, config, version: '2.0.0' });
const edge = (id: string, from: string, out: string, to: string, port: string, kind: CanvasEdge['kind'] = 'data'): CanvasEdge => ({ id, kind, from: { nodeId: from, port: out }, to: { nodeId: to, port } });
const control = (id: string, from: string, exit: string, to: string, port = 'enter') => edge(id, from, exit, to, port, 'control');
/** 深拷贝成普通 JSON 值，免得几张图共用同一个对象。 */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const json = (value: unknown): JsonValue => JSON.parse(JSON.stringify(value)) as JsonValue;

export const DEMO_PLAN_SYSTEM = '你是学习计划助手。结合之前的对话和这次的要求回答。用户要求按规定格式或统一 JSON 结构输出时，只输出一个 JSON 对象：goal（学习目标）、sessionsPerWeek（每周几次，数字）、minutesPerSession（每次几分钟，数字）、activities（恰好三项学习活动）。不要加代码围栏或解释。';
export const DEMO_READER_SYSTEM = '你是网页阅读助手。需要网页内容时，用 read_webpage 读取任务里给出的网址；只把真正读到的内容当作资料。';

const parameters = READ_WEBPAGE_DECLARATION.function.parameters;
function bindings(tools: boolean): CanvasGraph['bindings'] {
  const connection = officialConnection();
  return [
    { bindingId: 'model', kind: 'model', endpoint: connection.endpoint, model: connection.model, options: clone(connection.options) },
    ...(tools ? [{ bindingId: 'web', kind: 'tool' as const, tool: 'read_webpage', version: '1.0.0', schema: clone(parameters) }] : []),
  ];
}
// 输出上限用现在新建组件的默认值。用旧的小上限的话，页面打开草稿时会自动把它调大，方案就和准备阶段通过的那份对不上了。
const llm = (tools: boolean) => ({ bindingId: 'model', maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, tools: [], requiredCapabilities: tools ? ['streaming', 'toolCalls'] : ['streaming'] });
const graph = (nodes: CanvasNode[], edges: CanvasEdge[], tools: boolean, entryNodeId: string | null = null): CanvasGraph => ({ version: '2.0.0', nodes, edges, entryNodeId, bindings: bindings(tools) });

function connectModel(): CanvasGraph {
  return graph([node('current', 'input.current'), node('call', 'llm.call', llm(false)), node('output', 'output')], [edge('input', 'current', 'text', 'call', 'text'), edge('answer', 'call', 'text', 'output', 'text')], false);
}
/** 第二关的消息组装：这次的问题、之前的对话和系统提示词一起交给模型。 */
function composeParts(system: string, tools: boolean) {
  const nodes = [node('current', 'input.current'), node('past', 'input.history'), node('system', 'system.prompt', { text: system }), node('compose', 'messages.build'), node('call', 'llm.call', llm(tools)), node('output', 'output')];
  const edges = [edge('current-compose', 'current', 'text', 'compose', 'currentInput'), edge('history-compose', 'past', 'messages', 'compose', 'history'), edge('system-compose', 'system', 'text', 'compose', 'system'), edge('compose-call', 'compose', 'messages', 'call', 'messages'), edge('call-output', 'call', 'text', 'output', 'text')];
  return { nodes, edges };
}
function composeMessages(): CanvasGraph { const parts = composeParts(DEMO_PLAN_SYSTEM, false); return graph(parts.nodes, parts.edges, false); }
/** 第三关在第二关的基础上加上工具声明和工具执行。 */
function toolParts() {
  const parts = composeParts(DEMO_READER_SYSTEM, true);
  parts.nodes.push(node('definitions', 'tools.define', { tools: json([READ_WEBPAGE_DECLARATION]) }), node('tool', 'tools.execute', { bindings: [{ name: 'read_webpage', bindingId: 'web', parameters: json(parameters) }], maxRequests: 2 }));
  parts.edges.push(edge('definitions-call', 'definitions', 'tools', 'call', 'tools'), edge('call-tool', 'call', 'toolRequests', 'tool', 'toolRequests'));
  return parts;
}
function callTools(): CanvasGraph {
  const parts = toolParts();
  return graph(parts.nodes, [...parts.edges.filter(item => item.id !== 'call-output'), edge('tool-output', 'tool', 'results', 'output', 'toolResults')], true);
}
/** 第四关第一轮：把工具结果接回消息，输出回传后的消息。 */
function loopReturn(): CanvasGraph {
  const parts = toolParts();
  parts.nodes.push(node('append', 'messages.appendToolResults'));
  const edges = [...parts.edges.filter(item => item.id !== 'call-output'), edge('messages-append', 'compose', 'messages', 'append', 'messages'), edge('response-append', 'call', 'response', 'append', 'response'), edge('results-append', 'tool', 'results', 'append', 'results'), edge('append-output', 'append', 'messages', 'output', 'messages')];
  const order = ['current', 'past', 'system', 'compose', 'definitions', 'call', 'tool', 'append', 'output'];
  for (let index = 0; index < order.length - 1; index++) edges.push(control(`control-${index}`, order[index]!, 'next', order[index + 1]!));
  return graph(parts.nodes, edges, true, 'current');
}
/** 第四关的完整循环：有工具请求就执行并回传，再回到循环历史；没有请求就输出。 */
function buildLoop(): CanvasGraph {
  const parts = toolParts();
  parts.nodes.push(node('history', 'history.loop'), node('predicate', 'branch.tools'), node('append', 'messages.appendToolResults'));
  return graph(parts.nodes, [...parts.edges.filter(item => item.id !== 'compose-call'),
    edge('initial', 'compose', 'messages', 'history', 'initial'), edge('history-call', 'history', 'messages', 'call', 'messages'), edge('call-predicate', 'call', 'toolRequests', 'predicate', 'toolRequests'), edge('history-append', 'history', 'messages', 'append', 'messages'), edge('response-append', 'call', 'response', 'append', 'response'), edge('results-append', 'tool', 'results', 'append', 'results'), edge('append-history', 'append', 'messages', 'history', 'update'),
    control('c1', 'current', 'next', 'past'), control('c2', 'past', 'next', 'system'), control('c3', 'system', 'next', 'compose'), control('c4', 'compose', 'next', 'definitions'), control('c5', 'definitions', 'next', 'history'), control('c6', 'history', 'next', 'call'), control('c7', 'call', 'next', 'predicate'), control('yes', 'predicate', 'true', 'tool'), control('no', 'predicate', 'false', 'output'), control('c8', 'tool', 'next', 'append'), control('repeat', 'append', 'next', 'history', 'repeat'),
  ], true, 'current');
}

/** 这一关正式题用的参考方案。 */
export function demoGraph(levelId: CanvasLevelId): CanvasGraph {
  return levelId === 'connect-model' ? connectModel() : levelId === 'compose-messages' ? composeMessages() : levelId === 'call-tools' ? callTools() : buildLoop();
}
/** 某一轮练习用的参考方案。只有第四关的前两轮和正式题用的图不一样。 */
export function demoTeachingGraph(levelId: CanvasLevelId, round: number): CanvasGraph {
  if (levelId === 'build-loop' && round === 1) return loopReturn();
  if (levelId === 'build-loop' && round === 2) { const parts = composeParts(DEMO_READER_SYSTEM, false); return graph(parts.nodes, parts.edges, false); }
  return demoGraph(levelId);
}
