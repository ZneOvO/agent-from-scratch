// 会话关卡（第五、六关）共用的界面操作。
import type { Page } from '@playwright/test';
import { DraftSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import { sessionRoundReference } from '../../packages/levels/src';
import { button, expect, fillConnection, stored } from './support';

export const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
export const draft = async (page: Page, levelId = 'session-control') => DraftSchema.parse((await stored<{ levelId: string }>(page, 'drafts')).find(item => item.levelId === levelId));
/** 正在跑：会话页的“停止”，或者在别的页时顶上的那颗。 */
export const running = (page: Page) => page.getByRole('button', { name: /^停止(当前工作区任务)?$/ });
export const finished = async (page: Page) => { await expect(running(page)).toHaveCount(0, { timeout: 60_000 }); await expect(page.locator('.session-status:visible')).toContainText(/空闲|运行完成|运行失败/); };

/** 每个模型组件都填上 key。刷新以后 key 不在了，要重新填。 */
export async function connectModels(page: Page) {
  await tab(page, '接线');
  // 接线页是画布的关（第五关）：从右上角“运行设置”里点组件名。
  const settings = button(page, '运行设置');
  if (await settings.count()) {
    await settings.click(); const models = page.getByRole('dialog', { name: '运行设置' }).locator('.run-settings-models button'), count = await models.count(); expect(count).toBeGreaterThan(0);
    for (let at = 0; at < count; at++) { if (at) await settings.click(); await models.nth(at).click(); await fillConnection(page); await button(page, '回到接线').click(); }
    return;
  }
  for (const entry of await page.locator('[data-configure-model]:visible').all()) { await entry.click(); await fillConnection(page); await button(page, '回到接线').click(); }
}
export async function create(page: Page, name: string, topic?: string) {
  await button(page, '新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建会话' });
  await dialog.getByLabel('会话名称').fill(name); if (topic) await dialog.getByLabel('主题').selectOption(topic);
  await dialog.getByRole('button', { name: '确定', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(page.locator('.session-talk-head h3')).toHaveText(name);
}
export async function select(page: Page, name: string) { await tab(page, '会话'); await page.getByRole('navigation', { name: '会话名单' }).getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-talk-head h3')).toHaveText(name); }
export async function useExample(page: Page, kind: '当前任务' | '自动补充' | '自动排队') {
  await button(page, `示例文字：${kind}`).click();
}
/** 还没用上的那几行：存着的、等她看的补充、排着的下一件。 */
export const waiting = (page: Page, words?: string) => { const rows = page.locator('.session-waiting-row'); return words ? rows.filter({ hasText: words }) : rows; };
/** 正在跑的时候，同一个框写好下一件，点“排队”。 */
export async function queue(page: Page, words?: string) { if (words) await page.getByRole('textbox', { name: '后续任务文本' }).fill(words); await button(page, '排队').click(); await expect(waiting(page, '排队中').last()).toBeVisible(); }
/** 第五、六关：从组件箱拿出来，用鼠标从口拖到口。每一轮接哪几根，写成“从哪个口 → 到哪个口”；$1、$2 是这一轮新拿的第几张。 */
const CANVAS_WIRES: Readonly<Record<number, readonly (readonly [take: readonly string[], wires: readonly string[]])[]>> = {
  2: [[['session.save'], ['got.next → $1.enter', 'call.response → $1.response', 'tool.results → $1.results', '$1.next → history.repeat']], [['session.save'], ['predicate.false → $1.enter', 'call.response → $1.response', '$1.next → output.enter']]],
  3: [[['session.load'], ['$1.history → compose.history']]],
  4: [
    [['session.readSupplements', 'round.append'], ['SAVE_TOOL.next → $1.enter', '$1.empty → history.repeat', '$1.take → $2.enter', '$1.supplements → $2.content', '$2.next → history.repeat']],
    [['session.readSupplements', 'round.append'], ['SAVE_ANSWER.next → $1.enter', '$1.empty → output.enter', '$1.take → $2.enter', '$1.supplements → $2.content', '$2.next → history.repeat']],
  ],
  5: [[['session.nextTask'], ['READ_ANSWER.empty → $1.enter', 'call.response → $1.response', '$1.task → output.enter', '$1.empty → output.enter']]],
};
/** 第六关的两步：写摘要的那一串先单独搭好；检查用量放在每次叫她之前，“超过”接到那一串的头一张。 */
const CONTEXT_WIRES: typeof CANVAS_WIRES = {
  2: [[['context.split', 'llm.call', 'context.update'], ['$1.next → $2.enter', '$1.old → $2.messages', '$2.next → $3.enter', '$2.text → $3.summary', '$1.recent → $3.recent']]],
  4: [[['context.check'], ['history.next → $1.enter', '$1.under → call.enter', '$1.over → SPLIT.enter', 'UPDATE.next → history.repeat']]],
};
/** then 是接完以后引导轮到的那一步。 */
export async function wireCanvasRound(page: Page, round: number, levelId = 'session-control', then = '再在 A 上跑一次') {
  await tab(page, '接线'); const canvas = page.locator('.session-wiring'), intro = page.getByRole('dialog').getByRole('button', { name: '知道了' }); if (await intro.count()) await intro.click();
  const cards = () => canvas.locator('.canvas-node[data-node-id]').evaluateAll(nodes => nodes.map(node => (node as HTMLElement).dataset.nodeId!)), tidy = async () => { await button(page, '整理布局').click(); await page.waitForTimeout(300); };
  /** 从这个出口顺着线走，第一张这种卡。学习者自己拿的编号不固定。 */
  const along = async (from: string, exit: string, kind: string) => { const flow = (await draft(page, levelId)).solution.agents[0]!.flow; let id = flow.edges.find(edge => edge.from === from && edge.exit === exit)?.to; while (id && flow.nodes.find(node => node.id === id)?.kind !== kind) id = flow.edges.find(edge => edge.from === id && edge.exit === 'next')?.to; return id!; };
  for (const [take, wires] of (levelId === 'context-management' ? CONTEXT_WIRES : CANVAS_WIRES)[round] ?? []) {
    const taken: string[] = [];
    for (const kind of take) { const before = await cards(); await canvas.locator(`[data-add="${kind}"]`).click(); await expect.poll(async () => (await cards()).length).toBe(before.length + 1); taken.push((await cards()).find(id => !before.includes(id))!); }
    await tidy();
    const only = async (kind: string) => (await draft(page, levelId)).solution.agents[0]!.flow.nodes.find(node => node.kind === kind)!.id;
    const known = round < 4 ? {} : levelId === 'context-management' ? { SPLIT: await only('context.split'), UPDATE: await only('context.update') } : { SAVE_TOOL: await along('tool', 'next', 'session.save'), SAVE_ANSWER: await along('predicate', 'false', 'session.save'), READ_ANSWER: await along('predicate', 'false', 'session.readSupplements') } as Record<string, string>;
    for (const wire of wires) {
      const [from, to] = wire.split(' → ').map(end => { const [id, port] = end.split('.') as [string, string]; return { id: id.startsWith('$') ? taken[Number(id.slice(1)) - 1]! : (known as Record<string, string>)[id] ?? id, port }; }) as [{ id: string; port: string }, { id: string; port: string }];
      const at = async (key: string) => { const box = (await canvas.locator(`[data-port="${key}"]`).boundingBox())!; return [box.x + box.width / 2, box.y + box.height / 2] as const; };
      const [x, y] = await at(`${from.id}:output:${from.port}`), [u, v] = await at(`${to.id}:input:${to.port}`);
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move((x + u) / 2, (y + v) / 2, { steps: 4 }); await page.mouse.move(u, v, { steps: 4 }); await page.mouse.up();
      for (const key of [`${from.id}:output:${from.port}`, `${to.id}:input:${to.port}`]) await expect(canvas.locator('.canvas-port').filter({ has: page.locator(`[data-port="${key}"]`) }), `${wire}：${key}`).toHaveAttribute('data-connected', 'true');
    }
  }
  // 接出效果，引导里接线的几步就都打勾，轮到下一步。前一关的页面还在底下藏着，只看露在外面的。
  await expect(page.locator('.guide-steps:visible > li[data-state=now]')).toContainText(then);
}
/** 第五关直接换成第 5 轮的参考接线。接线本身由 session.spec.ts 的第一个用例覆盖。 */
export async function jumpToLastRound(page: Page) {
  const value = await draft(page); value.solution = sessionRoundReference(SolutionSpecSchema.parse(value.solution), 5); value.editorState.fieldValues.sessionRound = 5;
  await page.evaluate(text => new Promise<void>(resolve => { const open = indexedDB.open('agent-learning-workspace-v2'); open.onsuccess = () => { const db = open.result, tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(JSON.parse(text)); tx.oncomplete = () => { db.close(); resolve(); }; }; }), JSON.stringify(value));
  await page.reload(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
}
/** 到“作品与评测”，用默认选好的作品评测。 */
export async function deliver(page: Page) { await tab(page, '作品与评测'); await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click(); }
