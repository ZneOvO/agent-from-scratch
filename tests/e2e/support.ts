// 端到端测试共用的东西：拦截模型请求、盯住不该出现的请求和报错、常用的界面操作。
import { expect, test as base } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import type { CanvasEvaluationResponse, CanvasGraph, CanvasRunView, CanvasTarget, Message } from '@agent-learning/contracts';
import { demoGraph, demoTeachingGraph } from '../../apps/web/src/demo/graphs';
import { demoScript } from '../../apps/web/src/demo/script';
import type { ReplayReply } from '../../packages/integrations/src/replay';
import { BUILD_LOOP_PROMPTS } from '../../packages/levels/src/build-loop';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../packages/levels/src/canvas-tasks';
import { COMPOSE_INPUTS } from '../../packages/levels/src/compose-messages';
// @ts-expect-error 教学录像脚本也用这个文件，所以它是普通的 mjs。
import { readTutorial as read } from './read-tutorial.mjs';

export const readTutorial = read as (page: Page, level?: string) => Promise<void>;
export const FAKE_KEY = 'e2e-invalid-key-not-real';

export interface ModelRequest { messages: Message[]; tools: unknown[]; model: string; maxTokens: number; authorization: string; url: string }
/** 假的模型服务：默认按演示脚本回答。可以扣住回复，也可以换成别的回答。 */
export class FakeModel {
  readonly requests: ModelRequest[] = [];
  private gate: Promise<void> | undefined;
  private open: (() => void) | undefined;
  answer: ((request: ModelRequest) => ReplayReply | undefined) | undefined;
  /** 之后的请求都等着，直到 release()。 */
  hold() { this.gate = new Promise(resolve => { this.open = resolve; }); }
  release() { this.open?.(); this.gate = undefined; this.open = undefined; }
  async handle(route: Route) {
    const request = route.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = request.postDataJSON();
    const seen: ModelRequest = { messages: body.messages, tools: body.tools ?? [], model: body.model, maxTokens: body.max_tokens, authorization: await request.headerValue('authorization') ?? '', url: request.url() };
    this.requests.push(seen); await this.gate;
    const reply = this.answer?.(seen) ?? demoScript({ messages: seen.messages, tools: seen.tools, model: seen.model }) ?? { text: `没有准备好的回复：${String(seen.messages.at(-1)?.content).slice(0, 80)}` };
    const calls = reply.toolCalls?.map((call, index) => ({ index, id: `e2e-${this.requests.length}-${index}`, type: 'function', function: { name: call.name, arguments: JSON.stringify(call.arguments) } }));
    const frames = [{ delta: calls ? { content: null, tool_calls: calls } : { content: reply.text }, finish_reason: null }, { delta: {}, finish_reason: calls ? 'tool_calls' : 'stop' }];
    // 等回复的时候页面可能已经关了。
    await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: `${frames.map(frame => `data: ${JSON.stringify({ choices: [{ index: 0, ...frame }] })}\n\n`).join('')}data: [DONE]\n\n` }).catch(() => undefined);
  }
}
/** 每个用例都盯着：页面报错、CSP 拦下的东西、发往别处的请求。用例结束时都应该是空的。 */
export const test = base.extend<{ model: FakeModel; blocked: string[] }>({
  // 预料之内会被拦下的地址写进这里。
  blocked: async ({}, use) => { await use([]); }, // eslint-disable-line no-empty-pattern
  model: [async ({ context, baseURL, blocked }, use) => {
    const model = new FakeModel(), outside: string[] = [], problems: string[] = [];
    await context.route(url => url.origin !== new URL(baseURL!).origin, route => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://api.deepseek.com' && url.pathname === '/chat/completions') return model.handle(route);
      outside.push(url.href); return route.abort();
    });
    context.on('page', page => {
      page.on('pageerror', error => problems.push(error.message));
      page.on('console', message => { if (/Content Security Policy/i.test(message.text()) && !blocked.some(item => message.text().includes(item))) problems.push(message.text()); });
    });
    await use(model);
    model.release();
    expect(outside, '页面不该连模型服务以外的地址').toEqual([]); expect(problems, '页面报错或被 CSP 拦下的内容').toEqual([]);
  }, { auto: true }],
});
export { expect };

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** 直接读页面的 IndexedDB。 */
export function stored<T>(page: Page, table: string, database = 'agent-learning-workspace-v2'): Promise<T[]> {
  return page.evaluate(async ({ database, table }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const open = indexedDB.open(database); open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
    try { return await new Promise<unknown[]>((resolve, reject) => { const all = db.transaction(table).objectStore(table).getAll(); all.onsuccess = () => resolve(all.result); all.onerror = () => reject(all.error); }); } finally { db.close(); }
  }, { database, table }) as Promise<T[]>;
}
export const databases = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map(item => item.name ?? ''));

