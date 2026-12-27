// 端到端测试共用的东西：拦截模型请求、盯住不该出现的请求和报错、常用的界面操作。
import { expect, test as base } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import type { Message } from '@agent-learning/contracts';
import { GREETING } from '../../apps/web/src/credentials/greeting';
import { demoScript } from '../../apps/web/src/demo/script';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../../apps/web/src/levels/guide/component-intros';
import { INTRODUCED_MODULES, MODULES_MET_KEY } from '../../apps/web/src/levels/guide/module-intros';
import { COACH_SEEN_KEY } from '../../apps/web/src/ui/coach-tour';
import type { ReplayReply } from '../../packages/integrations/src/replay';
import { passLevels } from './pass-levels';
import type { ApiCall } from './pass-levels';
// @ts-expect-error 教学录像脚本也用这个文件，所以它是普通的 mjs。
import { readTutorial as read } from './read-tutorial.mjs';


export const readTutorial = read as (page: Page, level?: string) => Promise<void>;
export const FAKE_KEY = 'e2e-invalid-key-not-real';

export interface ModelRequest { messages: Message[]; tools: unknown[]; model: string; maxTokens: number; authorization: string; url: string; thinking: unknown; effort: unknown }
/** 假的模型服务：默认按演示脚本回答。可以扣住回复，也可以换成别的回答。 */
export class FakeModel {
  readonly requests: ModelRequest[] = [];
  /** 第一关任务 1 接电话线时打的招呼，单独记，不算进 requests。它总按演示脚本回，不走 answer。 */
  readonly greetings: ModelRequest[] = [];
  private gate: Promise<void> | undefined;
  private open: (() => void) | undefined;
  answer: ((request: ModelRequest) => ReplayReply | undefined) | undefined;
  /** 写了就直接拒绝，例如 401。 */
  refuse: number | undefined;
  /** 之后的请求都等着，直到 release()。 */
  hold() { this.gate = new Promise(resolve => { this.open = resolve; }); }
  release() { this.open?.(); this.gate = undefined; this.open = undefined; }
  async handle(route: Route) {
    const request = route.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = request.postDataJSON();
    const seen: ModelRequest = { messages: body.messages, tools: body.tools ?? [], model: body.model, maxTokens: body.max_tokens, authorization: await request.headerValue('authorization') ?? '', url: request.url(), thinking: body.thinking, effort: body.reasoning_effort };
    const greeting = seen.messages.length === 1 && seen.messages[0]!.content === GREETING;
    (greeting ? this.greetings : this.requests).push(seen); await this.gate;
    if (this.refuse) return route.fulfill({ status: this.refuse, headers: { ...cors, 'content-type': 'application/json' }, body: '{"error":{"message":"refused"}}' });
    const reply = (greeting ? undefined : this.answer?.(seen)) ?? demoScript({ messages: seen.messages, tools: seen.tools, model: seen.model }) ?? { text: `没有准备好的回复：${String(seen.messages.at(-1)?.content).slice(0, 80)}` };
    const calls = reply.toolCalls?.map((call, index) => ({ index, id: `e2e-${this.requests.length}-${index}`, type: 'function', function: { name: call.name, arguments: JSON.stringify(call.arguments) } }));
    const frames = [...reply.reasoning ? [{ delta: { reasoning_content: reply.reasoning }, finish_reason: null }] : [], { delta: calls ? { content: null, tool_calls: calls } : { content: reply.text }, finish_reason: null }, { delta: {}, finish_reason: calls ? 'tool_calls' : 'stop' }];
    // 真的服务在最后一块里返回用量。脚本给了就用脚本的（第六关靠它装满），没给就按字数随便算一个，够页面显示就行。
    const usage = reply.usage ? { prompt_tokens: reply.usage.inputTokens, completion_tokens: reply.usage.outputTokens } : { prompt_tokens: Math.ceil(JSON.stringify(seen.messages).length / 3), completion_tokens: Math.ceil(JSON.stringify(reply).length / 3) };
    // 等回复的时候页面可能已经关了。
    await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: `${frames.map(frame => `data: ${JSON.stringify({ choices: [{ index: 0, ...frame }] })}\n\n`).join('')}data: ${JSON.stringify({ choices: [], usage })}\n\ndata: [DONE]\n\n` }).catch(() => undefined);
  }
}
/** 每个用例都盯着：页面报错、CSP 拦下的东西、发往别处的请求。用例结束时都应该是空的。 */
const STORY_SEEN = [1, 2, 3, 4, 5].flatMap(level => [`level-0${level}/opening`, `level-0${level}/closing`]);
export const test = base.extend<{ model: FakeModel; blocked: string[] }>({
  // 预料之内会被拦下的地址写进这里。
  blocked: async ({}, use) => { await use([]); }, // eslint-disable-line no-empty-pattern
  model: [async ({ context, baseURL, blocked }, use) => {
    const model = new FakeModel(), outside: string[] = [], problems: string[] = [];
    // 第 1–5 关的开场和收尾先记成看过，免得每个测试都要先关一次剧情对话框。要看剧情的测试自己清掉这条记录。
    // 新组件的介绍页和“Agent 是什么”也先记成看过。要看介绍的测试自己清掉这条记录。
    await context.addInitScript(({ names, met }) => {
      // 打开网址之前的空白页不让读 localStorage。
      if (location.origin === 'null') return;
      // 员工先选好第一位，不然第一次接通模型会弹出选人的窗口。要测选人的用例自己清掉。
      for (const key of ['agent-learning-staff', 'agent-learning-demo-staff']) if (localStorage.getItem(key) === null) localStorage.setItem(key, '{"id":"whale","name":""}');
      for (const key of ['agent-learning-story-seen', 'agent-learning-demo-story-seen']) {
        let seen: unknown = [];
        try { seen = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { /* 记录坏了就当没有。 */ }
        localStorage.setItem(key, JSON.stringify([...new Set([...(Array.isArray(seen) ? seen : []), ...names])]));
      }
      for (const [key, value] of met) if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    }, { names: STORY_SEEN, met: [[COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS)], [MODULES_MET_KEY, JSON.stringify(INTRODUCED_MODULES)], [COACH_SEEN_KEY, JSON.stringify(['card-agent'])]] as const });
    // 测试沙箱开在主站端口加一，第九关起要用它跑 Python。它自己连不出去，由 sandbox.spec.ts 检查。
    const site = new URL(baseURL!), sandbox = `${site.protocol}//${site.hostname}:${Number(site.port) + 1}`;
    await context.route(url => url.origin !== site.origin && url.origin !== sandbox, route => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://api.deepseek.com' && url.pathname === '/chat/completions') return model.handle(route);
      outside.push(url.href); return route.abort();
    });
    context.on('page', page => {
      // 任务完成的中心窗挡着后面的点击，出现了就先替学习者点“先留在这里看看”，再从引导里往下走。要在弹窗里点一下就走的用例，先调 takeDoneDialog。
      void page.addLocatorHandler(doneDialog(page), async overlay => { if (!ownDone.has(page)) await overlay.getByRole('button', { name: '先留在这里看看' }).click(); }, { noWaitAfter: true });
      page.on('pageerror', error => problems.push(error.message));
      page.on('console', message => { if (/Content Security Policy/i.test(message.text()) && !blocked.some(item => message.text().includes(item))) problems.push(message.text()); });
    });
    await use(model);
    model.release();
    expect(outside, '页面不该连模型服务以外的地址').toEqual([]); expect(problems, '页面报错或被 CSP 拦下的内容').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** 任务完成的中心窗。 */
export const doneDialog = (page: Page) => page.locator('dialog.task-done-dialog[open]');
/** 这个用例自己点完成弹窗，不要替它关。 */
export const takeDoneDialog = (page: Page) => { ownDone.add(page); };
const ownDone = new WeakSet<Page>();
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** 打开第三关的演示，备消息的四样还没收成模块。真的打开时已经收好了；要自己收一遍的用例，先把存着的那份画布上的模块去掉，再打开。 */
export async function openUncollected(page: Page) {
  await page.goto('/?demo=call-tools'); await expect(page.locator('.canvas-module-card')).toBeVisible({ timeout: 60_000 }); await page.waitForTimeout(500);
  await page.evaluate(() => new Promise<void>((resolve, reject) => { const open = indexedDB.open('agent-learning-demo-workbench-v2'); open.onerror = () => reject(open.error!); open.onsuccess = () => {
    const db = open.result, tx = db.transaction('drafts', 'readwrite'), rows = tx.objectStore('drafts').openCursor(); tx.oncomplete = () => { db.close(); resolve(); };
    rows.onsuccess = () => { const row = rows.result; if (!row) return; if (String(row.key).includes('call-tools')) row.update({ ...row.value, editorState: { ...row.value.editorState, groups: [] } }); row.continue(); };
  }; }));
  await page.reload(); await expect(page.locator('.canvas-node')).toHaveCount(6, { timeout: 60_000 }); await page.waitForTimeout(500);
}
/** 直接读页面的 IndexedDB。 */
export function stored<T>(page: Page, table: string, database = 'agent-learning-workspace-v2'): Promise<T[]> {
  return page.evaluate(async ({ database, table }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const open = indexedDB.open(database); open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
    try { return await new Promise<unknown[]>((resolve, reject) => { const all = db.transaction(table).objectStore(table).getAll(); all.onsuccess = () => resolve(all.result); all.onerror = () => reject(all.error); }); } finally { db.close(); }
  }, { database, table }) as Promise<T[]>;
}
export const databases = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map(item => item.name ?? ''));

/** 打开画布右侧的“运行结果”。已经开着就不动。 */
export async function openResults(page: Page) {
  const toggle = page.locator('[data-action="toggle-results"]');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(page.locator('#workbench-results')).toBeVisible();
}
/** 打开学习页面并读完第一关的入场教学。 */
export async function openCourse(page: Page) { await page.goto('/?learn'); await readTutorial(page, 'connect-model'); }
export async function openLevel(page: Page, title: string, levelId: string) {
  await button(page, '打开目录').click(); await page.locator('#course-navigation .course-level').filter({ hasText: title }).click(); await readTutorial(page, levelId);
}
/** 在打开着的模型连接表单里填一个假 key。第一关任务 1 会接着打一次招呼，服务地址还没信任时不打，phase 写“还没打招呼”。 */
export async function fillConnection(page: Page, options: { endpoint?: string; remember?: boolean; phase?: string } = {}) {
  await button(page, '新连接').click();
  // 第一次连：服务空着，要自己选。选过的、手填地址的不动。
  const service = page.getByLabel('模型服务', { exact: true });
  if (!options.endpoint && await service.inputValue() === '') await service.selectOption('deepseek');
  if (options.endpoint) await page.getByLabel('服务地址', { exact: true }).fill(options.endpoint);
  await page.getByLabel('API key', { exact: true }).fill(FAKE_KEY);
  if (options.remember !== undefined) await page.locator('.connection-check input').setChecked(options.remember);
  await page.locator('[data-action=save-component-connection]').click();
  await expect(page.locator('.connection-phase')).toHaveText(options.phase ?? '已连接');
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
/** 在页面里直接调用 /api/v1。 */
export const pageApi = (page: Page): ApiCall => async (path, body) => {
  const response = await page.evaluate(async ({ path, body }) => { const answer = await fetch(`/api/v1${path}`, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) }); return { status: answer.status, value: await answer.json() as unknown }; }, { path, body });
  if (response.status !== 200) throw new Error(`${path}: ${response.status} ${JSON.stringify(response.value)}`);
  return response.value as never;
};
/** 不点界面，把第 1–4 关做完，然后重新加载页面。 */
export async function passCanvasLevels(page: Page) { await passLevels(pageApi(page), { secret: FAKE_KEY }); await page.reload(); }
