import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Draft, CompletionSnapshot, ConversationRevision } from '@agent-learning/contracts';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { N09_KEY } from '../../../fixtures/n09/application';
import { JSON_INSTRUCTION, TOOL_TASK_URL } from '../../../../packages/levels/src';
import { toolState } from '../../../../apps/web/src/levels/tools';
const evidence = resolve(process.env.N03_EVIDENCE_DIR ? process.env.N03_EVIDENCE_DIR + '/N09' : process.env.N02_EVIDENCE_DIR ? process.env.N02_EVIDENCE_DIR + '/N09' : 'docs/work-products/v0.1-local-first-three/N09');
test.beforeAll(() => mkdirSync(evidence, { recursive: true }));
async function moduleTab(page: Page, module: 'LLM Call' | '消息组装' | 'read_webpage 工具', tab?: string) {
  await page.getByRole('button', { name: new RegExp('^' + module) }).click();
  if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
}
async function wire(page: Page): Promise<{ requests: { messages: { role: string; content: string }[]; max_tokens: number }[]; webpages: { url: string }[] }> { return (await page.request.get('/__n09/state')).json(); }
async function mode(page: Page, value: string) { await page.request.post('/__n09/mode', { data: { mode: value } }); }
async function storage(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const all = async (name: string) => new Promise<unknown[]>((resolve, reject) => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const drafts = await all('drafts') as Draft[], snapshots = await all('completionSnapshots') as CompletionSnapshot[], heads = await all('conversationHeads') as { draftId: string; revisionId: string }[], revisions = await all('conversationRevisions') as ConversationRevision[];
    const draft = drafts.find(item => item.levelId === 'call-tools')!; const head = heads.find(item => item.draftId === draft?.draftId); const conversation = revisions.find(item => item.revisionId === head?.revisionId)!;
    db.close(); return { draft, snapshots, conversation };
  });
}
async function enterThird(page: Page, captureCompletion = false) {
  await mode(page, 'normal'); await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录', exact: true })).toBeEnabled(); await moduleTab(page, 'LLM Call', '配置');
  await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com'); await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash'); await page.getByLabel('API key model').fill(N09_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await expect(page.getByRole('button', { name: '进入下一关：组织消息' })).toBeVisible();
  if (captureCompletion) {
    const calls = (await wire(page)).requests.length;
    await expect(page.getByRole('heading', { name: '连接模型', exact: true })).toBeVisible();
    await moduleTab(page, 'LLM Call', '回复');
    await expect(page.getByLabel('通关奖励', { exact: true })).toHaveAttribute('data-fresh', 'false');
    await page.screenshot({ path: resolve(evidence, '06-completion-manual-next.png'), fullPage: true });
    expect((await wire(page)).requests.length).toBe(calls);
  }
  await page.getByRole('button', { name: '进入下一关：组织消息' }).click();
  await moduleTab(page, '消息组装', '组织消息');  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('你是学习助手。');
  for (const round of [1, 2, 3]) { await page.getByRole('button', { name: `运行第 ${round} 轮`, exact: true }).click(); await moduleTab(page, '消息组装', '会话历史'); const add = page.getByRole('button', { name: '将回复加入历史', exact: true }); await expect(add).toBeEnabled(); await add.click(); await expect(page.getByRole('tab', { name: round === 3 ? '输出格式' : '组织消息', exact: true })).toHaveAttribute('aria-selected', 'true'); }
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill(JSON_INSTRUCTION); await page.getByRole('button', { name: '运行第 4 轮并评测', exact: true }).click(); await page.getByRole('button', { name: '进入下一关：调用工具' }).click(); await moduleTab(page, '消息组装', '组织消息');
  await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash');
}
async function fill(page: Page) {
  await moduleTab(page, 'read_webpage 工具', '工具声明');
  await page.getByLabel('工具用途', { exact: true }).fill('读取公开静态网页的标题、正文与来源信息。'); await page.getByLabel('url 参数类型').selectOption('string'); await page.getByLabel('url 必填').check(); await page.getByLabel('url 参数说明', { exact: true }).fill('从用户任务中取出的完整公开网页 URL。'); await page.getByRole('button', { name: '确认工具声明', exact: true }).click();
}
test('three-level browser path, handwritten declaration, independent attempts, source/code display and end page', async ({ page, browser }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 }); await enterThird(page, true); const baseline = await wire(page);
  const countAnimations = () => { Reflect.set(window, 'g01Animations', 0); document.addEventListener('animationstart', event => { if (event.animationName === 'reward-arrive') Reflect.set(window, 'g01Animations', Number(Reflect.get(window, 'g01Animations')) + 1); }); };
  await page.addInitScript(countAnimations); await page.evaluate(countAnimations);
  expect((await storage(page)).conversation.history).toEqual([]); expect((await storage(page)).draft.editorState.fieldValues.composeState).toBeUndefined(); await expect(page.getByLabel('系统提示词', { exact: true })).not.toHaveValue(JSON_INSTRUCTION);
  await expect(page.getByRole('button', { name: '运行一次并读取网页', exact: true })).toBeDisabled(); await moduleTab(page, 'read_webpage 工具', '工具声明'); await page.getByRole('button', { name: '确认工具声明', exact: true }).click(); await expect(page.getByText('先亲手填写 read_webpage 的用途，帮助模型理解什么时候使用。', { exact: false })).toBeVisible(); expect((await wire(page)).requests.length).toBe(baseline.requests.length);
  await fill(page); await expect(page.getByLabel('给模型的工具定义')).toContainText('"required"'); await expect(page.getByLabel('给模型的工具定义')).not.toContainText(TOOL_TASK_URL);
  await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '检查方案与代码', exact: true }).click(); await expect(page.getByLabel('API 编译结果')).toContainText('查看与当前配置对应的 TypeScript');
  await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click(); await expect(page.getByRole('button', { name: '查看第三关学习成果' })).toBeVisible();
  await expect(page.getByLabel('真实网页读取')).toContainText('A changing tutorial title'); await expect(page.getByLabel('真实网页读取').locator('pre.code')).toHaveText('if 2 + 2 == 4:\n    print("four")');
  await expect(page.getByLabel('模型实际提出的请求')).toContainText('request-1'); await expect(page.getByLabel('模型实际提出的请求')).toContainText('准备请求工具。');
  await expect.poll(async () => toolState((await storage(page)).draft).attempts[0]?.status).toBe('completed');
  const reward = page.getByLabel('通关奖励', { exact: true });
  await expect(reward.getByRole('heading', { name: '当前课程已完成！', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'g01Animations'))).toBe(1);
  await expect(reward).toHaveAttribute('data-fresh', 'false');
  await expect(reward.getByRole('heading', { name: '当前课程已完成！', exact: true })).toBeVisible();
  await expect(reward.getByRole('button', { name: /进入下一关/ })).toHaveCount(0);
  await page.screenshot({ path: resolve(evidence, 'three-complete-static.png'), fullPage: true });
  expect((await wire(page)).requests.length).toBe(baseline.requests.length + 1);
  const passed = (await storage(page)).snapshots.find(item => item.levelId === 'call-tools')!; expect(passed.evaluationSnapshot.fixedInput.messages).toHaveLength(2); const sentDefinition = passed.evaluationSnapshot.solution.agents[0]!.flow.nodes.find(node => node.id === 'call')!.config.tools;
  expect(JSON.stringify(sentDefinition)).not.toContain(TOOL_TASK_URL); await moduleTab(page, 'read_webpage 工具', '执行结果'); await page.getByLabel('真实网页读取').screenshot({ path: resolve(evidence, 'source-and-code.png') }); await page.getByLabel('通关奖励').screenshot({ path: resolve(evidence, 'tool-rewards.png') });
  await mode(page, 'multiple'); await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click(); await expect.poll(async () => toolState((await storage(page)).draft).attempts.length).toBe(2); await expect.poll(async () => toolState((await storage(page)).draft).attempts[1]?.status).toBe('completed'); await expect(page.getByLabel('真实网页读取')).toContainText('TOO_MANY_TOOL_REQUESTS');
  expect((await wire(page)).webpages.length - baseline.webpages.length).toBe(1); expect((await storage(page)).snapshots).toContainEqual(passed);
  await mode(page, 'normal'); await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click(); await expect.poll(async () => toolState((await storage(page)).draft).attempts[2]?.status).toBe('completed');
  const actual = await wire(page); expect(actual.requests.length - baseline.requests.length).toBe(3); expect(actual.webpages.length - baseline.webpages.length).toBe(2); expect(actual.requests.slice(baseline.requests.length).every(request => request.messages.length === 2 && request.max_tokens === 512)).toBe(true);
  expect((await storage(page)).conversation.history).toEqual([]); await page.getByRole('button', { name: '查看第三关学习成果' }).click(); await expect(page.getByLabel('版本结束页')).toContainText('第四关「构建循环」已开放'); await page.getByLabel('版本结束页').screenshot({ path: resolve(evidence, 'version-end.png') });
  await page.getByRole('button', { name: '返回课程', exact: true }).click(); await expect(page.getByLabel('课程导航').getByRole('button', { name: /^0[123]/ })).toHaveCount(3); await expect(page.getByRole('button', { name: /进入下一关/ })).toHaveCount(0);
  await page.reload(); await page.getByRole('button', { name: '打开目录', exact: true }).click(); await page.getByRole('button', { name: /03.*调用工具/ }).click(); await expect(page.getByLabel('url 参数类型')).toHaveValue('string'); await expect(page.getByLabel('url 必填')).toBeChecked(); await expect(page.getByLabel('真实网页读取')).toContainText('A changing tutorial title');
  await expect(reward).toHaveAttribute('data-fresh', 'false');
  await expect(reward.getByRole('heading', { name: '当前课程已完成！', exact: true })).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, 'g01Animations'))).toBe(0);
  expect((await wire(page)).requests.length).toBe(actual.requests.length);
  expect((await wire(page)).webpages.length).toBe(actual.webpages.length);
  await page.screenshot({ path: resolve(evidence, 'three-complete-refreshed.png'), fullPage: true });
  const saved = await storage(page); expect(JSON.stringify(saved)).not.toContain(N09_KEY); expect(saved.snapshots).toContainEqual(passed); expect(errors).toEqual([]);
  writeFileSync(resolve(evidence, 'browser-observations.json'), JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), browser: browser.version(), node: process.version, independentAttemptMessageCounts: [2,2,2], modelCalls: 3, webpageCalls: 2, multipleRequestsWebpageCalls: 0, priorSnapshotsRetained: true, codeIndentation: true, allThreeRegions: true, declarativeSchemaContainsNoActualUrl: true, refreshRetainsDefinitionsAndEvidence: true, publicNavigationCount: 3, fourthRuntimeEntry: false, pageErrors: errors, realProviderCalls: 0 }, null, 2));
});
test('stop with late webpage, limits and narrow layout retain old records', async ({ page }) => {
  await enterThird(page); await fill(page); const baseline = await wire(page); await mode(page, 'slow-tool');
  await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click(); await expect.poll(async () => (await wire(page)).webpages.length).toBe(baseline.webpages.length + 1);
  await expect(page.getByRole('button', { name: /^read_webpage 工具/ }).locator('.module-running')).toBeVisible();
  await expect(page.getByRole('button', { name: /^LLM Call/ }).locator('.module-running')).toHaveCount(0);
  await page.screenshot({ path: resolve(evidence, 'tool-running.png'), fullPage: true });
  await page.getByRole('button', { name: '停止评测', exact: true }).click();
  await expect(page.locator('.module-running')).toHaveCount(0);
  await expect.poll(async () => toolState((await storage(page)).draft).attempts[0]?.status).toBe('cancelled'); await page.waitForTimeout(1600); expect((await storage(page)).snapshots).toHaveLength(2);
  await expect(page.getByLabel('真实网页读取')).not.toContainText('A changing tutorial title'); const stopped = toolState((await storage(page)).draft).attempts[0];
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('s'.repeat(2001)); await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click(); await expect(page.getByText('system 与当前 user 各最多', { exact: false })).toBeVisible(); expect((await wire(page)).requests.length).toBe(baseline.requests.length + 1);
  await page.setViewportSize({ width: 390, height: 844 }); await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('网页阅读助手'); await moduleTab(page, 'read_webpage 工具', '工具声明'); await page.getByLabel('给模型的工具定义').scrollIntoViewIfNeeded(); await page.screenshot({ path: resolve(evidence, 'narrow-declaration.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true); expect(toolState((await storage(page)).draft).attempts[0]).toEqual(stopped);
  await page.setViewportSize({ width: 1440, height: 1050 }); await mode(page, 'reload-model'); let held = false;
  await page.route('**/api/v1/evaluations/*', async route => { if (route.request().method() !== 'GET' || held) { await route.continue(); return; } held = true; const response = await route.fetch(); await new Promise(resolve => setTimeout(resolve, 5000)); try { await route.fulfill({ response }); } catch { /* The original page intentionally reloads before this response. */ } });
  await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click(); await expect.poll(async () => (await wire(page)).requests.length).toBe(baseline.requests.length + 2); await expect.poll(async () => held).toBe(true); expect(toolState((await storage(page)).draft).attempts).toHaveLength(1);
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('修改中的后续草稿，不是刚才的已发送内容'); await page.reload(); await page.getByRole('button', { name: '打开目录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '调用工具', exact: true })).toBeVisible(); await expect(page.getByLabel('真实网页读取')).toContainText('A changing tutorial title'); await expect.poll(async () => toolState((await storage(page)).draft).attempts.length).toBe(2); expect((await wire(page)).requests.length).toBe(baseline.requests.length + 2); expect((await storage(page)).conversation.history).toEqual([]); expect(toolState((await storage(page)).draft).attempts[1]?.messages?.[0]?.content).toBe('网页阅读助手');
});

test('declaration confirmation follows the current schema and hidden modules keep processing one attempt', async ({ page }) => {
  await enterThird(page); await fill(page);
  const before = await wire(page);
  await moduleTab(page, '消息组装', '组织消息');
  await page.getByLabel('当前输入', { exact: true }).fill('保留的任务输入');
  await moduleTab(page, 'read_webpage 工具', '工具声明');
  await page.getByLabel('工具用途', { exact: true }).fill('读取公开网页并保留来源，修改后需要确认。');
  await moduleTab(page, '消息组装', '组织消息');
  await expect(page.getByRole('button', { name: '运行一次并读取网页', exact: true })).toBeDisabled();
  await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('保留的任务输入');
  await moduleTab(page, 'read_webpage 工具', '工具声明');
  await page.getByLabel('url 参数说明', { exact: true }).fill('任务指定的公开网页完整地址');
  await page.getByRole('button', { name: '确认工具声明', exact: true }).click();
  await expect(page.getByRole('button', { name: '运行一次并读取网页', exact: true })).toBeEnabled();
  await expect.poll(async () => {
    const { draft } = await storage(page); const flow = draft.solution.agents[0]!.flow;
    return JSON.stringify([flow.nodes.find(node => node.id === 'call')?.config.tools, flow.nodes.find(node => node.id === 'execute')?.config.bindings, draft.solution.bindings.find(binding => binding.bindingId === 'webpage')]).split('任务指定的公开网页完整地址').length - 1;
  }).toBe(3);
  expect((await wire(page)).requests.length).toBe(before.requests.length);
  await page.getByRole('button', { name: '恢复本关任务输入', exact: true }).click();
  await mode(page, 'slow-tool'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click();
  await moduleTab(page, 'LLM Call', '配置'); await page.getByRole('button', { name: '收起日志', exact: true }).click();
  await expect.poll(async () => toolState((await storage(page)).draft).attempts[0]?.status).toBe('completed');
  await expect(page.getByRole('tab', { name: '配置', exact: true })).toHaveAttribute('aria-selected', 'true');
  await moduleTab(page, 'read_webpage 工具', '执行结果');
  await expect(page.getByLabel('真实网页读取')).toContainText('A changing tutorial title');
  expect((await wire(page)).requests.length).toBe(before.requests.length + 1);
  expect((await wire(page)).webpages.length).toBe(before.webpages.length + 1);
  const oldRun = toolState((await storage(page)).draft).attempts[0]!.runId;
  await moduleTab(page, '消息组装', '组织消息'); await page.getByRole('button', { name: '运行一次并读取网页', exact: true }).click();
  await expect.poll(async () => (await wire(page)).webpages.length).toBe(before.webpages.length + 2);
  await moduleTab(page, 'read_webpage 工具', '执行结果'); await page.getByLabel('查看工具尝试').selectOption(oldRun);
  await expect(page.getByLabel('真实网页读取')).toContainText('A changing tutorial title');
  await expect.poll(async () => toolState((await storage(page)).draft).attempts[1]?.status).toBe('completed');
  await expect(page.getByLabel('查看工具尝试')).toHaveValue(oldRun);
  expect((await wire(page)).requests.length).toBe(before.requests.length + 2);
  await page.setViewportSize({ width: 390, height: 1600 }); await moduleTab(page, 'read_webpage 工具', '工具声明');
  await page.screenshot({ path: resolve(evidence, 'tools-narrow-three-modules.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
