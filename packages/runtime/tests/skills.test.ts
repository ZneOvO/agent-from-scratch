// “Skill 清单”组件和 read_skill 在运行引擎里：清单接在系统提示后面；正文只有读了才进入下一次请求；一次运行用的是同一份可用列表。
import { describe, expect, it } from 'vitest';
import { PreparedRunSchema, SessionInputSchema, SKILL_LIST_INTRO, SKILL_READ_ERROR, skillListText } from '@agent-learning/contracts';
import type { InputRef, Message, ModelResponse, SkillSnapshot, SolutionSpec, ToolAdapter, ToolRequest } from '@agent-learning/contracts';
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
/** 学员真正带进来的方案：第四关画布上的工具循环，再走完第五关的五轮。 */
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
const SKILLS: SkillSnapshot = [{ name: 'notice-card', description: '把资料写成告示。', body: '# 写告示\n\n先读资料，再写三条。' }, { name: 'faq-card', description: '把资料写成问答。', body: '# 出问答\n\n先读资料，再出三道。' }];
const parameters = READ_SKILL_DECLARATION.function.parameters;
/** 第五关通过的方案，加上这一关的两处：系统提示先经过“Skill 清单”，工具里多一条 read_skill。 */
function withSkills(source: SolutionSpec, options: { list?: boolean } = {}): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow, at = (kind: string) => flow.nodes.find(node => node.kind === kind && node.version === '2.0.0')!;
  next.bindings.push({ bindingId: 'skill', kind: 'tool', tool: 'read_skill', version: READ_SKILL_VERSION, schema: parameters });
  (at('tools.define').config.tools as unknown[]).push(structuredClone(READ_SKILL_DECLARATION));
  (at('tools.execute').config.bindings as unknown[]).push({ name: 'read_skill', bindingId: 'skill', parameters });
  if (options.list === false) return next;
  const compose = at('messages.build'), system = compose.inputs.system!;
  flow.nodes.push({ id: 'skill-list', kind: 'skills.list', version: '1.0.0', config: {}, inputs: { system } });
  compose.inputs.system = out('skill-list', 'system');
  for (const edge of flow.edges) if (edge.to === compose.id) edge.to = 'skill-list';
  flow.edges.push({ from: 'skill-list', exit: 'next', to: compose.id });
  return next;
}
const initial = () => SessionInputSchema.parse({ inputId: 'task', commandId: 'command', workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, kind: 'initial', source: 'manual', text: '写一张告示', revision: 0, sequence: 1, state: 'pending', acceptedAt: '2026-12-16T00:00:00.000Z', runId: null, consumedByRunId: null, effectiveCallId: null });
const answer = (text: string): Omit<ModelResponse, 'callId'> => ({ message: { role: 'assistant', content: text }, completion: 'complete', finishReason: 'stop', usage: null });
const read = (id: string, name: string): ToolRequest => ({ id, type: 'function', function: { name: 'read_skill', arguments: JSON.stringify({ name }) } });
const asks = (...calls: ToolRequest[]): Omit<ModelResponse, 'callId'> => ({ message: { role: 'assistant', content: null, tool_calls: calls }, completion: 'complete', finishReason: 'tool_calls', usage: null });
/** 假的工具：照可用列表回正文，找不到就回一条能恢复的错误。和正式适配器回的形状一样。 */
const tools = (skills: SkillSnapshot): ToolAdapter => ({ origin: 'test', async invokeTool(_binding, request) {
  const { name } = JSON.parse(request.request.function.arguments) as { name: string }, found = skills.find(skill => skill.name === name), callId = `tool-${request.request.id}`;
  return found ? { status: 'success', tool_call_id: request.request.id, callId, value: { skill: found.name, description: found.description, body: found.body, contentDigest: 'digest', callId } }
    : { status: 'error', tool_call_id: request.request.id, callId, error: { code: SKILL_READ_ERROR.notFound, source: 'environment', severity: 'error', message: `没有叫 ${name} 的 Skill。`, path: [], retryable: false } };
} });
async function run(options: { responses: Omit<ModelResponse, 'callId'>[]; skills?: SkillSnapshot | null; list?: boolean; change?: (skills: SkillSnapshot) => void }) {
  const solution = withSkills(passed, { list: options.list ?? true }), base = sessionControlRules(5, 6, solution);
  const rules = { ...base, availableCapabilities: [...base.availableCapabilities, { id: 'skills.list', version: '1.0.0' }], allowedTools: [...base.allowedTools, { id: 'read_skill', version: READ_SKILL_VERSION }] };
  const fixedInput = { inputVersion: '1.0.0' as const, task: { currentInput: '写一张告示', topic: 'mailing', maxModelCalls: 6 }, messages: [{ role: 'user' as const, content: '写一张告示' }], conversationRevisionId: null, conversationGeneration: null };
  const compiled = compile(solution, rules, registry, { fixedInput }); if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  const prepared = PreparedRunSchema.parse({ ...fixturePreparedRun, input: fixedInput, program: compiled.program, bindings: solution.bindings, contextMeasurement: 'wireMessages', limits: rules.limits });
  const skills = options.skills === undefined ? structuredClone(SKILLS) : options.skills;
  const port = new MemorySessionPort({ identity, initial: initial(), ...(skills ? { skills } : {}) });
  const requests: Message[][] = [], responses = [...options.responses], runtime = createRuntimeService();
  const started = runtime.start(prepared, dependencies({}, { sessionPort: port, capabilities: registry, tools: tools(skills ?? []),
    model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request, context) { const callId = `m${requests.length + 1}`; requests.push(structuredClone(request.messages)); if (skills) options.change?.(skills); record(context, callId, 'sent'); record(context, callId, 'completed'); return { callId, ...responses.shift()! }; } } }));
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  const report = await runtime.wait(started.value.runId);
  return { port, requests, report, code: report.diagnostics.at(-1)?.code, system: (index: number) => requests[index]!.find(message => message.role === 'system')?.content ?? '', evidence: runtime.getExecutionEvidence(started.value.runId)! };
}
const original = passed.agents[0]!.flow.nodes.find(node => node.kind === 'system.prompt')!.config.text as string;

