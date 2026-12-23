import { JsonObjectSchema, SESSION_CONTROL_VERSION, sessionControlLimits } from '@agent-learning/contracts';
import type { FixedInput, SolutionSpec } from '@agent-learning/contracts';
import { versionedLoopFixture } from './continuation';
import { node } from './index';

export const sessionFixtureInput: FixedInput = { inputVersion: '1.0.0', task: { currentInput: 'initial' }, messages: [{ role: 'user', content: 'initial' }], conversationRevisionId: null, conversationGeneration: null };
/** Test/reference explicit flow. Production starters inherit the actual L04 kernel/configuration. */
export function sessionKernelFixture(options: { load?: boolean; save?: boolean; take?: boolean; next?: boolean; composite?: boolean; duplicateSave?: boolean; skipSupplementContinuation?: boolean } = {}): SolutionSpec {
  const enabled = { load: true, save: true, take: true, next: true, ...options };
  const spec = versionedLoopFixture();
  const flow = spec.agents[0]!.flow;
  const output = (nodeId: string, port: string) => ({ kind: 'output' as const, nodeId, port });
  const sessionNode = (id: string, kind: string, inputs: Parameters<typeof node>[3] = {}) => ({ ...node(id, kind, {}, inputs), version: SESSION_CONTROL_VERSION });
  const call = flow.nodes.find(current => current.id === 'call')!;
  call.config.maxOutputTokens = 4096;
  const init = flow.nodes.find(current => current.id === 'init')!;
  if (enabled.load) {
    flow.nodes.push(sessionNode('load', 'session.load'), node('compose', 'messages.build', { mode: 'compose', autoHistory: false }, { history: output('load', 'history'), currentInput: { kind: 'input', path: ['task', 'currentInput'] } }));
    init.inputs.value = output('compose', 'messages');
    flow.entryNodeId = 'load';
    flow.edges.push({ from: 'load', exit: 'next', to: 'compose' }, { from: 'compose', exit: 'next', to: 'init' });
  }
  // 本轮新增上下文：said 加她的话，got 加工具结果；write 把这一圈的接在循环消息后面，empty 清空它，再叫模型。
  const update = (id: string, content: ReturnType<typeof output>) => ({ ...node(id, 'round.append', { key: 'round', operation: 'append' }, { content }), version: '2.0.0' });
  flow.nodes = flow.nodes.filter(current => current.id !== 'append');
  flow.nodes.push({ ...node('round', 'round.context', { key: 'round', operation: 'set' }, { messages: { kind: 'state', key: 'round' } }), version: '2.0.0' }, node('empty', 'state.write', { key: 'round', operation: 'set' }, { value: { kind: 'constant', value: [] } }), update('said', output('call', 'response')), update('got', output('execute', 'results')));
  const write = flow.nodes.find(current => current.id === 'write')!; write.config.operation = 'append'; write.inputs.value = output('round', 'messages');
  flow.edges = flow.edges.filter(edge => !['append', 'branch', 'execute'].includes(edge.from)).map(edge => edge.to === 'call' ? { ...edge, to: 'empty' } : edge.from === 'call' ? { ...edge, from: 'said' } : edge);
  flow.edges.push({ from: 'empty', exit: 'next', to: 'call' }, { from: 'call', exit: 'next', to: 'said' }, { from: 'branch', exit: 'true', to: 'execute' }, { from: 'execute', exit: 'next', to: 'got' });
  let toolTail = 'got', answerTail = 'branch';
  if (enabled.save) {
    flow.nodes.push(sessionNode('saveTool', 'session.save', { response: output('call', 'response'), results: output('execute', 'results') }), sessionNode('saveAnswer', 'session.save', { response: output('call', 'response') }));
    flow.edges.push({ from: toolTail, exit: 'next', to: 'saveTool' }, { from: answerTail, exit: 'false', to: 'saveAnswer' });
    toolTail = 'saveTool'; answerTail = 'saveAnswer';
  }
  if (enabled.take) {
    flow.nodes.push(sessionNode('takeTool', 'session.readSupplements'), sessionNode('takeAnswer', 'session.readSupplements'), update('addTool', output('takeTool', 'supplements')), update('addAnswer', output('takeAnswer', 'supplements')));
    flow.edges.push({ from: toolTail, exit: 'next', to: 'takeTool' }, { from: answerTail, exit: answerTail === 'branch' ? 'false' : 'next', to: 'takeAnswer' }, { from: 'takeTool', exit: 'take', to: 'addTool' }, { from: 'takeTool', exit: 'empty', to: 'write' }, { from: 'addTool', exit: 'next', to: 'write' }, { from: 'takeAnswer', exit: 'take', to: 'addAnswer' }, { from: 'addAnswer', exit: 'next', to: 'write' });
    answerTail = 'takeAnswer';
  } else flow.edges.push({ from: toolTail, exit: 'next', to: 'write' });
  if (enabled.next) {
    flow.nodes.push(sessionNode('next', 'session.nextTask', { response: output('call', 'response') }));
    flow.edges.push({ from: answerTail, exit: answerTail === 'takeAnswer' ? 'empty' : answerTail === 'branch' ? 'false' : 'next', to: 'next' }, { from: 'next', exit: 'task', to: 'finish' }, { from: 'next', exit: 'empty', to: 'finish' });
  } else flow.edges.push({ from: answerTail, exit: answerTail === 'takeAnswer' ? 'empty' : answerTail === 'branch' ? 'false' : 'next', to: 'finish' });
  if (enabled.duplicateSave) {
    const outgoing = flow.edges.find(edge => edge.from === 'saveAnswer')!;
    flow.nodes.push(sessionNode('saveAgain', 'session.save', { response: output('call', 'response') }));
    flow.edges.push({ from: 'saveAgain', exit: 'next', to: outgoing.to }); outgoing.to = 'saveAgain';
  }
  if (enabled.skipSupplementContinuation) {
    flow.edges.find(edge => edge.from === 'takeAnswer' && edge.exit === 'take')!.to = 'next';
    flow.edges = flow.edges.filter(edge => edge.from !== 'addAnswer'); flow.nodes = flow.nodes.filter(current => current.id !== 'addAnswer');
  }
  if (enabled.composite) spec.agents[0]!.flow = { entryNodeId: 'control', nodes: [{ id: 'control', kind: 'session.control', version: '1.0.0', config: JsonObjectSchema.parse({ flow, resultNodeId: 'finish' }), inputs: {} }], edges: [] };
  return spec;
}
export const sessionFixtureLimits = sessionControlLimits();
