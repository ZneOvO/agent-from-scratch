import { afterEach, expect, it, vi } from 'vitest';
import { webpageDigest } from '../../../packages/integrations/src/webpage';
import { CANVAS_LEVEL_IDS, TOOL_LETTERS } from '../../../packages/levels/src/canvas-tasks';
import { ORIGINAL_WEBPAGES } from '../../../packages/levels/src/course-webpages';
import { FORWARDING_CHAIN } from '../../../packages/levels/src/forwarding-chain';
import { fixtureDispatcher, fixtureModel } from '../../../tests/fixtures/canvas';
import { sse, vendorChunk } from '../../../packages/integrations/tests/fixtures';
import { dummySecret, localBackendFixture } from './local-backend-fixture';

const closers: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const close of closers.splice(0).reverse()) await close(); vi.unstubAllGlobals(); });
async function setup(options: Parameters<typeof localBackendFixture>[0] = {}) { const h = await localBackendFixture(options); closers.push(h.close); return h; }

it('plays levels 1–4 from start to finish through the page-side backend, unlocking each level in order', async () => {
  const h = await setup(); await h.connect();
  // 一开始只有第一关能进。
  expect(await Promise.all(CANVAS_LEVEL_IDS.map(async id => (await h.catalog(id)).available))).toEqual([true, false, false, false]);
  for (const [index, levelId] of CANVAS_LEVEL_IDS.entries()) {
    const result = await h.pass(levelId);
    // 测试替身的来源是 test：方法算做完，但不算真正通关（真正通关要求来源是 real，见下面的用例）。
    expect(result.judgment).toMatchObject({ outcome: 'success', methodCompleted: true, levelCompleted: false });
    expect((await h.ok(`/canvas/levels/${levelId}/last-passed`)).completion).toMatchObject({ levelId });
    const next = CANVAS_LEVEL_IDS[index + 1];
    if (next) expect((await h.catalog(next)).available).toBe(true);
  }
  expect(h.counts().model).toBeGreaterThan(0); expect(h.counts().tool).toBeGreaterThan(0);
}, 120_000);

