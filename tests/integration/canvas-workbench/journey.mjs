import { openTask, openResults, returnToCanvas, expectEvaluation, confirmNextCase } from '../canvas-workbench/workbench-pages.mjs';
/* global indexedDB, fetch, document */
import { canvasModelConnection } from './component-connection.mjs';
import { expect } from '@playwright/test';
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
export async function journey(page, checkpoint = async () => {}, restart, inspectTask) {
  const evaluations = [], runs = [], modelIds = [];
  const button = name => page.getByRole('button', { name, exact: true });
  const collapsePanels = async () => { await returnToCanvas(page); };
  const add = async kind => { await collapsePanels(); await page.locator(`[data-add="${kind}"]`).click(); await button('适配画布').click(); return page.locator(`[data-node-id^="${kind.replaceAll('.', '-')}-"]`).last().getAttribute('data-node-id'); };
  const wire = async (from, output, to, input) => { await button('适配画布').click(); await button(`${from} 输出 ${output}`).focus(); await page.keyboard.press('Enter'); await expect(button(`${from} 输出 ${output}`)).toHaveAttribute('aria-pressed', 'true'); await button(`${to} 输入 ${input}`).focus(); await page.keyboard.press('Enter'); await expect(page.locator('.react-flow__edge').filter({ hasText: '' }).filter({ has: page.locator('path') }).last()).toBeAttached(); };
  const removeEdge = async (from, to) => {
    if (await button('关闭组件详情').count()) await button('关闭组件详情').click();
    await button('适配画布').click();
    await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
    const edge = page.locator(`.react-flow__edge[aria-label*="${from}"][aria-label*="${to}"]`);
    await expect(edge).toHaveCount(1); await edge.focus(); await expect(edge).toBeFocused(); await page.keyboard.press('Enter');
    await expect(edge).toHaveClass(/selected/); await expect(page.locator('.react-flow__edge.selected')).toHaveCount(1); await expect(page.locator('.react-flow__node.selected')).toHaveCount(0);
    await expect(button('删除所选')).toBeFocused(); await button('删除所选').click(); await expect(edge).toHaveCount(0);
  };
  const select = async value => { await page.getByLabel('选择任务').selectOption(value); };
  const getJSON = path => page.evaluate(async path => { const response = await fetch(path, { credentials: 'same-origin' }); if (!response.ok) throw Error(`Read failed ${response.status}`); return response.json(); }, path);
  const counts = () => getJSON('/fixture-counts');
  const run = async () => { await collapsePanels(); for (const id of modelIds) if (await page.locator(`[data-node-id="${id}"]`).count()) await canvasModelConnection(page, id); if (inspectTask) await inspectTask(page); console.log('RUN', await page.locator('.workbench-heading').innerText()); const sent = page.waitForResponse(r => r.url().endsWith('/api/v1/runs') && r.request().method() === 'POST', { timeout: 15000 }); await button('运行').click(); const response = await sent; expect(response.ok()).toBe(true); const id = (await response.json()).handle.runId; await openResults(page); await expect(page.locator('.workbench-output')).toContainText(id); await expect(page.locator('.workbench-output summary').first()).toContainText('完整证据已保存'); await expect(button('评测本次结果')).toBeEnabled(); runs.push(await getJSON(`/api/v1/runs/${id}/evidence`)); };
  const evaluate = async (expected = 'success') => { const before = await counts(); const evaluated = page.waitForResponse(r => /\/runs\/[^/]+\/evaluate$/.test(r.url()), { timeout: 15000 }); await button('评测本次结果').click(); const response = await evaluated; expect(response.ok()).toBe(true); const result = await response.json(); expect(result.judgment.outcome, JSON.stringify(result.judgment)).toBe(expected); evaluations.push(result); expect(await counts()).toEqual(before); await expect(button('评测本次结果')).toBeEnabled(); if (expected === 'success') await expect(page.locator('.workbench-diagnostics')).toHaveCount(0); await expectEvaluation(page,result); return result; };
  await readTutorial(page, 'connect-model');
  await expect(page.getByRole('region', { name: '接通模型工作台', exact: true })).toBeVisible();
  await expect(page.locator('[data-node-id]')).toHaveCount(0); await checkpoint('01-empty');
  const current = await add('input.current'), model = await add('llm.call'), output = await add('output'); modelIds.push(model);
  await wire(current, 'text', model, 'text'); await wire(model, 'text', output, 'text');
  await run(); await evaluate(); await button('教学完成 · 开始公开验收题').click();
  await expect(page.locator('.workbench-output')).toContainText('当前输入尚未运行');
  await run(); await evaluate(); await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 1/2'); await page.locator('.workbench-result').press('Escape'); await expect(button('评测本次结果')).toBeFocused();
  const second = await add('llm.call'); modelIds.push(second); await wire(model, 'text', second, 'text'); await wire(second, 'text', output, 'text');
  const beforeExplore = await counts(); await run(); const exploration = await evaluate('failure'); expect(exploration.judgment.diagnostics.some(d => d.code === 'SINGLE_MODEL_REQUIRED')).toBe(true); expect((await counts()).model - beforeExplore.model).toBe(2);
  await page.locator(`.react-flow__node[data-id="${second}"]`).click(); await button('删除所选').click(); await wire(model, 'text', output, 'text');
  await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 1/2');
  await page.locator(`.react-flow__node[data-id="${output}"]`).click(); await page.locator(`.react-flow__node[data-id="${output}"]`).press('ArrowRight'); await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 1/2');
  await select('connect-steps'); await expect(page.locator('.workbench-output')).toContainText('当前输入尚未运行'); await run();
  const beforeRestart = await counts(), oldSession = (await getJSON('/api/v1/session')).sessionId; if (restart) page = await restart(); else await page.reload(); await expect(button('评测本次结果')).toBeEnabled(); const afterRestart = await counts(); await evaluate(); expect(await counts()).toEqual(afterRestart); const restartEvidence = { beforeRestart, afterRestart, afterEvaluation: await counts(), oldSession, newSession: (await getJSON('/api/v1/session')).sessionId }; if (restart) expect(restartEvidence.newSession).not.toBe(oldSession);
  await expect(page.locator('.workbench-result')).toBeVisible(); await checkpoint('02-l1-complete'); await page.waitForTimeout(61000); await button('进入下一关').click(); await readTutorial(page, 'compose-messages');
  await expect(page.getByRole('region', { name: '组装消息工作台', exact: true })).toBeVisible();
  await expect(page.locator('[data-node-id]')).toHaveCount(3);
  const history = await add('input.history'), system = await add('system.prompt'), messages = await add('messages.build');
  await removeEdge(current, model);
  await wire(current, 'text', messages, 'currentInput'); await wire(history, 'messages', messages, 'history'); await wire(system, 'text', messages, 'system'); await wire(messages, 'messages', model, 'messages');
  await page.locator(`[data-node-id="${system}"] header`).dblclick(); await page.getByRole('textbox', { name: '系统提示', exact: true }).fill('你是学习计划助手。按历史与当前要求回答。'); await button('应用配置').click(); await button('关闭组件详情').click();
  await openTask(page); await button('教学输入与历史').click();
  const prompts = ['我想学习 Python，帮我制定入门计划。', '每次只能学习 30 分钟。', '改成每周三次，目标和每次时长保持不变。', '请按规定格式输出最新计划。'];
  for (let i = 0; i < 4; i++) {
    if (i === 3) { await page.locator(`[data-node-id="${system}"] header`).dblclick(); await page.getByRole('textbox', { name: '系统提示', exact: true }).fill('按历史和当前条件输出纯 JSON：goal 是目标主题字符串，sessionsPerWeek 和 minutesPerSession 是数值，activities 是恰好三项非空字符串数组。当前修改优先，保留其余历史条件。不要代码围栏。'); await button('应用配置').click(); await button('关闭组件详情').click(); }
    if (!await button('关闭设置').count()) { await openTask(page); await button('教学输入与历史').click(); } await page.getByLabel('本轮用户消息', { exact: true }).fill(prompts[i]); await run(); await evaluate(); if (i < 3) { await button('查看问答并加入历史').click(); await button('将本次真实问答加入历史并进入下一轮').click(); await collapsePanels(); await expect(page.locator('.workbench-heading')).toContainText(`教学 ${i + 2}/4`);
      await openTask(page);
      const last = runs.at(-1), history = JSON.parse(await page.locator('[data-task-history]').innerText());
      expect(history).toEqual([...last.run.target.history, {role:'user',content:last.run.target.currentInput}, last.evidence.modelCalls[0].response.message]);
      await collapsePanels();
    }
  }
  await button('留在画布').click(); await openTask(page); await expect(page.getByText('亲手累积的真实历史 · 6 条', { exact: true })).toBeVisible(); await checkpoint('03-l2-teaching');
  await openTask(page); await button('教学完成 · 开始公开验收题').click();
  for (const [index, id] of ['compose-carry', 'compose-override', 'compose-transfer'].entries()) { await expect(page.getByLabel('选择任务')).toHaveValue(id); await run(); await evaluate(); await expect(page.locator('.workbench-progress strong')).toHaveText(`此方法 ${index + 1}/3`); if (index < 2) await confirmNextCase(page,['compose-override','compose-transfer'][index]); }
  await checkpoint('04-l2-complete'); await page.waitForTimeout(61000); await button('进入下一关').click(); await readTutorial(page, 'call-tools');
  await expect(page.getByRole('region', { name: '调用工具工作台', exact: true })).toBeVisible(); await expect(page.locator('[data-node-id]')).toHaveCount(6);
  await openTask(page); await page.locator('[data-open-settings=tools]').click(); await page.getByLabel('工具用途', { exact: true }).fill('读取用户指定网页并返回正文与来源'); await page.getByLabel('url 必填', { exact: true }).check(); await page.getByLabel('url 参数说明', { exact: true }).fill('用户消息中要读取的完整 HTTPS 网页地址'); await button('确认工具用途与 schema').click(); await collapsePanels();
  await canvasModelConnection(page, model, async () => { await page.getByText('实例参数与显示名称', { exact: true }).click(); await page.getByRole('checkbox', { name: 'toolCalls', exact: true }).check(); });
  await page.locator(`[data-node-id="${system}"] header`).dblclick(); await page.getByRole('textbox', { name: '系统提示', exact: true }).fill('需要读取网页时使用 read_webpage，url 从用户消息提取。'); await button('应用配置').click(); await button('关闭组件详情').click();
  const definition = await add('tools.define'), tool = await add('tools.execute'); await removeEdge(model, output); await wire(definition, 'tools', model, 'tools'); await wire(model, 'toolRequests', tool, 'toolRequests'); await wire(tool, 'results', output, 'toolResults');
  await run(); await evaluate(); await button('教学完成 · 开始公开验收题').click();
  for (const [index, id] of ['tool-introduction', 'tool-floatingpoint'].entries()) { await expect(page.getByLabel('选择任务')).toHaveValue(id); await run(); await evaluate(); await expect(page.locator('.workbench-progress strong')).toHaveText(`此方法 ${index + 1}/2`); if (index === 0) await confirmNextCase(page,'tool-floatingpoint'); }
  await checkpoint('05-l3-complete'); await page.locator('.workbench-result').press('Escape'); await expect(button('评测本次结果')).toBeFocused();
  await button('重新搭建 · 清空图').click(); await button('确认清空图').click(); await expect(page.locator('[data-node-id]')).toHaveCount(0); await expect(page.locator('.workbench-progress')).toContainText('已有历史通过版'); await button('恢复最后通过版').click(); await button('确认恢复通过版').click(); await expect(page.locator('[data-node-id]')).toHaveCount(8); await checkpoint('06-restored');
  const readDrafts = () => page.evaluate(() => new Promise((resolve, reject) => { const open = indexedDB.open('agent-learning-workbench-v2'); open.onerror = () => reject(open.error); open.onsuccess = () => { const tx = open.result.transaction('drafts'); const records = tx.objectStore('drafts').getAll(); records.onsuccess = () => resolve(records.result); records.onerror = () => reject(records.error); }; }));
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
  const beforeUpstream = await readDrafts();
  const l3Saved = await getJSON('/api/v1/canvas/levels/call-tools/last-passed');
  expect(beforeUpstream.find(d => d.graph.nodes.some(n => n.kind === 'tools.execute')).editorState.positions).toEqual(l3Saved.completion.editorState.positions);
  const navigate = async title => { await button('打开目录').click(); await page.locator('nav').getByRole('button').filter({ hasText: title }).click(); };
  await navigate('连接模型'); await expect(page.getByRole('region', { name: '接通模型工作台', exact: true })).toBeVisible();
  await button('运行设置').click(); await page.getByLabel('探索模型调用上限').selectOption('3'); await button('关闭设置').click();
  await run(); await evaluate(); await confirmNextCase(page,'connect-explain'); await run(); await evaluate();
  await button('留在画布').click();
  await navigate('组织消息'); await expect(page.getByRole('region', { name: '组装消息工作台', exact: true })).toBeVisible(); await expect(page.locator('[data-node-id]')).toHaveCount(6);
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const afterUpstream = await readDrafts();
  const downstream = drafts => drafts.find(d => d.graph.nodes.some(n => n.kind === 'messages.build') && !d.graph.nodes.some(n => n.kind === 'tools.execute'));
  expect(downstream(afterUpstream).graph).toEqual(downstream(beforeUpstream).graph);
  expect(downstream(afterUpstream).editorState.positions).toEqual(downstream(beforeUpstream).editorState.positions);
  await navigate('调用工具'); await expect(page.getByRole('region', { name: '调用工具工作台', exact: true })).toBeVisible(); await checkpoint('07-independent-copies');
  await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 2/2');
  await page.evaluate(async () => { const response = await fetch('/fixture-hold', { method: 'POST' }); if (!response.ok) throw Error('Fixture hold rejected'); });
  await canvasModelConnection(page, model);
  const beforeCancel = await counts();
  const started = page.waitForResponse(r => r.url().endsWith('/api/v1/runs') && r.request().method() === 'POST'); await button('运行').click(); await started; await expect.poll(async () => (await counts()).model).toBe(beforeCancel.model + 1);
  await expect(button('停止')).toBeEnabled(); await expect(page.locator('[data-add="input.current"]')).toBeDisabled(); await expect(button('打开目录')).toBeDisabled(); await expect(page.getByLabel('选择任务')).toBeDisabled();
  const node = page.locator(`.react-flow__node[data-id="${output}"]`);
  const position = () => node.evaluate(el => el.style.transform);
  const beforeLayout = await position(), header = await node.locator('header').boundingBox();
  await page.mouse.move(header.x + header.width / 2, header.y + header.height / 2); await page.mouse.down(); await page.mouse.move(header.x + header.width / 2 + 35, header.y + header.height / 2 + 15, { steps: 8 }); await page.mouse.up();
  await expect.poll(position).not.toBe(beforeLayout);
  if (await button('关闭组件详情').count()) await button('关闭组件详情').click();
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
  const keyboardLayout = await position(), keyboardAttempts = [];
  for (let attempt = 0; attempt < 4; attempt++) {
    await node.focus(); keyboardAttempts.push(await node.evaluate(el => ({ focused: document.activeElement === el, connected: el.isConnected, active: document.activeElement?.outerHTML.slice(0, 300) })));
    await page.keyboard.press('ArrowRight');
    try { await expect.poll(position, { timeout: 500 }).not.toBe(keyboardLayout); break; } catch { /* Reacquire focus only; require a real transform change below. */ }
  }
  console.log('RUN KEYBOARD', keyboardAttempts); await expect.poll(position).not.toBe(keyboardLayout);

  const cancelled = page.waitForResponse(r => /\/runs\/[^/]+\/cancel$/.test(r.url())); await button('停止').click(); expect((await cancelled).ok()).toBe(true);
  expect((await counts()).aborted).toBe(1);
  await openResults(page); await expect(page.locator('.workbench-output summary').first()).toContainText('已停止'); await expect(button('评测本次结果')).toBeDisabled(); await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 2/2'); await checkpoint('08-cancel-lock');
  return { counts: await counts(), restartEvidence, evaluations, runs, runLockAndCancel: true, keyboardAttempts, independentCopies: { before: beforeUpstream, after: afterUpstream }, nodeIds: { current, model, output, history, system, messages, definition, tool } };
}
