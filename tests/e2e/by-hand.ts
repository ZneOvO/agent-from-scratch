// 自己动手的用例共用的操作：跳到一个任务前面，从组件箱拿、用鼠标拖线、双击“工具定义”加工具、自己点运行。都不点“帮我做这一步”。
// 收成模块、进去、出来三样，第二到第四关的画布和会话关的接线页都能用。
import type { Page } from '@playwright/test';
import { DraftSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import type { ModuleKind } from '@agent-learning/contracts';
import { getSessionLevel } from '../../packages/levels/src';
import { button, expect } from './support';

const DATABASE = 'agent-learning-demo-workspace-v2';
export const guide = (page: Page) => page.locator('.session-guide');
/** 引导现在轮到哪一步；做完了是“这个任务做完了”。 */
export const at = (page: Page) => guide(page).locator('.guide-announce');
export const step = (page: Page, text: string) => guide(page).locator('.guide-steps > li').filter({ hasText: text });
export const readDraft = async (page: Page, levelId: string) => DraftSchema.parse(await page.evaluate(([name, level]) => new Promise(resolve => { const open = indexedDB.open(name!); open.onsuccess = () => { const db = open.result, all = db.transaction('drafts').objectStore('drafts').getAll(); all.onsuccess = () => { db.close(); resolve((all.result as { levelId: string }[]).find(item => item.levelId === level)); }; }; }), [DATABASE, levelId]));
/** 打开一关的演示，跳过开场。 */
export async function openDemo(page: Page, levelId: string) {
  await page.goto(`/?demo=${levelId}`); const story = page.getByRole('dialog').getByRole('button', { name: '跳过' }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.click(); await expect(guide(page)).toBeVisible();
}
/**
 * 跳到这个任务的前一个刚做完的时候，再自己点“下一个任务”进去：组件箱、工具该不该给，由页面自己算。
 * done 是前一个任务（从 1 数，导入也算）；round 是它在第几轮；reference 是方案照第几轮接好，0 就是刚带过来的样子；advanced 是放过第几轮的新组件。
 */
export async function enterAfter(page: Page, levelId: string, { done, round, reference, advanced }: { done: number; round: number; reference: number; advanced: number }, next: string) {
  // 刚打开时页面自己还会存一次（回复上限）：等它存完再动，不然点的、写的都会被盖掉。
  const settled = async () => { await expect(page.locator('.session-status')).toContainText('方案已保存'); await page.waitForTimeout(600); };
  await settled();
  const draft = await readDraft(page, levelId), definition = getSessionLevel(levelId)!, solution = SolutionSpecSchema.parse(draft.solution);
  draft.solution = reference ? definition.reference(solution, reference) : solution;
  draft.editorState.fieldValues = { ...draft.editorState.fieldValues, sessionRound: round, sessionAdvanced: advanced, sessionGuide: { task: done, looked: [], skipped: [], did: true, finished: false } };
  await page.evaluate(([name, text]) => new Promise<void>(resolve => { const open = indexedDB.open(name!); open.onsuccess = () => { const db = open.result, tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(JSON.parse(text!)); tx.oncomplete = () => { db.close(); resolve(); }; }; }), [DATABASE, JSON.stringify(draft)]);
  await page.reload(); await expect(guide(page)).toBeVisible(); await settled(); await nextTask(page, next);
}
export async function nextTask(page: Page, title: string) { const next = guide(page).getByRole('button', { name: `下一个任务：${title}` }); await expect(next).toBeEnabled({ timeout: 60_000 }); await next.click(); }
/** 到接线页，关掉新组件的介绍。 */
export async function toWiring(page: Page) {
  const tab = page.getByRole('tab', { name: /^接线/ }), intro = page.locator('dialog.intro-dialog[open]').getByRole('button', { name: '知道了' });
  if (await tab.getAttribute('aria-selected') !== 'true') await tab.click();
  await expect(page.locator('.session-wiring .canvas-node').first()).toBeVisible(); await page.waitForTimeout(300); if (await intro.count()) await intro.click();
}
const cards = (page: Page) => page.locator('.session-wiring .canvas-node[data-node-id]').evaluateAll(nodes => nodes.map(node => (node as HTMLElement).dataset.nodeId!));
/** 从组件箱点一下拿出来，返回新卡的编号。 */
export async function take(page: Page, kind: string): Promise<string> {
  const before = await cards(page); await page.locator(`.session-wiring [data-add="${kind}"]`).click(); await expect.poll(async () => (await cards(page)).length).toBe(before.length + 1);
  return (await cards(page)).find(id => !before.includes(id))!;
}
/** 用鼠标从口拖到口。写成“哪张.哪个口 → 哪张.哪个口”。 */
export async function drag(page: Page, wire: string) {
  const [from, to] = wire.split(' → ').map((end, index) => { const cut = end.lastIndexOf('.'); return `${end.slice(0, cut)}:${index ? 'input' : 'output'}:${end.slice(cut + 1)}`; }) as [string, string];
  const canvas = page.locator('.session-wiring'), center = async (key: string) => { const box = (await canvas.locator(`[data-port="${key}"]`).boundingBox())!; return [box.x + box.width / 2, box.y + box.height / 2] as const; };
  await page.waitForTimeout(400); const [x, y] = await center(from), [u, v] = await center(to);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move((x + u) / 2, (y + v) / 2, { steps: 6 }); await page.mouse.move(u, v, { steps: 6 }); await page.mouse.up();
  for (const key of [from, to]) await expect(canvas.locator('.canvas-port').filter({ has: page.locator(`[data-port="${key}"]`) }), `${wire}：${key}`).toHaveAttribute('data-connected', 'true');
}
const moduleCard = (page: Page, module: ModuleKind) => page.locator(`.canvas-module-card[data-module="${module}"]`), moduleBar = (page: Page) => page.locator('.canvas-module-bar');
/** 按住 Shift 一张一张点，再点“收成模块”；头一次收这个模块会弹介绍，看完关掉。names 是卡片上的名字，一样的名字写几次就点几张。 */
export async function collect(page: Page, module: ModuleKind, names: readonly string[]) {
  for (const [index, name] of names.entries()) await page.locator('.canvas-node').filter({ has: page.locator('header').getByText(name, { exact: true }) }).nth(names.slice(0, index).filter(item => item === name).length).locator('header').first().click({ modifiers: ['Shift'] });
  await page.locator('.canvas-module-collect').click(); await expect(moduleCard(page, module)).toBeVisible();
  const intro = page.locator('dialog.intro-dialog[open]').getByRole('button', { name: '知道了' }); await page.waitForTimeout(300); if (await intro.count()) await intro.click();
}
/** 双击模块卡进到里面。 */
export async function enterModule(page: Page, module: ModuleKind) { await moduleCard(page, module).locator('header').first().dblclick(); await expect(moduleBar(page)).toBeVisible(); await page.waitForTimeout(300); }
/** 点“回到上一层”出来。 */
export async function leaveModule(page: Page, module: ModuleKind) { await page.locator('.canvas-module-back').click(); await expect(moduleBar(page)).toHaveCount(0); await expect(moduleCard(page, module)).toBeVisible(); await page.waitForTimeout(300); }
/** 双击“工具定义”打开它。 */
export async function openTools(page: Page) { await page.locator('.session-wiring .canvas-node').filter({ hasText: '工具定义' }).locator('header').first().dblclick(); const dialog = page.getByRole('dialog', { name: '工具定义' }); await expect(dialog).toBeVisible(); return dialog; }
/** 新建一个会话，填上示例文字，自己点“开始运行”，等它跑完。 */
export async function runSample(page: Page, name: string) {
  await page.getByRole('tab', { name: /^会话/ }).click(); await button(page, '新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建会话' }); await dialog.getByLabel('会话名称').fill(name); await dialog.getByRole('button', { name: '确定', exact: true }).click(); await expect(page.locator('.session-talk-head h3')).toHaveText(name);
  // 画布的样子停手以后才存，存的那一下按钮是灰的：等它存完再点。
  await button(page, '示例文字：当前任务').click(); await page.waitForTimeout(600); await expect(page.locator('.session-status')).toContainText('方案已保存'); await button(page, '开始运行').click();
  // 第九关先问要不要恢复底稿；别的关直接就跑。
  const ask = page.getByRole('dialog').getByRole('button', { name: /恢复底稿再/ }), empty = page.locator('.session-empty');
  await expect.poll(async () => await ask.count() > 0 || await empty.count() === 0, { timeout: 30_000 }).toBe(true); if (await ask.count()) await ask.click();
  await expect(page.locator('.session-status')).toContainText('运行完成', { timeout: 120_000 });
}
/** 要看的步骤：点气泡上的“看完了”。 */
export async function seen(page: Page, title: string) { const bubble = page.locator('.coach-bubble'); await expect(bubble.locator('h4')).toHaveText(title, { timeout: 30_000 }); await bubble.getByRole('button', { name: '看完了' }).click(); }
