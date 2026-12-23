// 测试用：新做法的循环。“本轮新增上下文”（round.context）放东西，“更新本轮上下文”（round.append）一次加一样。
// 第四关的画布、第五关各任务接好以后的方案，和拿假的模型把方案真的编译、真的跑一遍。细案见 session-canvas-spec.md。
import { FixedInputSchema, PreparedRunSchema, SessionInputSchema } from '@agent-learning/contracts';
import type { CanvasGraph, FixedInput, FlowSpec, Message, ModelResponse, Program, RunReport, SessionInput, SolutionSpec, ToolRequest } from '@agent-learning/contracts';
import { canvasExplorationLimits, compile, compileCanvasForExecution } from '../../../packages/authoring/src';
import type { CanvasCompileResult } from '../../../packages/authoring/src';
import { fixtureRules } from '../../../packages/authoring/fixtures';
import { createCapabilityRegistry, ROUND_COMPONENTS, teachingComponentsForLevel } from '../../../packages/capabilities/src';
import { fixturePreparedRun } from '../../../packages/contracts/fixtures';
import { applySessionStep, lifted, SESSION_STEPS, sessionControlRules, sessionFixedInput } from '../../../packages/levels/src';
import type { SessionStep } from '../../../packages/levels/src';
import { createRuntimeService } from '../../../packages/runtime/src';
import { MemorySessionPort } from '../../../packages/runtime/testing';
import { dependencies, record } from '../../../packages/runtime/tests/fixtures';
import { canvasEdge, canvasNode, fixtureCanvas } from '../canvas';

export const roundRegistry = createCapabilityRegistry();
const described = [{ bindingId: 'model', capabilities: { streaming: 'known' as const, toolCalls: 'known' as const, jsonOutput: 'known' as const }, diagnostics: [] }];

// ---- 方案 ----
/** 第四关搭好的样子，换成新的两样组件。编号：said 收她的话，got 收工具结果，round 放东西。 */
export function roundLoopCanvas(): CanvasGraph {
  const graph = fixtureCanvas('build-loop');
  const old = new Set(['append', 'response-append', 'results-append', 'append-history', 'c7', 'repeat']);
  return {
    ...graph,
    nodes: [...graph.nodes.filter(node => !old.has(node.id)), canvasNode('round', 'round.context'), canvasNode('said', 'round.append'), canvasNode('got', 'round.append')],
    edges: [...graph.edges.filter(edge => !old.has(edge.id)),
      canvasEdge('round-history', 'round', 'messages', 'history', 'update'), canvasEdge('response-said', 'call', 'response', 'said', 'content'), canvasEdge('results-got', 'tool', 'results', 'got', 'content'),
      canvasEdge('c-said', 'call', 'next', 'said', 'enter', 'control'), canvasEdge('c-branch', 'said', 'next', 'predicate', 'enter', 'control'), canvasEdge('c-got', 'tool', 'next', 'got', 'enter', 'control'), canvasEdge('repeat', 'got', 'next', 'history', 'repeat', 'control'),
    ],
  };
}
/** 编译第四关的画布。规则里加上新的两样：它们还没进第四关的组件箱。 */
export function compileRoundCanvas(graph: CanvasGraph, currentInput = '任务'): CanvasCompileResult {
  const components = [...teachingComponentsForLevel(4), ...ROUND_COMPONENTS];
  const rules = { ...fixtureRules(), limits: canvasExplorationLimits({ ...fixtureRules().limits, maxSteps: 256 }), availableCapabilities: components.map(item => ({ id: item.kind, version: item.version })) };
  return compileCanvasForExecution(graph, rules, roundRegistry, { fixedInput: canvasInput(currentInput), bindingDescriptions: described });
}
const canvasInput = (currentInput: string): FixedInput => FixedInputSchema.parse({ inputVersion: '1.0.0', task: { currentInput, history: [] }, messages: [], conversationRevisionId: null, conversationGeneration: null });
/** 从第四关带进第五关的方案：编译插进来的只给数据的几份拿下来，第四关题目里的历史不带。 */
export function roundLoopSolution(): SolutionSpec {
  const compiled = compileRoundCanvas(roundLoopCanvas());
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const solution = structuredClone(compiled.solution);
  solution.agents[0]!.flow = lifted(solution.agents[0]!.flow);
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'input.history') node.inputs.messages = { kind: 'constant', value: [] };
  return solution;
}
const STEPS_OF: Readonly<Record<number, readonly SessionStep[]>> = { 1: [], 2: ['save-tool', 'save-answer'], 3: ['load'], 4: ['take-tool', 'take-answer'], 5: ['next'] };
export const stepsUpTo = (round: number): SessionStep[] => SESSION_STEPS.filter(step => Object.entries(STEPS_OF).some(([at, steps]) => Number(at) <= round && steps.includes(step)));
/** 第五关做完第几个任务时的方案，一步一步替做出来的。 */
export const roundSessionSolution = (round: number): SolutionSpec => stepsUpTo(round).reduce(applySessionStep, roundLoopSolution());

