// “记忆”组件在运行引擎里：站长的习惯接在系统提示最后（Skill 清单后面）；一次运行取一次（系统提示第一次就进了会话历史），运行中记下的新习惯下一次运行才带上。
import { describe, expect, it } from 'vitest';
import { MEMORY_ERROR, memoryText, PreparedRunSchema, SessionInputSchema, skillListText } from '@agent-learning/contracts';
import type { InputRef, MemoryNote, Message, ModelResponse, SkillSnapshot, SolutionSpec, ToolAdapter, ToolRequest } from '@agent-learning/contracts';
import { canvasExplorationLimits, compile, compileCanvasForExecution } from '../../authoring/src';
import { fixtureRules } from '../../authoring/fixtures';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../capabilities/src';
import { fixturePreparedRun } from '../../contracts/fixtures';
import { READ_SKILL_DECLARATION, READ_SKILL_VERSION } from '../../integrations/src';
import { canvasFixedInput, importBuildLoopExecution, publishedPackages, sessionControlRules, sessionRoundReference } from '../../levels/src';
import { fixtureCanvas } from '../../../tests/fixtures/canvas';
import { createRuntimeService } from '../src';
import { MemorySessionPort } from '../testing';
import { dependencies, record } from './fixtures';

const registry = createCapabilityRegistry();
function learned(): SolutionSpec {
  const source = compileCanvasForExecution(fixtureCanvas('build-loop'), { ...fixtureRules(), limits: canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits), availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) }, registry, { fixedInput: canvasFixedInput('画布上的工具循环'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!source.ok) throw Error(JSON.stringify(source.diagnostics));
  let solution = importBuildLoopExecution(source.solution);
  for (const round of [1, 2, 3, 4, 5] as const) solution = sessionRoundReference(solution, round);
  return solution;
}
const passed = learned();
const identity = { workspaceId: 'workspace', agentSessionId: 'session', runChainId: 'chain', runLeaseFence: 1, configurationFingerprint: 'a'.repeat(64) };
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const SKILLS: SkillSnapshot = [{ name: 'notice-card', description: '把资料写成告示。', body: '# 写告示\n\n先读资料。' }];
const NOTES: MemoryNote[] = [{ id: 'm1', content: '回复开头写“站长您好”。' }, { id: 'm2', content: '最后一行写“出处：”。' }];
const parameters = READ_SKILL_DECLARATION.function.parameters;
/** 在“消息组装”前面插一个组件，接住系统提示。 */
function insert(flow: SolutionSpec['agents'][number]['flow'], id: string, kind: string) {
  const compose = flow.nodes.find(node => node.kind === 'messages.build' && node.version === '2.0.0')!, system = compose.inputs.system!;
  flow.nodes.push({ id, kind, version: '1.0.0', config: {}, inputs: { system } });
  compose.inputs.system = out(id, 'system');
  for (const edge of flow.edges) if (edge.to === compose.id) edge.to = id;
  flow.edges.push({ from: id, exit: 'next', to: compose.id });
}
/** 第五关通过的方案，加上 read_skill（好让一次运行调两次模型），可选接“Skill 清单”和“记忆”。 */
function solution(options: { list: boolean; memory: boolean }): SolutionSpec {
  const next = structuredClone(passed), flow = next.agents[0]!.flow, at = (kind: string) => flow.nodes.find(node => node.kind === kind && node.version === '2.0.0')!;
  next.bindings.push({ bindingId: 'skill', kind: 'tool', tool: 'read_skill', version: READ_SKILL_VERSION, schema: parameters });
  (at('tools.define').config.tools as unknown[]).push(structuredClone(READ_SKILL_DECLARATION));
  (at('tools.execute').config.bindings as unknown[]).push({ name: 'read_skill', bindingId: 'skill', parameters });
  if (options.list) insert(flow, 'skill-list', 'skills.list');
  if (options.memory) insert(flow, 'memory', 'memory.notes');
  return next;
}
const initial = () => SessionInputSchema.parse({ inputId: 'task', commandId: 'command', workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, kind: 'initial', source: 'manual', text: '写一张告示', revision: 0, sequence: 1, state: 'pending', acceptedAt: '2026-12-16T00:00:00.000Z', runId: null, consumedByRunId: null, effectiveCallId: null });
const answer = (text: string): Omit<ModelResponse, 'callId'> => ({ message: { role: 'assistant', content: text }, completion: 'complete', finishReason: 'stop', usage: null });
const read = (id: string): ToolRequest => ({ id, type: 'function', function: { name: 'read_skill', arguments: JSON.stringify({ name: 'notice-card' }) } });
const asks = (call: ToolRequest): Omit<ModelResponse, 'callId'> => ({ message: { role: 'assistant', content: null, tool_calls: [call] }, completion: 'complete', finishReason: 'tool_calls', usage: null });
const tools: ToolAdapter = { origin: 'test', async invokeTool(_binding, request) { const callId = `tool-${request.request.id}`; return { status: 'success', tool_call_id: request.request.id, callId, value: { skill: SKILLS[0]!.name, description: SKILLS[0]!.description, body: SKILLS[0]!.body, contentDigest: 'digest', callId } }; } };
async function run(options: { responses: Omit<ModelResponse, 'callId'>[]; notes?: MemoryNote[] | null; list?: boolean; memory?: boolean; change?: (notes: MemoryNote[]) => void }) {
  const flowSolution = solution({ list: options.list ?? false, memory: options.memory ?? true }), base = sessionControlRules(5, 6, flowSolution);
  const rules = { ...base, availableCapabilities: [...base.availableCapabilities, { id: 'skills.list', version: '1.0.0' }, { id: 'memory.notes', version: '1.0.0' }], allowedTools: [...base.allowedTools, { id: 'read_skill', version: READ_SKILL_VERSION }] };
  const fixedInput = { inputVersion: '1.0.0' as const, task: { currentInput: '写一张告示', topic: 'mailing', maxModelCalls: 6 }, messages: [{ role: 'user' as const, content: '写一张告示' }], conversationRevisionId: null, conversationGeneration: null };
  const compiled = compile(flowSolution, rules, registry, { fixedInput }); if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  const prepared = PreparedRunSchema.parse({ ...fixturePreparedRun, input: fixedInput, program: compiled.program, bindings: flowSolution.bindings, contextMeasurement: 'wireMessages', limits: rules.limits });
  const notes = options.notes === undefined ? structuredClone(NOTES) : options.notes;
  const port = new MemorySessionPort({ identity, initial: initial(), skills: structuredClone(SKILLS), ...(notes ? { memory: notes } : {}) });
  const requests: Message[][] = [], responses = [...options.responses], runtime = createRuntimeService();
  const started = runtime.start(prepared, dependencies({}, { sessionPort: port, capabilities: registry, tools,
    model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request, context) { const callId = `m${requests.length + 1}`; requests.push(structuredClone(request.messages)); if (notes) options.change?.(notes); record(context, callId, 'sent'); record(context, callId, 'completed'); return { callId, ...responses.shift()! }; } } }));
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  const report = await runtime.wait(started.value.runId);
  return { port, requests, report, code: report.diagnostics.at(-1)?.code, system: (index: number) => requests[index]!.find(message => message.role === 'system')?.content ?? '' };
}
const original = passed.agents[0]!.flow.nodes.find(node => node.kind === 'system.prompt')!.config.text as string;

