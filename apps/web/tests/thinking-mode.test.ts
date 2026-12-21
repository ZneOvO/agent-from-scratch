// 开着思考模式走完课程。假线路照 DeepSeek 的文档办事：每次先思考再回答；
// 请求带工具时，以前每一条模型消息都要有 reasoning_content，少一条就报 400。
import { afterEach, describe, expect, it } from 'vitest';
import type { Message, ModelBinding } from '@agent-learning/contracts';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import type { Dispatcher } from '../../../packages/integrations/testing';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
import { CANVAS_LEVEL_IDS } from '../../../packages/levels/src/canvas-tasks';
import { fixtureDispatcher, fixtureModel } from '../../../tests/fixtures/canvas';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { compactionOptions, withCompactionOptions } from '../../../packages/authoring/src';
import { compactionDefinition, compactionPackage, compactionReference, compactionRule } from '../../../tests/fixtures/session-level/compaction';
import { dummySecret, fixtureConnection, localBackendFixture } from './local-backend-fixture';
import { modelCallTexts } from '../src/components/ModelReply';

const closers: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const close of closers.splice(0).reverse()) await close().catch(() => undefined); });

const THOUGHT = '先看看任务要什么，再决定要不要读资料。';
interface StrictBody { messages: (Message & { reasoning_content?: string })[]; tools?: unknown[]; thinking?: { type: string }; reasoning_effort?: string }
/** 思考强度很高时的一次思考：约 3 万 token 的英文，10 万字。 */
const LONG = 'think '.repeat(16_667);
function strict(inner: Dispatcher, thought = THOUGHT) {
  const bodies: StrictBody[] = [], refused: StrictBody[] = [], encoder = new TextEncoder();
  const dispatch: Dispatcher = async request => {
    if (request.method !== 'POST') return inner(request);
    const body = JSON.parse(request.body!) as StrictBody; bodies.push(body);
    if (body.thinking?.type === 'disabled') return inner(request);
    if (body.tools?.length && body.messages.some(message => message.role === 'assistant' && typeof message.reasoning_content !== 'string')) {
      refused.push(body); request.onSent();
      return { status: 400, headers: { 'content-type': 'application/json' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode('{}'); } }, close: async () => {} };
    }
    const response = await inner(request);
    return { ...response, body: { async *[Symbol.asyncIterator]() {
      for (const reasoning_content of thought.length > 100 ? [thought] : thought) yield encoder.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { role: 'assistant', content: null, reasoning_content }, finish_reason: null }] })}\n\n`);
      yield* response.body;
    } } };
  };
  return { bodies, refused, dispatch };
}
const thinkingOptions: ModelBinding['options'] = { thinking: 'enabled', reasoningEffort: 'high' };

describe('开着思考模式', () => {
  it('第 1–4 关从头到尾都能通过，思考一条不少地传回去', async () => {
    const wire = strict(fixtureDispatcher().dispatch), options = fixtureModel.options as ModelBinding['options'], before = { ...options };
    Object.assign(options, thinkingOptions);
    try {
      const h = await localBackendFixture({ backend: { host: credentials => createTestIntegrations(credentials, { dispatch: wire.dispatch }) } }); closers.push(h.close);
      await h.connect(dummySecret, { ...fixtureConnection, options: { ...thinkingOptions } as never });
      let last;
      for (const levelId of CANVAS_LEVEL_IDS) { last = await h.pass(levelId); expect(last.judgment).toMatchObject({ outcome: 'success', methodCompleted: true }); }
      expect(wire.refused).toEqual([]); expect(wire.bodies.every(body => body.thinking?.type === 'enabled' && body.reasoning_effort === 'high')).toBe(true);
      // 循环的后几次请求里，带工具请求的那条消息原样带着思考。
      const returned = wire.bodies.flatMap(body => body.messages).filter(message => message.role === 'assistant' && message.tool_calls?.length);
      expect(returned.length).toBeGreaterThan(0); expect(returned.every(message => message.reasoning_content === THOUGHT)).toBe(true);
      // 页面上思考和回答分开，回答里没有混进思考。
      const runId = (await h.ok('/canvas/levels/build-loop/last-passed')).completion.acceptedCases[0].runId as string;
      const calls = modelCallTexts((await h.watch(runId)).flatMap(observation => observation.events));
      expect(calls.length).toBeGreaterThan(1); expect(calls.every(call => call.reasoning === THOUGHT && !call.text.includes(THOUGHT))).toBe(true);
    } finally { for (const key of Object.keys(options)) Reflect.deleteProperty(options, key); Object.assign(options, before); }
  }, 120_000);

  it('第五关：会话里存着思考，下一次运行接着带上；中途才打开思考也不会被拒绝', async () => {
    const inner = sessionWire({ steps: [{ text: '关着思考时的回答' }, { urls: [BUILD_LOOP_URLS.mailing] }, { text: '读完了' }, { text: '接着说' }] }), wire = strict(inner.dispatch);
    const page = await sessionPage({ wire: inner, backend: { host: credentials => createTestIntegrations(credentials, { dispatch: wire.dispatch }) } }); closers.push(() => page.close());
    await page.control.create('A', 'mailing');
    await page.runTask(await page.configure(), '先说一句话');
    const solution = sessionSolution(); for (const binding of solution.bindings) if (binding.kind === 'model') binding.options = { ...thinkingOptions };
    const thinking = await page.configure(solution);
    await page.runTask(thinking, '读寄信那一页'); await page.runTask(thinking, '再说一句');
    expect(wire.refused).toEqual([]); expect(page.control.getSnapshot().run).toMatchObject({ status: 'completed' });
    const history = (await page.store.read(page.workspaceId, page.control.getSnapshot().selectedSession!)).history.messages.filter(message => message.role === 'assistant');
    expect(history.map(message => [message.content, message.reasoning_content])).toEqual([['关着思考时的回答', undefined], [null, THOUGHT], ['读完了', THOUGHT], ['接着说', THOUGHT]]);
    // 打开思考以前的那一条补成空的，别的原样。
    expect(wire.bodies.at(-1)!.messages.filter(message => message.role === 'assistant').map(message => message.reasoning_content)).toEqual(['', THOUGHT, THOUGHT]);
  }, 60_000);
  it('第四关：每次都想 10 万字，也能读完资料通过', async () => {
    const wire = strict(fixtureDispatcher().dispatch, '想'.repeat(100_000)), options = fixtureModel.options as ModelBinding['options'], before = { ...options };
    Object.assign(options, thinkingOptions);
    try {
      const h = await localBackendFixture({ backend: { host: credentials => createTestIntegrations(credentials, { dispatch: wire.dispatch }) } }); closers.push(h.close);
      await h.connect(dummySecret, { ...fixtureConnection, options: { ...thinkingOptions } as never });
      for (const levelId of CANVAS_LEVEL_IDS) expect((await h.pass(levelId)).judgment).toMatchObject({ outcome: 'success', methodCompleted: true });
      expect(Math.max(...wire.bodies.map(body => new TextEncoder().encode(JSON.stringify(body)).length))).toBeGreaterThan(512 * 1024);
    } finally { for (const key of Object.keys(options)) Reflect.deleteProperty(options, key); Object.assign(options, before); }
  }, 120_000);
  it('会话里攒了 100 万字思考，照样能接着聊，也能压缩；写摘要时只带用过工具的那几条思考', async () => {
    // 每一步都报一个小的用量：不报的话，教学窗口按字数估，五份资料早就放不下了。这里要看的是思考，不是窗口。
    const usage = { input: 100, output: 10 }, steps = [...Array.from({ length: 5 }, () => [{ urls: [BUILD_LOOP_URLS.mailing], reasoning: LONG, usage }, { text: '读完了', reasoning: LONG, usage }]).flat(), { text: '都读过了' }, { text: '接着说', reasoning: LONG, usage }];
    const wire = sessionWire({ steps }), base = compactionReference(sessionSolution(), 2), solution = withCompactionOptions(base, { ...compactionOptions(base)!, keepRecentTokens: 0 });
    for (const binding of solution.bindings) if (binding.kind === 'model') binding.options = { ...thinkingOptions };
    const page = await sessionPage({ wire, extraLevel: { definition: compactionDefinition, package: compactionPackage, rule: compactionRule }, levelId: 'test-compaction', solution }); closers.push(() => page.close());
    await page.control.create('公告', 'notice'); const configuration = await page.configure(solution);
    for (let at = 0; at < 5; at++) { await page.runTask(configuration, `第 ${at + 1} 件事`); expect(page.run()!.status).toBe('completed'); }
    const thoughts = (messages: readonly Message[]) => messages.flatMap(message => message.role === 'assistant' && message.reasoning_content ? [message] : []);
    expect(thoughts(page.archive().history.messages).map(message => message.reasoning_content!.length).reduce((a, b) => a + b)).toBeGreaterThan(1_000_000);
    await page.control.compact(configuration); await page.settle();
    expect(page.control.getSnapshot().compaction).toMatchObject({ status: 'completed', reason: null });
    const summary = wire.requests.at(-1)!; expect(thoughts(summary)).toHaveLength(5); expect(thoughts(summary).every(message => message.tool_calls?.length)).toBe(true);
    expect(summary.filter(message => message.role === 'assistant')).toHaveLength(10);
    // 原来的对话一个字没动，压缩以后发的只剩摘要。
    expect(thoughts(page.archive().history.messages)).toHaveLength(10);
    await page.runTask(configuration, '接着说'); expect(page.run()!.status).toBe('completed'); expect(thoughts(wire.requests.at(-1)!)).toEqual([]);
  }, 120_000);
});
