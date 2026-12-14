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
  const state = { kind: 'state' as const, key: 'messages' };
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
  flow.edges = flow.edges.filter(edge => !['append', 'branch'].includes(edge.from));
  flow.edges.push({ from: 'branch', exit: 'true', to: 'execute' });
  let toolTail = 'append', answerTail = 'branch';
  if (enabled.save) {
    flow.nodes.push(sessionNode('saveTool', 'session.save', { response: output('call', 'response'), results: output('execute', 'results') }), sessionNode('saveAnswer', 'session.save', { response: output('call', 'response') }));
    flow.edges.push({ from: toolTail, exit: 'next', to: 'saveTool' }, { from: answerTail, exit: 'false', to: 'saveAnswer' });
    toolTail = 'saveTool'; answerTail = 'saveAnswer';
  }
  if (enabled.take) {
    flow.nodes.push(sessionNode('takeTool', 'session.takeSupplements', { response: output('call', 'response'), messages: output('append', 'messages') }), sessionNode('takeAnswer', 'session.takeSupplements', { response: output('call', 'response'), messages: state }));
    flow.edges.push({ from: toolTail, exit: 'next', to: 'takeTool' }, { from: answerTail, exit: answerTail === 'branch' ? 'false' : 'next', to: 'takeAnswer' }, { from: 'takeTool', exit: 'supplements', to: 'write' }, { from: 'takeTool', exit: 'empty', to: 'write' });
    flow.nodes.find(current => current.id === 'write')!.inputs.value = output('takeTool', 'messages');
    flow.nodes.push(node('writeAnswer', 'state.write', { key: 'messages', operation: 'set' }, { value: output('takeAnswer', 'messages') }));
    flow.edges.push({ from: 'takeAnswer', exit: 'supplements', to: 'writeAnswer' }, { from: 'writeAnswer', exit: 'next', to: 'call' });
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
    flow.edges.find(edge => edge.from === 'takeAnswer' && edge.exit === 'supplements')!.to = 'next';
    flow.edges = flow.edges.filter(edge => edge.from !== 'writeAnswer'); flow.nodes = flow.nodes.filter(current => current.id !== 'writeAnswer');
  }
  if (enabled.composite) spec.agents[0]!.flow = { entryNodeId: 'control', nodes: [{ id: 'control', kind: 'session.control', version: '1.0.0', config: JsonObjectSchema.parse({ flow, resultNodeId: 'finish' }), inputs: {} }], edges: [] };
  return spec;
}
export const sessionFixtureLimits = sessionControlLimits();
