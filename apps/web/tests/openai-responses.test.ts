// 用 OpenAI 走完课程：开着思考，又要用工具。假的 OpenAI 会核对思考和工具请求有没有成对、按原顺序传回，错了就回 400。
import { afterEach, describe, expect, it } from 'vitest';
import type { ModelBinding } from '@agent-learning/contracts';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
import { CANVAS_LEVEL_IDS } from '../../../packages/levels/src/canvas-tasks';
import { fixtureDispatcher, fixtureModel } from '../../../tests/fixtures/canvas';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { openaiDispatcher, OPENAI_SUMMARY } from '../../../tests/fixtures/openai';
import { dummySecret, fixtureConnection, localBackendFixture } from './local-backend-fixture';

const closers: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const close of closers.splice(0).reverse()) await close().catch(() => undefined); });
const GPT = { endpoint: 'https://api.openai.com/v1', model: 'gpt-x', options: { thinking: 'enabled', reasoningEffort: 'high' } as ModelBinding['options'] };

describe('OpenAI，开着思考', () => {
  // 没验证过组织的账号看不到思考摘要，课程照样能过。
  it.each([true, false])('第 1–4 关都能通过（账号验证过组织：%s）', async verified => {
    const wire = openaiDispatcher(fixtureDispatcher().dispatch, { verified }), before = { ...fixtureModel }; Object.assign(fixtureModel, structuredClone(GPT));
    try {
      const h = await localBackendFixture({ backend: { host: credentials => createTestIntegrations(credentials, { dispatch: wire.dispatch }) } }); closers.push(h.close);
      await h.connect(dummySecret, { ...fixtureConnection, provider: 'OpenAI', endpoint: GPT.endpoint, model: GPT.model, options: { ...GPT.options } as never });
      for (const levelId of CANVAS_LEVEL_IDS) expect((await h.pass(levelId)).judgment, levelId).toMatchObject({ outcome: 'success', methodCompleted: true });
      expect([...new Set(wire.refused)]).toEqual(verified ? [] : ['组织没有验证过']);
      // 循环里真的带着加密的思考和工具请求一起传回去过。
      expect(wire.bodies.some(body => body.input.some((item, at) => item.type === 'reasoning' && body.input[at + 1]?.type === 'function_call'))).toBe(true);
      const runId = (await h.ok('/canvas/levels/build-loop/last-passed')).completion.acceptedCases[0].runId as string, { evidence } = await h.ok(`/runs/${runId}/evidence`);
      expect(evidence.modelCalls.every((call: { response: { message: { reasoning?: string } } }) => (call.response.message.reasoning ?? '') === (verified ? OPENAI_SUMMARY : ''))).toBe(true);
    } finally { Object.assign(fixtureModel, before); }
  }, 120_000);

  it('第五关：思考存进会话，下一次运行接着传回；中途从 DeepSeek 换过来也能接着聊', async () => {
    const inner = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing], reasoning: 'DeepSeek 的思考' }, { text: 'DeepSeek 读完了' }, { urls: [BUILD_LOOP_URLS.mailing] }, { text: 'GPT 读完了' }, { text: '接着说' }] }), openai = openaiDispatcher(inner.dispatch);
    const page = await sessionPage({ wire: inner, backend: { host: credentials => createTestIntegrations(credentials, { dispatch: request => request.url.hostname === 'api.deepseek.com' ? inner.dispatch(request) : openai.dispatch(request) }) } }); closers.push(() => page.close());
    await page.control.create('A', 'mailing'); await page.runTask(await page.configure(), '读寄信那一页');
    const solution = sessionSolution(), model = solution.bindings.find(binding => binding.kind === 'model')!; if (model.kind !== 'model') throw Error('model'); Object.assign(model, structuredClone(GPT));
    const { generation } = await page.connect(2, model), gpt = await page.configure(solution, { bindingRefs: solution.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? generation : 0 })) });
    await page.runTask(gpt, '再读一遍'); await page.runTask(gpt, '再说一句');
    expect(openai.refused).toEqual([]); expect(page.control.getSnapshot().run).toMatchObject({ status: 'completed' });
    const kinds = openai.bodies.at(-1)!.input.map(item => String(item.type ?? item.role));
    // 前面是 DeepSeek 的一轮（按文字重写，没有思考），后面是 GPT 自己的一轮（思考在前）。
    expect(kinds.filter(kind => kind !== 'system')).toEqual(['user', 'function_call', 'function_call_output', 'assistant', 'user', 'reasoning', 'function_call', 'function_call_output', 'reasoning', 'message', 'user']);
    expect(JSON.stringify(openai.bodies)).not.toContain('DeepSeek 的思考');
  }, 60_000);
});