/** 改接线用的几样。只动传进来的那份的拷贝。 */
export interface Rewire {
  readonly flow: FlowSpec;
  /** 把这个出口改接到别处；原来接着的换掉。 */
  to(from: string, exit: string, target: string): void;
  /** 拿走一张，连它出去的线。 */
  drop(...ids: string[]): void;
  /** 照样子再放一张。 */
  copy(from: string, id: string, inputs?: FlowSpec['nodes'][number]['inputs']): void;
  input(id: string, port: string, source: { nodeId: string; port: string } | null): void;
}
export function rewire(solution: SolutionSpec, change: (wires: Rewire) => void): SolutionSpec {
  const next = structuredClone(solution), flow = next.agents[0]!.flow, find = (id: string) => { const node = flow.nodes.find(item => item.id === id); if (!node) throw new Error(`没有 ${id}`); return node; };
  change({
    flow,
    to(from, exit, target) { flow.edges = flow.edges.filter(edge => edge.from !== from || edge.exit !== exit); flow.edges.push({ from, exit, to: target }); },
    drop(...ids) { flow.nodes = flow.nodes.filter(node => !ids.includes(node.id)); flow.edges = flow.edges.filter(edge => !ids.includes(edge.from)); },
    copy(from, id, inputs) { const node = structuredClone(find(from)); flow.nodes.push({ ...node, id, ...(inputs ? { inputs } : {}) }); },
    input(id, port, source) { const { [port]: _old, ...rest } = find(id).inputs; find(id).inputs = source ? { ...rest, [port]: { kind: 'output', ...source } } : rest; },
  });
  return next;
}

