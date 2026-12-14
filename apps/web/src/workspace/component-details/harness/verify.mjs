/* global window, document, getComputedStyle, fetch, innerHeight, innerWidth, devicePixelRatio, requestAnimationFrame */
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const output = 'docs/work-products/canvas-visual-interaction-overhaul/n03'; await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage(), errors = [], requests = [], results = { sizes: [], scenarios: [], configurationKinds: [], externalCalls: { model: 0, webpage: 0 }, surface: 'headless Chromium / real React; not native WebView2' };
async function screenshot(name) { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); await page.screenshot({ path: `${output}/${name}.png`, animations: 'disabled' }); }
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
page.on('request', request => { if (request.url().includes('/api/')) requests.push({ path: new URL(request.url()).pathname, method: request.method() }); });
try {
  await page.goto('http://127.0.0.1:5183/src/workspace/component-details/harness/details.html');
  await expect(page.getByTestId('harness-state')).toContainText('"evidence":"available"');
  const before = await page.evaluate(async () => (await fetch('/fixture-details-counts')).json());
  const source = await page.evaluate(async () => (await fetch('/fixture-details-scenarios')).json());
  const normal = source.scenarios.find(s => s.id === 'normal');
  const evidence = await page.evaluate(async id => (await fetch(`/api/v1/runs/${id}/evidence`)).json(), normal.runId);
  const modelActivations = evidence.evidence.activations.filter(a => a.nodeId === 'call');
  const canvasNode = page.locator('.react-flow__node').filter({ has: page.locator('[data-node-id="call"]') });
  await canvasNode.dblclick(); await expect(page.getByRole('dialog')).toBeVisible(); await page.keyboard.press('Escape');
  await canvasNode.focus(); await page.keyboard.press('Enter'); await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: '应用配置' }).focus(); await page.keyboard.press('Tab'); await expect(page.getByRole('button', { name: '关闭组件详情' })).toBeFocused();
  await page.keyboard.press('Shift+Tab'); await expect(page.getByRole('button', { name: '应用配置' })).toBeFocused();
  await page.keyboard.press('Escape'); await expect(canvasNode).toBeFocused(); results.nativeDialogFocusTrap = true; results.canvasDoubleClickAndKeyboard = true;
  for (const node of normal.document.graph.nodes) {
    const trigger = page.locator(`[data-inspect="${node.id}"]`); await trigger.click();
    await expect(page.getByRole('dialog')).toBeVisible(); await expect(page.getByRole('tab', { name: '配置' })).toBeFocused();
    await expect(page.getByText('输入与输出', { exact: true })).toBeVisible();
    if (node.id === 'system') {
      const field = page.getByRole('textbox', { name: '系统提示', exact: true }); await field.fill('轮询期间的未提交文本');
      await page.evaluate(() => { window.detailFocus = document.activeElement; });
      const first = JSON.parse(await page.getByTestId('harness-state').textContent()).polls;
      await expect.poll(async () => JSON.parse(await page.getByTestId('harness-state').textContent()).polls).toBeGreaterThan(first + 3);
      expect(await page.evaluate(() => document.activeElement === window.detailFocus)).toBe(true); await expect(field).toHaveValue('轮询期间的未提交文本');
      results.focusDraftAcrossPolls = true;
    }
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(trigger).toBeFocused();
    results.configurationKinds.push(node.kind);
  }
  expect(JSON.parse(await page.getByTestId('harness-state').textContent()).commits).toBe(0);
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size); await page.locator('[data-inspect="call"]').click();
    await screenshot(`configuration-${size.width}x${size.height}`);
    const geometry = await page.getByRole('dialog').evaluate(element => { const r = element.getBoundingClientRect(), footer = element.querySelector('footer').getBoundingClientRect(); return { viewport: { width: innerWidth, height: innerHeight }, dialog: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, footerBottom: footer.bottom, paper: getComputedStyle(element).backgroundColor, dpr: devicePixelRatio, overflow: document.documentElement.scrollWidth > innerWidth }; });
    expect(geometry.dialog.top).toBeGreaterThanOrEqual(0); expect(geometry.dialog.bottom).toBeLessThanOrEqual(size.height); expect(geometry.footerBottom).toBeLessThanOrEqual(size.height); expect(geometry.overflow).toBe(false); expect(geometry.paper).toBe('rgb(255, 253, 248)');
    results.sizes.push(geometry);
    await page.getByRole('tab', { name: '本轮详情' }).click();
    await expect(page.locator('.detail-activations button')).toHaveCount(3);
    await page.locator('.detail-activations button').nth(1).click();
    await expect(page.locator('.detail-io-grid')).toHaveAttribute('data-activation-id', modelActivations[1].activationId);
    await expect(page.locator('.detail-io-grid article').first().getByText(`messages · ${modelActivations[1].inputs.messages.length} 项`, { exact: true })).toBeVisible();
    await expect(page.locator('.detail-io-grid article').last().locator('.detail-property')).toHaveCount(3);
    await screenshot(`latest-loop-${size.width}x${size.height}`);
    const selected = await page.locator('.detail-activations button[aria-pressed=true]').textContent();
    const oldPoll = JSON.parse(await page.getByTestId('harness-state').textContent()).polls;
    await expect.poll(async () => JSON.parse(await page.getByTestId('harness-state').textContent()).polls).toBeGreaterThan(oldPoll + 2);
    expect(await page.locator('.detail-activations button[aria-pressed=true]').textContent()).toBe(selected); results.activationSelectionAcrossPolls = true;
    await page.getByText(/完整传输内容 ·/).click(); await page.getByRole('button', { name: /^完整请求 ·/ }).click();
    await expect(page.getByText(/完整请求 · \d+ 个字段/)).toBeVisible();
    await page.getByRole('button', { name: '关闭', exact: true }).click();
  }
  await page.locator('[data-inspect="tool"]').click(); await page.getByRole('tab', { name: '本轮详情' }).click();
  const firstTool = evidence.evidence.activations.find(a => a.nodeId === 'tool'), toolCalls = evidence.evidence.toolCalls.filter(c => c.activationId === firstTool.activationId);
  await expect(page.locator('.detail-io-grid')).toHaveAttribute('data-activation-id', firstTool.activationId);
  for (const call of toolCalls) await expect(page.getByText(`request ID ${call.invocation.request.id}`, { exact: true })).toBeVisible();
  await page.locator('.detail-calls').scrollIntoViewIfNeeded(); await screenshot('tool-request-identities'); results.toolRequestIds = toolCalls.map(c => c.invocation.request.id); await page.keyboard.press('Escape');
  await page.locator('[data-inspect="history"]').click(); await page.getByRole('tab', { name: '本轮详情' }).click();
  await expect(page.locator('.detail-activations')).toContainText('历史更新'); await expect(page.locator('.detail-activations')).toContainText('历史初始化'); await screenshot('history-projections'); await page.keyboard.press('Escape');
  await page.locator('[data-inspect="call"]').click();
  await page.getByRole('spinbutton', { name: '单次输出 token 上限' }).fill('999999'); await page.getByRole('button', { name: '应用配置' }).click();
  await expect(page.getByRole('status').filter({ hasText: '输出上限需要' })).toBeVisible(); expect(JSON.parse(await page.getByTestId('harness-state').textContent()).commits).toBe(0);
  await page.getByRole('spinbutton', { name: '单次输出 token 上限' }).fill('1024'); await page.getByRole('textbox', { name: '显示名称' }).fill('循环模型'); await page.getByRole('button', { name: '应用配置' }).click();
  await expect(page.getByTestId('harness-state')).toContainText('"commits":1');
  await page.getByRole('tab', { name: '本轮详情' }).click(); await expect(page.getByText('与当前方法或输入不同。下方始终显示本次运行时的冻结配置和真实结果。')).toBeVisible();
  await screenshot('frozen-after-edit');
  const compilation = await page.evaluate(async normal => { const response = await fetch('/api/v1/canvas/compile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canvasVersion: '2.0.0', workspaceId: normal.scope.workspaceId, levelId: normal.scope.levelId, graph: window.detailsHarnessDocument.graph, target: normal.target, maxModelCalls: normal.limits.maxModelCalls }) }); return response.json(); }, normal);
  expect(compilation.ok).toBe(true); expect(compilation.method.canonicalSolution.nodes.find(n => n.id === 'call').config.maxOutputTokens).toBe(1024); results.atomicCommitCompiled = true;
  const old = await page.evaluate(async normal => (await fetch('/api/v1/canvas/latest-attempt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canvasVersion: '2.0.0', workspaceId: normal.scope.workspaceId, levelId: normal.scope.levelId, scope: normal.scope.scope }) })).json(), normal);
  expect(old.run.method.canonicalSolution.nodes.find(n => n.id === 'call').config.maxOutputTokens).toBe(2048); results.snapshotRemainedFrozen = true;
  await page.keyboard.press('Escape'); await page.getByLabel('验证运行锁').check(); await page.locator('[data-inspect="call"]').click(); await expect(page.getByRole('button', { name: '应用配置' })).toBeDisabled(); await expect(page.getByRole('spinbutton', { name: '单次输出 token 上限' })).toBeDisabled();
  await screenshot('configuration-locked'); await page.keyboard.press('Escape'); await page.getByLabel('验证运行锁').uncheck();
  await page.getByRole('button', { name: '新增同类实例' }).click(); await page.locator('[data-inspect="new-call-instance"]').click(); await page.getByRole('tab', { name: '本轮详情' }).click(); await expect(page.getByText(/该实例不在本次运行的图中/)).toBeVisible(); await screenshot('new-instance-no-old-output'); await page.keyboard.press('Escape');
  for (const scenario of [{ id: 'failed', node: 'tool', status: 'failed', text: '执行失败 · 尚无输出' }, { id: 'cancelled', node: 'call', status: 'cancelled', text: '已停止 · 尚无输出' }, { id: 'cancelled', node: 'output', status: 'cancelled', text: '本轮未执行' }, { id: 'interrupted', node: 'call', status: 'interrupted', text: '证据不可用' }]) {
    await page.getByLabel('验证场景').selectOption(scenario.id); await expect(page.getByTestId('harness-state')).toContainText(`"status":"${scenario.status}"`);
    await page.locator(`[data-inspect="${scenario.node}"]`).click(); await page.getByRole('tab', { name: '本轮详情' }).click(); await expect(page.getByRole('dialog').getByText(scenario.text, { exact: false }).first()).toBeVisible();
    await screenshot(`${scenario.id}-${scenario.node}`); results.scenarios.push(scenario); await page.keyboard.press('Escape');
  }
  const after = await page.evaluate(async () => (await fetch('/fixture-details-counts')).json());
  expect(after).toEqual(before); expect(after.readCounts).toEqual({ model: 0, tool: 0 }); expect(errors).toEqual([]);
  expect(requests.filter(r => r.path === '/api/v1/runs' || r.path.endsWith('/evaluate'))).toHaveLength(0);
  results.apiCounts = Object.fromEntries([...new Set(requests.map(r => r.path))].map(path => [path, requests.filter(r => r.path === path).length])); results.before = before; results.after = after; results.errors = errors;
  await writeFile(`${output}/browser-verification.json`, JSON.stringify(results, null, 2)); console.log(JSON.stringify({ pass: true, componentKinds: results.configurationKinds.length, screenshots: 13, pollsStable: true, readCounts: after.readCounts, errors }));
} catch (error) { console.error(JSON.stringify({ pageErrors: errors, body: (await page.locator('body').innerText()).slice(0, 1200) })); throw error; }
finally { await browser.close(); }
