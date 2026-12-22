// 第四关画布上的循环带进第五、六关以后，存消息的两种做法各走各的：
// 这一圈新添的几条接在后面，整叠的整份换掉。真的跑一遍，看发给她的消息有没有少、有没有重。
import { describe, expect, it } from 'vitest';
import { PreparedRunSchema, SessionHistorySchema, SessionInputSchema, summaryMessage } from '@agent-learning/contracts';
import type { Message, ModelResponse, SessionContextArchive, SolutionSpec, ToolRequest } from '@agent-learning/contracts';
import { compile, withCompactionOptions } from '../../packages/authoring/src';
import { createCapabilityRegistry } from '../../packages/capabilities/src';
import { fixturePreparedRun } from '../../packages/contracts/fixtures';
import { contextManagementDefinition, contextReference, sessionControlRules, sessionFixedInput } from '../../packages/levels/src';
import { createRuntimeService } from '../../packages/runtime/src';
import { sessionDigest } from '../../packages/runtime/src/session';
import { MemorySessionPort } from '../../packages/runtime/testing';
import { dependencies, record } from '../../packages/runtime/tests/fixtures';
import { playerSessionSolution } from '../fixtures/level06/player';

const registry = createCapabilityRegistry(), passed = playerSessionSolution();
const identity = { workspaceId: 'workspace', agentSessionId: 'session', runChainId: 'chain', runLeaseFence: 1, configurationFingerprint: 'a'.repeat(64) };
const user = (content: string): Message => ({ role: 'user', content });
const input = (id: string, kind: 'initial' | 'supplement', text: string, runId: string | null = null) => SessionInputSchema.parse({ inputId: id, commandId: `command-${id}`, workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, kind, source: 'manual', text, revision: 0, sequence: 1, state: 'pending', acceptedAt: '2026-12-22T00:00:00.000Z', runId, consumedByRunId: null, effectiveCallId: null });
const wanted = (id: string): ToolRequest => ({ id, type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://yizhan.example/post"}' } });
const reply = (text: string | null, inputTokens: number | null = null, ...tools: string[]): Omit<ModelResponse, 'callId'> => ({ message: { role: 'assistant', content: text, ...(tools.length ? { tool_calls: tools.map(wanted) } : {}) }, completion: 'complete', finishReason: tools.length ? 'tool_calls' : 'stop', usage: inputTokens === null ? null : { inputTokens, outputTokens: 1, totalTokens: inputTokens + 1 } });
/** 工具结果的正文写着是第几张单子要的，一眼看得出重没重。 */
const page = (id: string): Message => ({ role: 'tool', tool_call_id: id, content: JSON.stringify({ body: `资料 ${id}` }) });

async function run(options: { solution: SolutionSpec; level: 5 | 6; replies: Omit<ModelResponse, 'callId'>[]; /** 第几次叫她的时候送来一条补充。 */ supplements?: Record<number, string>; before?: Message[]; window?: number }) {
  const rules = options.level === 5 ? sessionControlRules(5, 6, options.solution) : contextManagementDefinition.rules(4, 6, options.solution);
  const fixedInput = options.level === 5 ? sessionFixedInput('mailing', '任务') : contextManagementDefinition.fixedInput('notice', '任务', 4);
  const compiled = compile(options.solution, rules, registry, { fixedInput }); if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  const { contextWindowTokens: _window, ...limits } = rules.limits;
  const prepared = PreparedRunSchema.parse({ ...fixturePreparedRun, input: fixedInput, program: compiled.program, bindings: options.solution.bindings, contextMeasurement: 'wireMessages', limits: { ...limits, ...(options.window ? { contextWindowTokens: options.window } : {}) } });
  const groups = (options.before ? [options.before] : []).map(messages => ({ ...identity, runId: 'earlier', messageGroupId: 'g1', callId: 'earlier-0', kind: 'answer' as const, messages, inputIds: ['earlier-input'], sourceCallIds: ['earlier-0'], parentGroupIds: [], contentDigest: sessionDigest(messages) }));
  const context: SessionContextArchive = { version: 0, applied: [], compactions: [], usage: null, runs: [] };
  const port = new MemorySessionPort({ identity, initial: input('initial', 'initial', '任务'), ...(groups.length ? { history: SessionHistorySchema.parse({ workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, revision: 1, groups, messages: options.before, unverifiableGroupIds: [] }) } : {}), ...(options.level === 6 ? { context } : {}) });
  const requests: Message[][] = [], replies = [...options.replies], runtime = createRuntimeService();
  const started = runtime.start(prepared, dependencies({}, { sessionPort: port, capabilities: registry,
    tools: { origin: 'test', invokeTool: async (_binding, request) => ({ status: 'success', tool_call_id: request.request.id, callId: `tool-${request.request.id}`, value: { body: `资料 ${request.request.id}` } }) },
    model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request, call) {
      const callId = `m${requests.length + 1}`, late = options.supplements?.[requests.length + 1]; requests.push(structuredClone(request.messages)); record(call, callId, 'sent');
      if (late) port.submit(input(`late-${requests.length}`, 'supplement', late, runId));
      return { ...structuredClone(replies.shift()!), callId };
    } } }));
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  const runId: string = started.value.runId, report = await runtime.wait(runId);
  expect(report.status, JSON.stringify(report.diagnostics)).toBe('completed');
  return { requests, port };
}