describe('Skill 清单', () => {
  it('把名称和用途接在系统提示后面，正文不在里面', async () => {
    const result = await run({ responses: [answer('我看到两份 Skill。')] });
    expect(result.report.status).toBe('completed');
    expect(result.system(0)).toBe(`${original}\n\n${skillListText(SKILLS)}`);
    expect(result.system(0)).toContain('- notice-card：把资料写成告示。'); expect(result.system(0)).toContain('- faq-card：把资料写成问答。');
    for (const skill of SKILLS) expect(JSON.stringify(result.requests[0])).not.toContain(skill.body.split('\n')[0]);
  });
  it('可用列表是空的：系统提示原样发出去', async () => {
    const result = await run({ responses: [answer('没有 Skill。')], skills: [] });
    expect(result.report.status).toBe('completed'); expect(result.system(0)).toBe(original); expect(result.system(0)).not.toContain(SKILL_LIST_INTRO);
  });
  it('这一关没有可用列表：组件报错，运行停下', async () => {
    const result = await run({ responses: [answer('不会走到这里')], skills: null });
    expect(result.report.status).toBe('failed'); expect(result.code).toBe(SKILL_READ_ERROR.unavailable); expect(result.requests).toHaveLength(0);
  });
  it('一次运行里只问一次可用列表：中途改了 Skill，后面的请求还是开始时那一份', async () => {
    const result = await run({ responses: [asks(read('t1', 'notice-card')), answer('告示写好了。')], change: skills => { skills[0]!.description = '改过的用途'; skills.pop(); } });
    expect(result.report.status).toBe('completed'); expect(result.port.skillReads).toBe(1);
    expect(result.system(1)).toBe(result.system(0)); expect(result.system(1)).toContain('- faq-card：把资料写成问答。'); expect(result.system(1)).not.toContain('改过的用途');
  });
});
describe('read_skill', () => {
  it('读了才有正文：第一次请求只有清单，第二次请求带着读回来的正文', async () => {
    const result = await run({ responses: [asks(read('t1', 'notice-card')), answer('告示写好了。')] });
    expect(result.report.status).toBe('completed'); expect(result.requests).toHaveLength(2);
    expect(JSON.stringify(result.requests[0])).not.toContain('先读资料，再写三条');
    const tool = result.requests[1]!.find(message => message.role === 'tool')!;
    // 回传给模型的只有名称和正文，摘要和调用编号不发。
    expect(JSON.parse(tool.content!)).toEqual({ skill: 'notice-card', body: SKILLS[0]!.body });
    expect(JSON.stringify(result.requests[1])).not.toContain('先读资料，再出三道');
    expect(result.port.readHistory().groups.map(group => group.kind)).toEqual(['toolBatch', 'answer']);
  });
  it('名称不对：结果是一条错误，运行继续，模型可以改', async () => {
    const result = await run({ responses: [asks(read('t1', 'notice')), asks(read('t2', 'notice-card')), answer('告示写好了。')] });
    expect(result.report.status).toBe('completed');
    const [wrong, right] = result.requests[2]!.filter(message => message.role === 'tool');
    expect(JSON.parse(wrong!.content!)).toMatchObject({ error: { code: SKILL_READ_ERROR.notFound } }); expect(JSON.parse(right!.content!)).toMatchObject({ skill: 'notice-card' });
    expect(result.report.budget.toolCalls).toBe(2);
  });
  it('重复读同一份：照样返回正文，每次都算一次工具调用', async () => {
    const result = await run({ responses: [asks(read('t1', 'faq-card')), asks(read('t2', 'faq-card')), answer('问答写好了。')] });
    expect(result.report.status).toBe('completed'); expect(result.report.budget.toolCalls).toBe(2);
    expect(result.requests[2]!.filter(message => message.role === 'tool').map(message => JSON.parse(message.content!))).toEqual([{ skill: 'faq-card', body: SKILLS[1]!.body }, { skill: 'faq-card', body: SKILLS[1]!.body }]);
  });
  it('不接“Skill 清单”也能读：工具和组件是分开的两处', async () => {
    const result = await run({ responses: [asks(read('t1', 'notice-card')), answer('告示写好了。')], list: false });
    expect(result.report.status).toBe('completed'); expect(result.system(0)).toBe(original); expect(result.port.skillReads).toBe(0);
  });
  it('工具次数用完：和读网页一样，运行按现有规则停下', async () => {
    const result = await run({ responses: [asks(read('t1', 'notice-card'), read('t2', 'faq-card')), asks(read('t3', 'notice-card'), read('t4', 'faq-card')), asks(read('t5', 'notice-card'))] });
    expect(result.report.status).not.toBe('completed'); expect(result.code).toBe('TOOL_REQUEST_LIMIT'); expect(result.report.budget.toolCalls).toBe(4);
  });
});