/** 打开学习页面并读完第一关的入场教学。 */
export async function openCourse(page: Page) { await page.goto('/'); await readTutorial(page, 'connect-model'); }
export async function openLevel(page: Page, title: string, levelId: string) {
  await button(page, '打开目录').click(); await page.locator('#course-navigation .course-level').filter({ hasText: title }).click(); await readTutorial(page, levelId);
}
/** 在打开着的模型连接表单里填一个假 key。 */
export async function fillConnection(page: Page, options: { endpoint?: string; remember?: boolean } = {}) {
  await button(page, '新连接').click();
  if (options.endpoint) await page.getByLabel('服务地址', { exact: true }).fill(options.endpoint);
  await page.getByLabel('API key', { exact: true }).fill(FAKE_KEY);
  if (options.remember !== undefined) await page.locator('.connection-check input').setChecked(options.remember);
  await page.locator('[data-action=save-component-connection]').click();
  await expect(page.locator('.connection-phase')).toHaveText('已连接');
}
/** 第 1–4 关：从"运行设置"打开模型组件的连接表单。 */
export async function openModelConnection(page: Page) {
  await button(page, '运行设置').click(); await page.locator('[data-settings="limits"] .run-settings-models button').first().click();
  await expect(page.locator('.component-details')).toBeVisible();
}
export async function closeModelConnection(page: Page) {
  await button(page, '关闭组件详情').click(); await expect(page.locator('.component-details')).toHaveCount(0);
  if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
}
/**
 * 不点界面，直接用页面自己的接口（/api/v1）把第 1–4 关的练习和正式题做完，方案用演示的参考方案。
 * 预检、运行、判分、解锁都是正式的，只有模型的回复是假的。
 */
export async function passCanvasLevels(page: Page) {
  const call = async <T>(path: string, body?: unknown): Promise<T> => {
    const response = await page.evaluate(async ({ path, body }) => { const answer = await fetch(`/api/v1${path}`, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) }); return { status: answer.status, value: await answer.json() as unknown }; }, { path, body });
    if (response.status !== 200) throw new Error(`${path}: ${response.status} ${JSON.stringify(response.value)}`);
    return response.value as T;
  };
  const { sessionId } = await call<{ sessionId: string }>('/session'), { workspaceId } = await call<{ workspaceId: string }>('/canvas/workspace');
  const target = { ...await call<object>('/canvas/connection-scope', { workspaceId, sessionId, documentKey: 'e2e-preparation' }), bindingId: 'model', selectionVersion: 1 };
  const connection = { id: 'model', provider: 'deepseek', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled' } };
  await call('/canvas/connection', { target, connection });
  const { binding } = await call<{ binding: { generation: number } }>('/canvas/connection-bind', { target, connection, secret: FAKE_KEY });
  const editorState = { version: '2.0.0', positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {} };
  const run = async (levelId: string, runTarget: CanvasTarget, graph: CanvasGraph) => {
    const bindingRefs = graph.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : null }));
    const { handle } = await call<{ handle: { runId: string } }>('/runs', { canvasVersion: '2.0.0', workspaceId, levelId, graph, budgetPolicy: 'canvas-output-8192-v1', editorState, target: runTarget, maxModelCalls: 4, requestId: crypto.randomUUID(), bindingRefs });
    let view: CanvasRunView; do { view = await call(`/runs/${handle.runId}`); } while (['queued', 'running', 'preparing'].includes(view.status));
    const result = await call<CanvasEvaluationResponse>(`/runs/${view.runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId, methodHash: view.method.methodHash, input: view.input, requestId: crypto.randomUUID(), editorState });
    if (result.judgment.outcome !== 'success') throw new Error(`${levelId}: ${JSON.stringify(result.judgment)}`);
    return view;
  };
  for (const levelId of CANVAS_LEVEL_IDS) {
    const set = getCanvasTaskSet(levelId)!, history: Message[] = []; let sourceRunId: string | undefined;
    for (let round = 1; round <= set.teachingRounds; round++) {
      const currentInput = levelId === 'compose-messages' ? COMPOSE_INPUTS[round - 1]! : levelId === 'build-loop' ? BUILD_LOOP_PROMPTS[round as 1 | 2 | 3] : String(set.cases[0]!.input.task.currentInput);
      const view = await run(levelId, { kind: 'teaching', round, currentInput, history: [...history], ...(sourceRunId && levelId === 'build-loop' && round === 2 ? { sourceRunId } : {}) }, demoTeachingGraph(levelId, round));
      if (round === 1) sourceRunId = view.runId;
      if (levelId === 'compose-messages') history.push({ role: 'user', content: currentInput }, { role: 'assistant', content: String(view.report?.outputs.result) });
    }
    for (const task of set.cases) await run(levelId, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId }, demoGraph(levelId));
  }
  await page.reload();
}