describe('记忆组件', () => {
  it('把站长的习惯接在系统提示后面', async () => {
    const result = await run({ responses: [answer('站长您好。')] });
    expect(result.report.status).toBe('completed'); expect(result.system(0)).toBe(`${original}\n\n${memoryText(NOTES)}`);
  });
  it('和 Skill 清单一起接：清单在前，习惯在最后', async () => {
    const result = await run({ responses: [answer('站长您好。')], list: true });
    expect(result.system(0)).toBe(`${original}\n\n${skillListText(SKILLS)}\n\n${memoryText(NOTES)}`);
  });
  it('本子上没有有效的习惯：系统提示原样发出去', async () => {
    const result = await run({ responses: [answer('好的。')], notes: [] });
    expect(result.report.status).toBe('completed'); expect(result.system(0)).toBe(original);
  });
  it('这一关没有记忆：组件报错，运行停下', async () => {
    const result = await run({ responses: [answer('不会走到这里')], notes: null });
    expect(result.report.status).toBe('failed'); expect(result.code).toBe(MEMORY_ERROR.unavailable); expect(result.requests).toHaveLength(0);
  });
  it('一次运行只取一次：运行中记下的新习惯，这次后面的请求不带', async () => {
    const result = await run({ responses: [asks(read('t1')), answer('站长您好。')], change: notes => { if (notes.length === 2) notes.push({ id: 'm3', content: '回复不超过八十个字。' }); } });
    expect(result.report.status).toBe('completed'); expect(result.port.memoryReads).toBe(1);
    expect(result.system(1)).toBe(result.system(0)); expect(result.system(1)).not.toContain('[m3]');
  });
  it('不接组件：不取记忆，系统提示原样', async () => {
    const result = await run({ responses: [answer('好的。')], memory: false });
    expect(result.system(0)).toBe(original); expect(result.port.memoryReads).toBe(0);
  });
});
