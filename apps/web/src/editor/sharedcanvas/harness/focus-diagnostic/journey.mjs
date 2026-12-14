/* global window, document, fetch, indexedDB, requestAnimationFrame, MutationObserver */
import { expect } from '@playwright/test';
export async function journey(page) {
  const button = name => page.getByRole('button', { name, exact: true });
  await page.getByRole('heading', { name: '接通模型', exact: true }).waitFor();
  await page.getByText('连接与共同设置 · 待绑定', { exact: true }).click();
  await page.getByLabel('API key', { exact: true }).fill('dummy-canvas-ui-only');
  await button('绑定当前会话').click();
  await page.getByText('连接与共同设置 · 已绑定', { exact: true }).click();
  const ids = {};
  for (const kind of ['input.current', 'llm.call', 'output']) {
    await page.locator(`[data-add="${kind}"]`).click();
    ids[kind] = await page.locator(`[data-node-id^="${kind.replaceAll('.', '-')}-"]`).last().getAttribute('data-node-id');
    await button('关闭详情').click(); await button('适配画布').click();
  }
  for (const [from, to] of [['input.current', 'llm.call'], ['llm.call', 'output']]) {
    await button(`${ids[from]} 输出 text`).click(); await button(`${ids[to]} 输入 text`).click();
  }
  const readDraft = () => page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('agent-learning-workbench-v2'); open.onerror = () => reject(open.error);
    open.onsuccess = () => { const db = open.result; const tx = db.transaction('drafts'); const get = tx.objectStore('drafts').getAll(); get.onsuccess = () => { resolve(get.result[0]); db.close(); }; get.onerror = () => reject(get.error); };
  }));
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const savedBefore = await readDraft();
  await page.evaluate(async () => { const r = await fetch('/fixture-hold', { method: 'POST' }); if (!r.ok) throw Error('hold failed'); });
  await button('运行').click(); await expect(button('停止')).toBeEnabled(); await expect(page.locator('[data-add="output"]')).toBeDisabled();
  const edge = page.locator('.react-flow__edge').first();
  await edge.focus(); const originalEdge = await edge.elementHandle();
  await expect(edge).toBeFocused();
  await page.waitForResponse(r => /\/runs\/[^/]+\/evidence$/.test(r.url()));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const edgePoll = await originalEdge.evaluate(el => ({ connected: el.isConnected, focused: el === document.activeElement, hasFocus: document.hasFocus(), active: document.activeElement?.outerHTML.slice(0, 350) })); console.log('EDGE-POLL', JSON.stringify(edgePoll));
  await expect(edge).toBeFocused();
  const node = page.locator(`.react-flow__node[data-id="${ids.output}"]`);
  const position = () => node.evaluate(el => el.style.transform);
  const beforeLayout = await position(), header = await node.locator('header').boundingBox();
  await page.mouse.move(header.x + header.width / 2, header.y + header.height / 2); await page.mouse.down(); await page.mouse.move(header.x + header.width / 2 + 35, header.y + header.height / 2 + 15, { steps: 8 }); await page.mouse.up();
  await expect.poll(position).not.toBe(beforeLayout);
  if (await button('关闭详情').count()) await button('关闭详情').click();
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
  const keyboardLayout = await position(), keyboardAttempts = [], savedBeforeKeyboard = await readDraft();
  await page.evaluate(() => {
    window.focusProbe = { events: [] };
    for (const type of ['keydown', 'focusin', 'focusout']) document.addEventListener(type, event => window.focusProbe.events.push({ type, key: event.key, target: event.target.outerHTML.slice(0, 350), active: document.activeElement?.outerHTML.slice(0, 350) }), true);
  });
  const prior = await node.elementHandle();
  const readProbe = async () => ({ ...(await prior.evaluate(el => ({ connected: el.isConnected, active: document.activeElement?.outerHTML.slice(0, 350), focused: document.activeElement === el, hasFocus: document.hasFocus(), rect: el.getBoundingClientRect().toJSON(), events: window.focusProbe.events }))), transform: await position() });
  await node.focus(); keyboardAttempts.push({ stage: 'after-focus', ...await readProbe() }); console.log('FOCUS-PROBE', JSON.stringify(keyboardAttempts.at(-1)));
  await node.evaluate(el => {
    window.focusProbe.mutations = [];
    const observe = new MutationObserver(records => { for (const record of records) window.focusProbe.mutations.push({ attribute: record.attributeName, oldValue: record.oldValue, style: el.getAttribute('style'), connected: el.isConnected, focused: document.activeElement === el }); });
    observe.observe(el, { attributes: true, attributeOldValue: true });
  });
  await page.waitForResponse(r => /\/runs\/[^/]+\/evidence$/.test(r.url()));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  keyboardAttempts.push({ stage: 'after-live-poll', ...await readProbe(), mutations: await page.evaluate(() => window.focusProbe.mutations) }); console.log('FOCUS-PROBE', JSON.stringify(keyboardAttempts.at(-1)));
  expect(keyboardAttempts.at(-1).mutations).toEqual([]);
  await expect(node).toBeFocused(); await page.keyboard.press('ArrowRight');
  keyboardAttempts.push({ stage: 'after-arrow', ...await readProbe() }); console.log('FOCUS-PROBE', JSON.stringify(keyboardAttempts.at(-1)));
  const xy = value => value.match(/translate\(([-.\d]+)px, ([-.\d]+)px\)/).slice(1).map(Number);
  const [beforeX, beforeY] = xy(keyboardLayout);
  await expect.poll(position).toBe(`translate(${beforeX + 10}px, ${beforeY}px)`);
  await button('停止').click(); await expect(page.locator('.workbench-output summary').first()).toContainText('cancelled');
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const savedAfter = await readDraft();
  expect(savedAfter.graph).toEqual(savedBefore.graph);
  expect(savedAfter.editorState.positions[ids.output]).toEqual({ x: savedBeforeKeyboard.editorState.positions[ids.output].x + 10, y: savedBeforeKeyboard.editorState.positions[ids.output].y });
  expect(JSON.stringify(savedAfter)).not.toContain('measured');
  await edge.focus(); await expect(edge).toBeFocused(); await page.keyboard.press('Enter');
  await expect(edge).toHaveClass(/selected/); await expect(page.locator('.react-flow__node.selected')).toHaveCount(0); await expect(button('删除所选')).toBeFocused();
  const edgeId = await edge.getAttribute('data-id'); await page.keyboard.press('Delete'); await expect(page.locator(`.react-flow__edge[data-id="${edgeId}"]`)).toHaveCount(0);
  await button('撤销').click(); await expect(page.locator(`.react-flow__edge[data-id="${edgeId}"]`)).toHaveCount(1);
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); expect((await readDraft()).graph).toEqual(savedBefore.graph);
  await page.reload(); await page.getByRole('heading', { name: '接通模型', exact: true }).waitFor();
  await expect.poll(position).toBe(`translate(${beforeX + 10}px, ${beforeY}px)`);
  return { edgePoll, keyboardAttempts, exactDelta: { x: 10, y: 0 }, savedBefore, savedBeforeKeyboard, savedAfter, graphUnchanged: true, persistedLayoutAfterReload: true, edgeKeyboardDeleteUndo: true };
}