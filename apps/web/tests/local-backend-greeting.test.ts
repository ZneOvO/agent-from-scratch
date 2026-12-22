// 第一关任务 1 的招呼（level-01-redesign-spec.md 第四节）：真的调用一次模型，但是不算一次运行。
import { afterEach, expect, it } from 'vitest';
import type { CanvasRunView } from '@agent-learning/contracts';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { CanvasConnectionController, canvasConnectionApi } from '../src/credentials/connection-controller';
import { GREETING } from '../src/credentials/greeting';
import type { GreetingResult } from '../src/credentials/greeting';
import { createBrowserBridge } from '../src/local-backend/browser-bridge';
import { demoBackend } from './demo-fixture';
import { dummySecret, fixtureConnection, localBackendFixture, uniqueDatabase } from './local-backend-fixture';
import type { LocalFixtureOptions } from './local-backend-fixture';

const closers: (() => Promise<unknown> | unknown)[] = [];
afterEach(async () => { for (const close of closers.splice(0).reverse()) await close(); });
async function page(options: LocalFixtureOptions = {}) { const h = await localBackendFixture(options); closers.push(h.close); return h; }
/** 服务商回一个出错的状态码。 */
const refusing = (status: number, reply: object): LocalFixtureOptions => ({ backend: { host: credentials => createTestIntegrations(credentials, { dispatch: async request => {
  request.onSent();
  return { status, headers: { 'content-type': 'application/json' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(reply)); } }, close: async () => {} };
} }) } });

it('用刚接好的连接发一条很短的消息，回话真的来自模型，写着是哪个型号', async () => {
  const h = await page({ behavior: { answer: () => '听得到，您请说。' } }), { target } = await h.connect(); expect(h.counts().model).toBe(0);
  expect(await h.ok<GreetingResult>('/canvas/connection-greet', target)).toEqual({ ok: true, reply: '听得到，您请说。', model: fixtureConnection.model });
  expect(h.counts()).toEqual({ model: 1, tool: 0 });
  // 只有这一句，不带工具，也不带画布上的任何东西。
  const sent = h.requests.find(request => request.method === 'POST')!.body!; expect(sent.messages).toEqual([{ role: 'user', content: GREETING }]); expect(sent.tools ?? []).toEqual([]);
});
it('不算一次运行：没有运行记录，练习没有进度，这一关也没有通过', async () => {
  const h = await page({ behavior: { answer: () => '听得到。' } }), { target } = await h.connect(); await h.ok('/canvas/connection-greet', target);
  expect((await h.ok<{ run: CanvasRunView | null }>('/canvas/latest-attempt', { canvasVersion: '2.0.0', workspaceId: h.workspaceId, levelId: 'connect-model', scope: { kind: 'teaching', round: 1 } })).run).toBeNull();
  expect(await h.ok('/canvas/levels/connect-model/tasks')).toMatchObject({ passed: false, teaching: { completedRounds: 0 } });
});
it.each([
  [401, { error: { message: 'Invalid API key' } }, 'CREDENTIAL_INVALID'], [402, { error: { message: 'Insufficient Balance' } }, 'BALANCE_INSUFFICIENT'], [429, { error: { message: 'Too many requests' } }, 'PROVIDER_RATE_LIMIT'],
] as const)('服务商回 %i：说得出是什么毛病，连接照旧留着，不用重新填 key', async (status, reply, code) => {
  const h = await page(refusing(status, reply)), { target } = await h.connect(), result = await h.ok<GreetingResult>('/canvas/connection-greet', target);
  expect(result.ok).toBe(false); expect(!result.ok && result.diagnostics[0]!.code).toBe(code); expect(JSON.stringify(result)).not.toContain(dummySecret);
  expect((await h.ok('/canvas/connection-status', target)).binding.state).toBe('bound');
}, 60_000);
it('线通了可是一个字都没回，不算打通；回得太长只留前面一段；回话里有 key 就遮掉', async () => {
  let said = '  '; const h = await page({ behavior: { answer: () => said } }), { target } = await h.connect(), dial = () => h.ok<GreetingResult>('/canvas/connection-greet', target);
  expect(await dial()).toMatchObject({ ok: false, diagnostics: [{ code: 'GREETING_EMPTY' }] });
  said = '好'.repeat(500); const long = await dial(); expect(long.ok && [...long.reply].length).toBe(201); expect(long.ok && long.reply.endsWith('…')).toBe(true);
  said = `您的 key 是 ${dummySecret}`; const leaky = await dial(); expect(leaky.ok).toBe(true); expect(JSON.stringify(leaky)).not.toContain(dummySecret);
});
it('没接好、或者换过连接的旧线，打不出去，也不会去问模型', async () => {
  const h = await page(), { target } = await h.connect(); await h.ok('/canvas/connection-unbind', target);
  expect((await h.send('/canvas/connection-greet', target)).status).not.toBe(200); expect((await h.send('/canvas/connection-greet', { ...target, selectionVersion: 99 })).status).not.toBe(200); expect(h.counts().model).toBe(0);
});
it('页面的连接控制器：没连上时不打；打的时候算忙；打不通也还连着', async () => {
  let answer = '在的。'; const h = await page({ behavior: { answer: () => answer } }), bridge = createBrowserBridge({ backend: h.backend, databaseName: uniqueDatabase(), pickFile: async () => null, download: () => {} }); closers.push(() => bridge.dispose());
  const controller = new CanvasConnectionController(h.api, canvasConnectionApi(h.transport), bridge); await controller.initialize(h.session.sessionId);
  expect(await controller.greet()).toMatchObject({ ok: false }); expect(h.counts().model).toBe(0);
  await controller.bind(dummySecret, false); expect(h.counts().model).toBe(0);
  const dialing = controller.greet(); expect(controller.snapshot().busy).toBe(true); expect(await dialing).toMatchObject({ ok: true, reply: '在的。' }); expect(controller.snapshot()).toMatchObject({ busy: false, ready: true });
  answer = ''; expect(await controller.greet()).toMatchObject({ ok: false, diagnostics: [{ code: 'GREETING_EMPTY' }] }); expect(controller.snapshot().ready).toBe(true);
});
it('演示里也走这一条，回话是预设好的，没有真的模型', async () => {
  const h = demoBackend(); closers.push(() => h.close()); await h.connect();
  const { workspaceId } = await h.ok('/canvas/workspace'), { sessionId } = await h.ok('/sessions', { protocolVersion: (await h.ok('/health')).protocolVersion });
  const scope = await h.ok('/canvas/connection-scope', { workspaceId, sessionId, documentKey: 'greeting' }), target = { ...scope, bindingId: 'model', selectionVersion: 1 };
  const connection = { id: 'model', provider: 'deepseek', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: {} };
  await h.ok('/canvas/connection', { target, connection }); await h.ok('/canvas/connection-bind', { target, connection, secret: 'demo-placeholder-key' });
  expect(await h.ok('/canvas/connection-greet', target)).toMatchObject({ ok: true, reply: '听得到，线路很清楚。您请说。' }); expect(h.requests.map(request => request.messages)).toEqual([[{ role: 'user', content: GREETING }]]);
});
