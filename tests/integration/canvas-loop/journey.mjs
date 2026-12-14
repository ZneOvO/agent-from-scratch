import { openResults, returnToCanvas, expectEvaluation, confirmNextCase } from '../canvas-workbench/workbench-pages.mjs';
/* global indexedDB, fetch */
import { canvasModelConnection } from '../canvas-workbench/component-connection.mjs';
import { expect } from '@playwright/test';
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
export async function loopJourney(page, checkpoint = async () => {}, inspectTask) {
  const button = name => page.getByRole('button', { name, exact: true });
  const getJSON = path => page.evaluate(async path => { const r = await fetch(path); if (!r.ok) throw Error(`${path}: ${r.status}`); return r.json(); }, path);
  const counts = () => getJSON('/fixture-counts');
  const stored = (database, table) => page.evaluate(({ database, table }) => new Promise((resolve, reject) => { const request = indexedDB.open(database); request.onerror = () => reject(request.error); request.onsuccess = () => { const db = request.result, tx = db.transaction(table); const rows = tx.objectStore(table).getAll(); rows.onsuccess = () => { db.close(); resolve(rows.result); }; rows.onerror = () => reject(rows.error); }; }), { database, table });
  const draft = async () => (await stored('agent-learning-workbench-v2', 'drafts')).find(d => d.graph.nodes.some(n => n.kind === 'messages.appendToolResults'));
  const sessionDraft = async () => (await stored('agent-learning-workspace-v2', 'drafts')).find(d => d.levelId === 'session-control');
  const collapse = async () => { if (await button('关闭组件详情').count()) await button('关闭组件详情').click(); await returnToCanvas(page); for (const d of await page.locator('.workbench-diagnostics[open]').all()) await d.locator(':scope>summary').click(); };
  const add = async kind => { await collapse(); await page.locator(`[data-add="${kind}"]`).click(); await button('适配画布').click(); return page.locator(`[data-node-id^="${kind.replaceAll('.', '-')}-"]`).last().getAttribute('data-node-id'); };
  const removeNode = async id => { await collapse(); await page.locator(`.react-flow__node[data-id="${id}"]`).press('Enter'); await button('关闭组件详情').click(); await button('删除所选').click(); };
  const wire = async (from, output, to, input) => { await collapse(); await button('适配画布').click(); await button(`${from} 输出 ${output}`).focus(); await page.keyboard.press('Enter'); await expect(button(`${from} 输出 ${output}`)).toHaveAttribute('aria-pressed', 'true'); await button(`${to} 输入 ${input}`).focus(); await page.keyboard.press('Enter'); };
  const removeEdge = async (from, to) => { await collapse(); await button('适配画布').click(); const edge = page.locator(`.react-flow__edge[aria-label*="${from}"][aria-label*="${to}"]`); while (await edge.count()) { await edge.first().press('Enter'); await button('删除所选').click(); } await expect(edge).toHaveCount(0); };
  const runs = [], evaluations = [], transitions = [];
  const run = async (status = 'completed') => { await collapse(); for(const node of (await draft()).graph.nodes.filter(n=>n.kind==='llm.call'))await canvasModelConnection(page,node.id);if (inspectTask) await inspectTask(page);console.log('L4 RUN', await page.locator('.workbench-heading').innerText()); const sent = page.waitForResponse(r => r.url().endsWith('/api/v1/runs') && r.request().method() === 'POST'); await button('运行').click(); const response = await sent; expect(response.ok(), await response.text()).toBe(true); const id = (await response.json()).handle.runId; await openResults(page); await expect(page.locator('.workbench-output')).toContainText(id); await expect(page.locator('.workbench-output summary').first()).toContainText('完整证据已保存'); if (status === 'completed') await expect(button('评测本次结果')).toBeEnabled(); else await expect(button('评测本次结果')).toBeDisabled(); const view = await getJSON(`/api/v1/runs/${id}/evidence`); expect(view.run.status).toBe(status); runs.push(view); return view; };
  const evaluate = async (outcome = 'success') => { const before = await counts(), sent = page.waitForResponse(r => /\/runs\/[^/]+\/evaluate$/.test(r.url())); await button('评测本次结果').click(); const response = await sent, result = await response.json(); expect(response.ok(), JSON.stringify(result)).toBe(true); expect(result.judgment.outcome, JSON.stringify(result.judgment)).toBe(outcome); expect(await counts()).toEqual(before); evaluations.push(result); await expectEvaluation(page,result); return result; };
  await button('打开目录').click(); await page.locator('nav').getByRole('button').filter({ hasText: '构建循环' }).click(); await readTutorial(page, 'build-loop');
  await expect(page.getByRole('region', { name: '搭出循环工作台', exact: true })).toBeVisible();
  const inherited = await getJSON('/api/v1/canvas/levels/call-tools/last-passed');
  await expect(page.locator('[data-node-id]')).toHaveCount(inherited.completion.method.canonicalSolution.nodes.length);
  const ids = Object.fromEntries(inherited.completion.method.canonicalSolution.nodes.map(n => [n.kind, n.id]));
  const current = ids['input.current'], past = ids['input.history'], system = ids['system.prompt'], compose = ids['messages.build'], model = ids['llm.call'], output = ids.output, defs = ids['tools.define'], tool = ids['tools.execute'];
  await canvasModelConnection(page, model); await collapse();
  await expect(page.locator('[data-add="history.loop"]')).toHaveCount(0);
  const append = await add('messages.appendToolResults');
  await wire(compose, 'messages', append, 'messages'); await wire(model, 'response', append, 'response'); await wire(tool, 'results', append, 'results'); await removeEdge(tool, output); await wire(append, 'messages', output, 'messages');
  const initialOrder = [current, past, system, compose, defs, model, tool, append, output];
  for (let i = 0; i < initialOrder.length - 1; i++) await wire(initialOrder[i], 'next', initialOrder[i + 1], 'enter');
  await page.locator(`.react-flow__node[data-id="${current}"]`).press('Enter'); await page.getByLabel('设为控制入口', { exact: false }).check(); await button('应用配置').click(); await button('关闭组件详情').click();
  await wire(past, 'messages', append, 'messages'); await run('interrupted');
  await page.locator('.workbench-diagnostics>summary').click(); const returnFailure = page.locator('.workbench-diagnostics button').filter({ hasText: 'TOOL_GROUP_HISTORY' }); await expect(returnFailure).toContainText(append); await returnFailure.click(); await expect(page.locator('.component-details')).toBeVisible(); await checkpoint('00-wrong-return-located');
  await wire(compose, 'messages', append, 'messages');
  await run(); await evaluate(); await expect(button('教学完成 · 开始公开验收题')).toHaveCount(0); await checkpoint('01-loop-return');
  await button('查看并保留本轮作品').click(); await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const before1 = await draft(); await button('保留作品 · 进入第 2 轮').click(); await expect(page.locator('.workbench-heading')).toContainText('教学 2/3'); await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const after1 = await draft(); expect(after1.graph).toEqual(before1.graph); expect(after1.editorState).toEqual(before1.editorState); transitions.push({ before: before1, after: after1 });
  let branch = await add('branch.tools'); const finalOutput = output;
  await removeEdge(append, output);
  await wire(model, 'toolRequests', branch, 'toolRequests'); await wire(model, 'next', branch, 'enter'); await wire(branch, 'true', tool, 'enter'); await wire(branch, 'false', finalOutput, 'enter');
  await wire(append, 'next', current, 'enter'); await wire(tool, 'results', finalOutput, 'toolResults');
  const beforeWrongExit = await counts(), rejected = page.waitForResponse(r => r.url().endsWith('/canvas/compile'));
  await button('运行').click(); expect((await (await rejected).json()).ok).toBe(false);
  await page.locator('.workbench-diagnostics>summary').click(); const exitFailure = page.locator('.workbench-diagnostics button').filter({ hasText: 'INPUT_NOT_AVAILABLE' }).filter({hasText:finalOutput}); await expect(exitFailure).toBeVisible(); await exitFailure.click(); await expect(page.locator('.component-details')).toContainText('未启动，未产生本轮证据'); expect(await counts()).toEqual(beforeWrongExit); await checkpoint('01b-wrong-exit-located');
  await removeEdge(tool,output); await wire(model,'text',output,'text'); const beforeResume = await counts(); const resumed = await run(); await evaluate(); expect((await counts()).tool).toBe(beforeResume.tool); expect(resumed.run.target.sourceRunId).toBe(runs[1].run.runId); expect(resumed.evidence.modelCalls[0].request.messages.some(m => m.role === 'tool')).toBe(true); await checkpoint('02-loop-resume');
  await button('查看并保留本轮作品').click(); const before2 = await draft(); await button('保留作品 · 进入第 3 轮').click(); await expect(page.locator('.workbench-heading')).toContainText('教学 3/3'); await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const after2 = await draft(); expect(after2.graph).toEqual(before2.graph); expect(after2.editorState).toEqual(before2.editorState); transitions.push({ before: before2, after: after2 });
  // Respect the real read/start rate windows before the expanded third-round journey.
  await page.waitForTimeout(61000);
  // Legal static expansion executes, even with a correct answer; it cannot satisfy the loop mechanism.
  await removeNode(branch); await removeEdge(model,output); await wire(model,'next',tool,'enter');
  const second = await add('llm.call'); await wire(append, 'messages', second, 'messages'); await wire(second, 'text', output, 'text'); await wire(append, 'next', second, 'enter'); await wire(second, 'next', output, 'enter');
  await run(); const staticResult = await evaluate('failure'); expect(staticResult.judgment.diagnostics.some(d => d.code === 'LOOP_BACKEDGE_REQUIRED')).toBe(true); await checkpoint('03-static-chain-rejected');
  await removeNode(second); branch = await add('branch.tools'); await wire(model,'text',output,'text');
  const history = await add('history.loop');
  await wire(compose, 'messages', history, 'initial'); await wire(append, 'messages', history, 'update'); await wire(history, 'messages', model, 'messages'); await wire(history, 'messages', append, 'messages'); await wire(model, 'toolRequests', branch, 'toolRequests');
  for (const [from, to] of [[current, past], [past, system], [system, compose], [compose, defs], [defs, history], [history, model], [model, branch], [tool, append]]) await wire(from, 'next', to, 'enter');
  await wire(branch, 'true', tool, 'enter'); await wire(branch, 'false', finalOutput, 'enter'); await wire(append, 'next', history, 'repeat');
  await page.locator(`.react-flow__node[data-id="${current}"]`).press('Enter'); await page.getByLabel('设为控制入口', { exact: false }).check(); await button('应用配置').click(); await button('关闭组件详情').click();
  await run(); await evaluate(); await button('教学完成 · 开始公开验收题').click();
  for (const [index, id] of ['loop-two-pages', 'loop-three-pages'].entries()) {
    await expect(page.getByLabel('选择任务')).toHaveValue(id);
    const view = await run(); expect(view.evidence.controlEdges.some(e => e.backEdge)).toBe(true); expect(view.evidence.toolCalls).toHaveLength(index + 2); await evaluate(); await expect(page.locator('.workbench-progress strong')).toHaveText(`此方法 ${index + 1}/2`);
    if (!index) { await confirmNextCase(page,'loop-three-pages'); const beforeNext = await getJSON('/api/v1/canvas/levels/build-loop/last-passed'); expect(beforeNext.completion).toBeNull(); }
  }
  expect(runs.at(-1).run.method.methodHash).toBe(runs.at(-2).run.method.methodHash); await checkpoint('04-loop-complete');
  const passed = await getJSON('/api/v1/canvas/levels/build-loop/last-passed'); await button('进入下一关').click(); await readTutorial(page, 'session-control'); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  const imported = await sessionDraft(); expect(imported.solution.bindings).toEqual(passed.execution.solution.bindings); expect(imported.solution.agents[0].flow.edges).toEqual(passed.execution.solution.agents[0].flow.edges); expect(imported.editorState.fieldValues.canvasV2.graph).toEqual(passed.completion.method.canonicalSolution); expect(imported.editorState.fieldValues.sessionRound).toBe(1);
  await button('我还不熟悉，逐轮学习').click(); await expect(page.locator('.session-status')).toContainText('草稿已保存');
  await page.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  for (const [name, topic] of [['A 新版循环', 'arithmetic'], ['B 新版循环', 'conditionals']]) { await button('新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建独立会话' }); await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic); await dialog.getByRole('button', { name: '确认保存' }).click(); await expect(dialog).not.toBeVisible(); await page.getByLabel('当前任务文本').fill('准备我的独立学习任务'); await button('准备输入（不启动）').click(); await expect(page.getByLabel('当前任务文本')).toHaveValue(''); }
  await page.getByRole('tab', { name: '五轮教学', exact: true }).click(); await button('进入第 2 轮，显式连接新能力').click();
  const unfinished = await sessionDraft(); await page.getByRole('tab', { name: '五轮教学', exact: true }).click(); await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click();
  const solved = JSON.parse(await page.locator('.session-course details').filter({ has: page.getByText('当前实际内核的完整接线参考（只读）', { exact: true }) }).locator('pre').innerText());
  await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); const panel = page.locator('.session-kernel:visible');
  const sessionWire = async (from, to) => { const source = panel.getByRole('button', { name: from, exact: true }), target = panel.getByRole('button', { name: to, exact: true }); await source.focus(); await page.keyboard.press('Enter'); await expect(source).toHaveAttribute('aria-pressed', 'true'); await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false'); await expect(panel.getByRole('checkbox', { name: '更换已有连接' })).toBeEnabled(); };
  for (const node of solved.agents[0].flow.nodes) for (const [port, value] of Object.entries(node.inputs)) if (JSON.stringify(unfinished.solution.agents[0].flow.nodes.find(n => n.id === node.id)?.inputs[port]) !== JSON.stringify(value)) { expect(value.kind).toBe('output'); await sessionWire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`); }
  for (const edge of solved.agents[0].flow.edges) if (!unfinished.solution.agents[0].flow.edges.some(e => e.from === edge.from && e.to === edge.to && e.exit === edge.exit)) await sessionWire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  await expect.poll(async () => (await sessionDraft()).solution).toEqual(solved); await button('检查当前方案与配置身份').click(); await checkpoint('05-session-import');
  for(const entry of await page.locator('[data-configure-model]').all()){await entry.click();await button('新连接').click();await page.getByLabel('API key',{exact:true}).fill('invalid-g01-session-ui');await page.locator('[data-action=save-component-connection]').click();await expect(page.locator('.connection-phase')).toHaveText('已绑定');await button('返回内核').click();}
  await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await page.getByLabel('当前任务文本').fill('请使用 read_webpage 读取 https://docs.python.org/3/tutorial/controlflow.html 并整理笔记。'); await button('提交并启动当前任务').click();
  await expect(page.getByLabel('当前任务文本')).toHaveValue(''); await expect(button('停止当前工作区任务')).not.toBeVisible({ timeout: 30000 }); await expect(page.getByLabel('真实保存的聊天')).toContainText('Fixture complete answer.');
  await page.evaluate(() => fetch('/fixture-hold', { method: 'POST' })); await page.getByLabel('当前任务文本').fill('请再次整理资料'); await button('提交并启动当前任务').click(); await expect(button('停止当前工作区任务')).toBeVisible(); await button('停止当前工作区任务').click(); await expect(button('停止当前工作区任务')).not.toBeVisible({ timeout: 30000 }); await button('恢复连接与已保存会话').click(); await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办|已停止/); await checkpoint('06-session-stopped-restored');
  return { runs, evaluations, transitions, inherited, passed, imported, sessionDraft: await sessionDraft(), sessionHeads: await stored('agent-learning-workspace-v2', 'sessionHeads'), counts: await counts() };
}