// ---- 假的模型和工具 ----
/** 她这次说什么、要用哪几个工具。工具按编号认，取回来的资料里写着是哪个编号要的。 */
export interface Reply { text?: string; tools?: readonly string[] }
const requested = (id: string): ToolRequest => ({ id, type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://yizhan.example/post"}' } });
const answered = ({ text, tools }: Reply): Omit<ModelResponse, 'callId'> => ({ message: { role: 'assistant', content: text ?? null, ...(tools?.length ? { tool_calls: tools.map(requested) } : {}) }, completion: 'complete', finishReason: tools?.length ? 'tool_calls' : 'stop', usage: null });

/** 把消息念成一句话，好对先后。系统提示每次都一样，不念。 */
export const spoken = (messages: readonly Message[]): string[] => messages.filter(message => message.role !== 'system').map(message => message.role === 'assistant' ? message.tool_calls?.length ? `她要用工具 ${message.tool_calls.map(call => call.id).join('、')}` : `她：${message.content}` : message.role === 'tool' ? `资料 ${message.tool_call_id}` : `客人：${message.content}`);
/** 出了什么错、错在哪张卡上。 */
export const faults = (report: RunReport): string[] => report.diagnostics.filter(item => item.severity === 'error').map(item => `${item.code}@${item.nodeId ?? ''}`);

export interface Heard { /** 每次发给她的消息。 */ readonly requests: string[][]; readonly report: RunReport; /** “本轮新增上下文”里现在有几条，变一次记一次。 */ readonly counts: number[] }
interface Script { readonly replies: readonly Reply[]; /** 第几次叫她的时候，客人补了什么。 */ readonly supplements?: Readonly<Record<number, readonly string[]>>; /** 第 1 次叫她的时候排上的下一任务。 */ readonly followUp?: string }

async function play(program: Program, fixedInput: FixedInput, limits: object, script: Script, port?: MemorySessionPort, bindings = program.bindings): Promise<Heard> {
  const { contextWindowTokens: _window, ...rest } = limits as Record<string, unknown>;
  const prepared = PreparedRunSchema.parse({ ...fixturePreparedRun, input: fixedInput, program, bindings, contextMeasurement: 'wireMessages', limits: rest });
  const requests: string[][] = [], replies = [...script.replies], runtime = createRuntimeService();
  const started = runtime.start(prepared, dependencies({}, {
    ...(port ? { sessionPort: port } : {}), capabilities: roundRegistry,
    tools: { origin: 'test', invokeTool: async (_binding, invocation) => ({ status: 'success', tool_call_id: invocation.request.id, callId: `tool-${invocation.request.id}`, value: { body: `资料 ${invocation.request.id}` } }) },
    model: {
      origin: 'test', describeBinding: binding => ({ ...described[0]!, bindingId: binding.bindingId }),
      async callModel(_binding, request, call) {
        requests.push(spoken(request.messages));
        const at = requests.length, callId = `call-${at}`;
        record(call, callId, 'sent');
        script.supplements?.[at]?.forEach((text, index) => port!.submit(sessionInput(`late-${at}-${index}`, 'supplement', text, runId)));
        if (script.followUp && at === 1) port!.submit(sessionInput('follow', 'followUp', script.followUp));
        return { ...answered(replies.shift() ?? { text: '又答了一次' }), callId };
      },
    },
  }));
  if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
  const runId: string = started.value.runId;
  const report = await runtime.wait(runId), kinds = new Map(program.agents[0]!.flow.nodes.map(node => [node.id, node.kind]));
  const counts = runtime.getExecutionEvidence(runId)!.activations.filter(item => item.outputs).flatMap(item => kinds.get(item.nodeId) === 'round.append' ? [Number(item.outputs!.count)] : item.nodeId.endsWith('/empty') ? [0] : []);
  return { requests, report, counts };
}
/** 第四关：画布编译出来的，不带会话。 */
export async function playCanvas(graph: CanvasGraph, replies: readonly Reply[]): Promise<Heard> {
  const compiled = compileRoundCanvas(graph);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return play(compiled.program, canvasInput('任务'), { ...canvasExplorationLimits({ ...fixtureRules().limits, maxSteps: 256 }) }, { replies });
}

const identity = { workspaceId: 'workspace', agentSessionId: 'session', runChainId: 'chain', runLeaseFence: 1, configurationFingerprint: 'a'.repeat(64) };
let sequence = 1;
const sessionInput = (id: string, kind: SessionInput['kind'], text: string, runId: string | null = null): SessionInput => SessionInputSchema.parse({ inputId: id, commandId: `command-${id}`, workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, kind, source: 'manual', text, revision: 0, sequence: sequence++, state: 'pending', acceptedAt: '2026-12-23T00:00:00.000Z', runId, consumedByRunId: null, effectiveCallId: null });

/** 第五关编译用的规则：现在的规则里加上新的几样。 */
export function compileRoundSession(solution: SolutionSpec) {
  const rules = sessionControlRules(5, 6, solution);
  const added = [...ROUND_COMPONENTS.map(item => ({ id: item.kind, version: item.version })), { id: 'session.readSupplements', version: '1.0.0' }];
  return { rules, compiled: compile(solution, { ...rules, availableCapabilities: [...rules.availableCapabilities, ...added] }, roundRegistry, { fixedInput: sessionFixedInput('mailing', '任务'), ignoreUnwired: ['session.save', 'session.readSupplements', 'session.nextTask', 'round.append'] }) };
}
export interface SessionHeard extends Heard {
  /** 登记簿里一段一段记下的。 */ readonly saved: string[][];
  /** 客人的每句话现在怎样了。 */ readonly inputs: Record<string, string>;
  /** “检查下一任务”看到了什么；没走到它就是空的。 */ readonly checked: (string | null)[];
}
/** 第五关：带着会话跑一次。 */
export async function playSession(solution: SolutionSpec, script: Script): Promise<SessionHeard> {
  const { rules, compiled } = compileRoundSession(solution);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const port = new MemorySessionPort({ identity, initial: sessionInput('initial', 'initial', '任务') }), checked: (string | null)[] = [], look = port.nextTask.bind(port);
  port.nextTask = async (...args) => { const intent = await look(...args); checked.push(intent?.input.text ?? null); return intent; };
  const heard = await play(compiled.program, sessionFixedInput('mailing', '任务'), rules.limits, script, port, solution.bindings);
  return { ...heard, checked, saved: port.readHistory().groups.map(group => spoken(group.messages)), inputs: Object.fromEntries([...port.inputs.values()].map(input => [input.text, `${input.state}${input.effectiveCallId ? `@${input.effectiveCallId}` : ''}`])) };
}