describe('第四关的循环带进第五关', () => {
  it('工具这一圈的补充接在新添的几条后面；最终回答的补充跟着整叠换，都只有一份', async () => {
    const { requests } = await run({ solution: passed, level: 5, supplements: { 1: '工具这一圈的补充', 2: '回答以后的补充' }, replies: [reply(null, null, 'a', 'b'), reply('第一次回答'), reply('改好了')] });
    const first = requests[0]!; expect(first.at(-1)).toEqual(user('任务'));
    const second = [...first, reply(null, null, 'a', 'b').message, page('a'), page('b'), user('工具这一圈的补充')]; expect(requests[1]).toEqual(second);
    expect(requests[2]).toEqual([...second, reply('第一次回答').message, user('回答以后的补充')]);
  });
  it('没有补充时，一圈接一圈地加，前面的一条不动', async () => {
    const { requests } = await run({ solution: passed, level: 5, replies: [reply('先看这份', null, 'a'), reply(null, null, 'b'), reply('写好了')] });
    const second = [...requests[0]!, reply('先看这份', null, 'a').message, page('a')]; expect(requests[1]).toEqual(second);
    expect(requests[2]).toEqual([...second, reply(null, null, 'b').message, page('b')]);
  });
});
describe('第四关的循环带进第六关', () => {
  it('六轮的参考方案都编译得过', () => {
    for (const round of [1, 2, 3, 4, 5, 6]) {
      const solution = contextReference(passed, round), rules = contextManagementDefinition.rules(round, 6, solution), fixedInput = contextManagementDefinition.fixedInput('notice', '任务', round);
      const compiled = compile(solution, rules, registry, { fixedInput }); expect(compiled.ok, `第 ${round} 轮：${JSON.stringify(compiled.diagnostics)}`).toBe(true);
    }
  });
  it('转圈中间压缩：便签和近期内容整份换掉，旧内容不留；压缩以后这一圈新添的照样接在后面', async () => {
    const solution = withCompactionOptions(contextReference(passed, 4), { instructions: '写便签', keepRecentTokens: 0, keepUserMessages: false });
    const { requests, port } = await run({ solution, level: 6, window: 1000, before: [user('以前问的'), { role: 'assistant', content: '以前答的' }], replies: [reply(null, 900, 'a'), reply('便签'), reply(null, 100, 'b'), reply('写好了', 100)] });
    expect(port.compactions).toHaveLength(1);
    const [first, , after, last] = requests as [Message[], Message[], Message[], Message[]];
    expect(first).toEqual(expect.arrayContaining([user('以前问的'), user('任务')]));
    expect(after).toContainEqual(summaryMessage('便签')); expect(after).not.toContainEqual(user('以前问的')); expect(after).not.toContainEqual(page('a'));
    expect(last).toEqual([...after, reply(null, 100, 'b').message, page('b')]);
  });
});
