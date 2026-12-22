// 会话关卡（第五、六关）共用的界面操作。
import type { Page } from '@playwright/test';
import { DraftSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import { getSessionLevel, sessionRoundReference } from '../../packages/levels/src';
// 只引文字，不引页面登记表：页面会带上样式文件，Playwright 读不了。第六关的端口没有另起名字。
import { REFERENCE_LABELS } from '../../apps/web/src/levels/session/level-05/copy';
import { button, expect, fillConnection, stored } from './support';

export const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
export const draft = async (page: Page, levelId = 'session-control') => DraftSchema.parse((await stored<{ levelId: string }>(page, 'drafts')).find(item => item.levelId === levelId));
export const running = (page: Page) => button(page, '停止当前工作区任务');
export const finished = async (page: Page) => { await expect(running(page)).toHaveCount(0, { timeout: 60_000 }); await expect(page.locator('.session-status:visible')).toContainText(/空闲|运行完成|运行失败/); };

/** 每个模型组件都填上 key。刷新以后 key 不在了，要重新填。 */
export async function connectModels(page: Page) {
  await tab(page, '接线');
  for (const entry of await page.locator('[data-configure-model]:visible').all()) { await entry.click(); await fillConnection(page); await button(page, '回到接线').click(); }
}
export async function create(page: Page, name: string, topic?: string) {
  await button(page, '新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建会话' });
  await dialog.getByLabel('会话名称').fill(name); if (topic) await dialog.getByLabel('主题').selectOption(topic);
  await dialog.getByRole('button', { name: '确定', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(page.locator('.session-main:visible h3').first()).toHaveText(name);
}
export async function select(page: Page, name: string) { await tab(page, '会话'); await page.locator('.session-list:visible').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main:visible h3').first()).toHaveText(name); }
export async function useExample(page: Page, kind: '当前任务' | '补充' | '下一任务') {
  await button(page, `使用示例文字：${kind}`).click(); await page.getByRole('dialog', { name: '示例文字' }).getByRole('button', { name: '填入输入框', exact: true }).click();
}
/** 只用键盘，把这一轮缺的线一条条接上。已经接着别处的线，要先勾“更换已有连接”。 */
export async function wireRound(page: Page, round: number, levelId = 'session-control') {
  await tab(page, '接线');
  const level = getSessionLevel(levelId)!, labels: Readonly<Record<string, string>> = levelId === 'session-control' ? REFERENCE_LABELS : {};
  const current = (await draft(page, levelId)).solution, solved = level.reference(SolutionSpecSchema.parse(current), round), scope = level.scope(solved, round);
  const panel = page.locator('.session-kernel:visible').last(), replace = panel.getByRole('checkbox', { name: '更换已有连接' });
  const wire = async (from: string, to: string, options: { reference?: boolean; occupied?: boolean } = {}) => {
    const source = options.reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true }), target = panel.getByRole('button', { name: to, exact: true });
    await replace.setChecked(!!options.occupied);
    await expect(source).toBeEnabled(); await source.focus(); await page.keyboard.press('Enter'); await expect(source).toHaveAttribute('aria-pressed', 'true');
    await expect(target).toBeEnabled(); await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  };
  const before = current.agents[0]!.flow;
  for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
    const previous = before.nodes.find(item => item.id === node.id)?.inputs[port], occupied = previous !== undefined;
    if (JSON.stringify(previous) === JSON.stringify(value)) continue;
    if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`, { occupied });
    else { const ref = scope.references.find(item => JSON.stringify(item.ref) === JSON.stringify(value))!; await wire(labels[ref.id] ?? ref.label, `${node.id} input ${port}`, { reference: true, occupied }); }
  }
  // 一个出口只接一根执行线。这个出口已经接着别处，就是换个去处。
  for (const edge of solved.agents[0]!.flow.edges) {
    const same = before.edges.filter(item => item.from === edge.from && item.exit === edge.exit);
    if (!same.some(item => item.to === edge.to)) await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`, { occupied: same.length > 0 });
  }
  // 执行线的先后顺序不影响方案，按起点和出口排好再比。
  const sorted = (value: unknown) => { const copy = structuredClone(value) as typeof solved; copy.agents[0]!.flow.edges.sort((a, b) => `${a.from}:${a.exit}`.localeCompare(`${b.from}:${b.exit}`)); return copy; };
  await expect.poll(async () => sorted((await draft(page, levelId)).solution)).toEqual(sorted(solved));
}
/** 第五关直接换成第 5 轮的参考接线。接线本身由 session.spec.ts 的第一个用例覆盖。 */
export async function jumpToLastRound(page: Page) {
  const value = await draft(page); value.solution = sessionRoundReference(SolutionSpecSchema.parse(value.solution), 5); value.editorState.fieldValues.sessionRound = 5;
  await page.evaluate(text => new Promise<void>(resolve => { const open = indexedDB.open('agent-learning-workspace-v2'); open.onsuccess = () => { const db = open.result, tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(JSON.parse(text)); tx.oncomplete = () => { db.close(); resolve(); }; }; }), JSON.stringify(value));
  await page.reload(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
}
/** 到“作品与评测”，用默认选好的作品评测。 */
export async function deliver(page: Page) { await tab(page, '作品与评测'); await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click(); }
