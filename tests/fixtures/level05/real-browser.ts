import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DraftSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import { sessionRoundReference, sessionRoundScope } from '../../../packages/levels/src';
import type { SessionRound } from '../../../packages/levels/src';
export async function stored(page: Page, table: string) {
  return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
}
export const draft = async (page: Page) => DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control'));
export const tab = async (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
export async function create(page: Page, name: string, topic: string) {
  await page.getByRole('button', { name: '新建会话', exact: true }).click(); const dialog = page.getByRole('dialog', { name: '新建独立会话' });
  await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic); await dialog.getByRole('button', { name: '确认保存' }).click(); await expect(dialog).not.toBeVisible();
}
export async function select(page: Page, name: string) { await tab(page, 'Session 会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
/** Same explicit keyboard operations as the accepted deterministic five-round gate. */
export async function wireRound(page: Page, round: SessionRound) {
  await tab(page, '内核编辑'); const current = await draft(page), solved = sessionRoundReference(SolutionSpecSchema.parse(current.solution), round), scope = sessionRoundScope(solved, round);
  await tab(page, '五轮教学'); await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click(); expect(JSON.parse(await page.locator('.session-course details pre').innerText())).toEqual(solved); expect((await draft(page)).solution).toEqual(current.solution); await tab(page, '内核编辑');
  const panel = page.locator('.session-kernel:visible').last();
  async function wire(from: string, to: string, reference = false) {
    const source = reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true }); const target = panel.getByRole('button', { name: to, exact: true });
    await expect(source).toBeEnabled(); await source.focus(); await page.keyboard.press('Enter'); await expect(source).toHaveAttribute('aria-pressed', 'true'); await expect(target).toBeEnabled(); await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  }
  for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
    const old = current.solution.agents[0]!.flow.nodes.find(n => n.id === node.id)?.inputs[port]; if (JSON.stringify(old) === JSON.stringify(value)) continue;
    if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`);
    else { const ref = scope.references.find(r => JSON.stringify(r.ref) === JSON.stringify(value)); if (!ref) throw Error('Reference port missing'); await wire(ref.label, `${node.id} input ${port}`, true); }
  }
  for (const edge of solved.agents[0]!.flow.edges) if (!current.solution.agents[0]!.flow.edges.some(e => e.from === edge.from && e.exit === edge.exit && e.to === edge.to)) await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  await expect.poll(async () => (await draft(page)).solution).toEqual(solved);
}