// 下面的用例走默认的真实宿主（来源 real）：模型请求和课程网页库都经过全局 fetch，这里把全局 fetch 换成假的。
// 页面上线后走的就是这条路，区别只是 fetch 是真的。
function stubNetwork(wire: ReturnType<typeof fixtureDispatcher>, library = 'https://course.example/webpage-library/') {
  const pages = ORIGINAL_WEBPAGES.map(({ url }, index) => {
    // 转寄资料的假快照带着真的“见另一份”那一段：下一份的网址只有读了才看得到。
    const reference = FORWARDING_CHAIN.find(material => material.url === url)?.reference;
    const body = { title: `Fixture snapshot ${index + 1}`, textContent: `${reference ? `${reference}\n\n` : ''}${'Official static fixture body with complete source facts. '.repeat(24).trim()}`, blocks: [] };
    return { url, file: `page-${index + 1}.json`, snapshot: { snapshotVersion: 1, source: 'placeholder', url, finalUrl: url, redirectChain: [], ...body, contentDigest: webpageDigest(body), capturedAt: '2026-01-01T00:00:00.000Z' } };
  });
  const seen: { url: string; authorization: string | null; credentials: string | undefined }[] = [];
  const fake: typeof fetch = async (input, init) => {
    const url = String(input); seen.push({ url, authorization: new Headers(init?.headers).get('authorization'), credentials: init?.credentials });
    if (url === `${library}index.json`) return Response.json({ snapshotVersion: 1, pages: pages.map(({ url, file }) => ({ url, file })) });
    const page = pages.find(item => url === `${library}${item.file}`);
    if (page) return Response.json(page.snapshot);
    if (url !== `${fixtureModel.endpoint}/chat/completions` || init?.method !== 'POST') throw new TypeError(`Unexpected request: ${url}`);
    const inner = await wire.dispatch({ method: 'POST', url: new URL(url), body: String(init.body), onSent() {} } as unknown as Parameters<typeof wire.dispatch>[0]);
    const iterator = inner.body[Symbol.asyncIterator]();
    return new Response(new ReadableStream<Uint8Array>({ async pull(controller) { const item = await iterator.next(); if (item.done) controller.close(); else controller.enqueue(new Uint8Array(item.value)); } }), { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
  };
  vi.stubGlobal('fetch', fake);
  return { seen, library };
}

it('completes and unlocks levels 1–4 with the real host: model calls and the course webpage library go through fetch, the key only to the model endpoint', async () => {
  const wire = fixtureDispatcher(), network = stubNetwork(wire);
  const h = await setup({ realHost: true, backend: { webpageLibraryUrl: network.library } }); await h.connect();
  expect((await h.ok('/canvas/workspace')).origin).toBe('real');
  for (const levelId of CANVAS_LEVEL_IDS) {
    const result = await h.pass(levelId);
    expect(result.judgment).toMatchObject({ outcome: 'success', methodCompleted: true, levelCompleted: true });
    expect((await h.ok(`/canvas/levels/${levelId}/progress?workspaceId=${h.workspaceId}&methodHash=${encodeURIComponent(result.progress.methodHash)}`))).toMatchObject({ origin: 'real', methodCompleted: true });
  }
  const model = network.seen.filter(item => item.url.startsWith(fixtureModel.endpoint)), others = network.seen.filter(item => !item.url.startsWith(fixtureModel.endpoint));
  expect(model.length).toBeGreaterThan(0); expect(model.every(item => item.authorization === `Bearer ${dummySecret}` && item.credentials === 'omit')).toBe(true);
  // 读课程网页库时不带 key。
  expect(others.some(item => item.url.endsWith('index.json'))).toBe(true); expect(others.every(item => item.authorization === null)).toBe(true);
  // 页面能读到的任何接口返回里都没有 key。
  const run = (await h.ok(`/canvas/levels/build-loop/last-passed`)).completion.acceptedCases[0].runId;
  expect(JSON.stringify([await h.ok(`/runs/${run}`), await h.ok(`/runs/${run}/evidence`), await h.ok('/session')])).not.toContain(dummySecret);
}, 120_000);

it('fails the run with a plain reason when the model reads a webpage that is not in the course library', async () => {
  const wire = fixtureDispatcher({ toolUrl: 'https://yizhan.example/cabinet/not-in-the-library' }), network = stubNetwork(wire);
  const h = await setup({ realHost: true, backend: { webpageLibraryUrl: network.library } }); await h.connect();
  await h.pass('compose-messages');
  // 第三关练习：模型要读的网址库里没有。工具调用失败，按现行规则这次运行算失败，不能评测。
  const finished = await h.run(h.request('call-tools', { kind: 'teaching', round: 1, currentInput: TOOL_LETTERS.mailing.text, history: [] }));
  expect(finished).toMatchObject({ status: 'failed', eligibility: { eligible: false, code: 'CALL_EVIDENCE_INCOMPLETE' } });
  expect(finished.report?.calls.find(call => call.kind === 'tool')).toMatchObject({ status: 'incomplete', error: { code: 'WEBPAGE_HTTP_ERROR' } });
  // 学习者看到的原因说的是工具调用没成功，而不是"记录没保存"。
  expect(finished.eligibility.message).toContain('有一次工具调用没有成功'); expect(finished.report?.diagnostics.at(-1)?.message).toContain('有一次工具调用没有成功');
  // 库里没有就是没有：不会为这个网址联网。
  expect(network.seen.some(item => item.url.includes('not-in-the-library'))).toBe(false);
  expect((await h.catalog('call-tools')).teaching).toMatchObject({ completedRounds: 0 });
}, 120_000);

it('runs, stores and evaluates a reply that uses the whole output token limit, without changing the limits saved with the run', async () => {
  const tokens = 8192, bytes = new TextEncoder().encode(sse(...Array.from({ length: tokens }, () => vendorChunk('字')), vendorChunk('', 'stop'), '[DONE]'));
  vi.stubGlobal('fetch', (async () => { let at = 0; return new Response(new ReadableStream<Uint8Array>({ pull(controller) { if (at >= bytes.length) controller.close(); else { controller.enqueue(bytes.slice(at, at + 16_384)); at += 16_384; } } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } }); }) satisfies typeof fetch);
  const h = await setup({ realHost: true }); await h.connect();
  const finished = await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: '写一段很长的回答。', history: [] }));
  expect(finished).toMatchObject({ status: 'completed', eligibility: { eligible: true } });
  expect(finished.report?.outputs.result).toBe('字'.repeat(tokens));
  // 这两个数会进入方案身份。改了它们，以前通过的方案就不能恢复，所以放宽模型回复时不能动它们。
  expect(finished.method.limits).toMatchObject({ maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024 });
  expect((await h.evaluate(finished.runId)).judgment).toMatchObject({ outcome: 'success', teachingPassed: true });
}, 60_000);
