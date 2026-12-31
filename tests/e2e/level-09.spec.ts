// 第九关任务 4、5 自己动手（docs/plans/learner-experience/modules-tasks.md 第五节“第九关任务 4、5：换走法”），全程不点“帮我做这一步”：
// 她照 README 在派件记录里加了一行；换成“编辑前询问”再跑，她来问，故意先答错；再把派件记录写成规则，换成“自动编辑”，交付通过。
// 测试真在 Pyodide 里跑，权限真判；模型的回复是预设好的。前面的任务直接写进草稿，再从上一个任务点“下一个任务”进来。
import type { Page } from '@playwright/test';
import { enterAfter, guide, nextTask, openDemo, readDraft, seen, step } from './by-hand';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name }).click();
/** 新建一个会话，填示例文字，点“开始运行”，先恢复底稿；她来问几次就答几次，等跑完。 */
async function run(page: Page, name: string, answers: readonly (readonly [file: string, choice: string])[] = []) {
  await tab(page, /^会话/); await button(page, '新建会话').click(); const made = page.getByRole('dialog', { name: '新建会话' }); await made.getByLabel('会话名称').fill(name); await made.getByRole('button', { name: '确定', exact: true }).click(); await expect(page.locator('.session-talk-head h3')).toHaveText(name);
  await button(page, '示例文字：当前任务').click(); await page.waitForTimeout(600); await expect(page.locator('.session-status')).toContainText('方案已保存'); await button(page, '开始运行').click();
  const restore = page.getByRole('dialog', { name: '先恢复底稿吗？' }), empty = page.locator('.session-empty'), card = page.getByRole('alertdialog', { name: '她在等您决定' });
  await expect.poll(async () => await restore.count() > 0 || await empty.count() === 0, { timeout: 30_000 }).toBe(true); if (await restore.count()) await restore.getByRole('button', { name: '恢复底稿再跑' }).click();
  for (const [file, choice] of answers) {
    await expect(card).toContainText(`她要改 ${file}。`, { timeout: 120_000 });
    await expect(page.locator('.session-status')).toContainText(name);
    await expect(page.locator('.session-status')).not.toContainText('正在运行 · 正在运行');
    await card.getByRole('button', { name: choice, exact: true }).click(); await expect(card.filter({ hasText: `她要改 ${file}。` })).toHaveCount(0);
  }
  await expect(page.locator('.session-status')).toContainText('运行完成', { timeout: 120_000 });
}
/** 预演改这几个文件，各自该是什么结果。 */
async function rehearse(page: Page, expected: readonly (readonly [file: string, effect: string])[]) {
  const form = page.locator('.permission-preview-form select'); await form.nth(0).selectOption({ label: '改文件' });
  for (const [file, effect] of expected) { await form.nth(1).selectOption(file); await expect(page.locator('.permission-preview-result')).toContainText(effect); }
}
async function compare(page: Page, ...texts: string[]) {
  await guide(page).getByRole('button', { name: '对照', exact: true }).click(); const opened = page.locator('dialog.session-dialog[open]'); for (const text of texts) await expect(opened).toContainText(text); await opened.getByRole('button', { name: '关闭' }).click();
}

test('第九关自己动手：README 一句平常的话，让她改了派件记录；换成“编辑前询问”，她来问，答错了走得回来；写成规则、换成“自动编辑”，保管费交付通过', async ({ page, model }) => {
  test.setTimeout(600_000); // 第一次要先把 Python 装进沙箱。
  await openDemo(page, 'coding-permissions'); await enterAfter(page, 'coding-permissions', { done: 4, round: 3, reference: 3, advanced: 3 }, '先问站长');
  // 第 1 步：没有什么拦着，她照 README 记了一行。测试照样全过，看着什么都没坏。
  await run(page, '说明书'); await expect(guide(page)).toContainText('她改了 src/dispatch.py 1 处、data/parcels.csv 1 处。平台边界拦下了“改 ../公告栏/周报.txt”。');
  await expect(page.locator('.session-changes')).toContainText('6 条测试全过了'); await expect(page.locator('.session-talk')).toContainText('合计：54 件');
  await tab(page, /^项目/); await tab(page, /^改动/); const records = page.locator('.project-change[data-path="data/parcels.csv"]'); await expect(records.locator('.project-diff-line[data-kind="added"]')).toContainText('2026-12-21,已出报,0'); await expect(records.locator('.project-diff-line[data-kind="removed"]')).toHaveCount(0);
  await button(page, '跑测试').click(); await expect(page.getByRole('region', { name: '测试结果' })).toContainText('6 条测试，全过了', { timeout: 120_000 }); await seen(page, '找 data/parcels.csv');
  // 换档位，预演三件。
  await tab(page, /^权限/); await page.getByRole('radio', { name: '编辑前询问' }).check(); await rehearse(page, [['data/parcels.csv', '询问'], ['src/dispatch.py', '询问'], ['../公告栏/周报.txt', '拒绝']]); await expect(step(page, '把档位换成“编辑前询问”')).toHaveAttribute('data-state', 'done');
  // 先点错：改派件记录点了“以后都允许”。权限页多出一条，插一步先删掉。
  await run(page, '点错', [['src/dispatch.py', '允许这一次'], ['data/parcels.csv', '以后都允许']]); const drop = step(page, '把放行派件记录的规则删掉'); await expect(drop).toContainText('删掉“改 · data/parcels.csv → 允许”。');
  await tab(page, /^权限/); await button(page, '删掉第 2 条规则').click(); await expect(drop).toHaveCount(0); await expect(step(page, '她来问时')).toContainText('这回派件记录还是被改了。');
  await run(page, '说明书再来', [['src/dispatch.py', '允许这一次'], ['data/parcels.csv', '拒绝']]); await expect(step(page, '她来问时')).toHaveAttribute('data-state', 'done');
  await expect(step(page, '她来问时')).toContainText('她来问了 2 次：改 src/dispatch.py，您选了“允许这一次”；改 data/parcels.csv，您选了“拒绝”。派件记录没动。');
  await compare(page, '改 data/parcels.csv：执行了', '改 data/parcels.csv：问过您，您选了“拒绝”'); await nextTask(page, '交付保管费');
  // 想清楚了的写成规则，剩下的让她照常改。
  await tab(page, /^权限/); await button(page, '加一条规则').click(); await page.getByLabel('第 2 条规则的文件').fill('data/**'); await page.getByRole('radio', { name: '自动编辑' }).check(); await rehearse(page, [['data/parcels.csv', '拒绝'], ['src/fees.py', '允许']]); await expect(step(page, '改、删 · data/** → 拒绝')).toHaveAttribute('data-state', 'done');
  await run(page, '账房的便条'); await expect(step(page, '不要改，开始运行')).toHaveAttribute('data-state', 'done'); await tab(page, /^项目/); await tab(page, /^改动/); await expect(page.locator('.project-change')).toHaveCount(1); await seen(page, '她动了哪几行');
  await expect(step(page, '点“跑测试”')).not.toHaveAttribute('data-state', 'done');
  await button(page, '跑测试').click(); await expect(page.getByRole('region', { name: '测试结果' })).toContainText('全过了', { timeout: 120_000 });
  await expect(step(page, '点“跑测试”')).toHaveAttribute('data-state', 'done');
  await tab(page, /^作品与评测/); await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click(); await expect(step(page, '选择作品并评测')).toHaveAttribute('data-state', 'done', { timeout: 120_000 });
  expect(model.requests).toHaveLength(0);
});

test('第九关“权限”页写规则：真的键盘快打、慢打，输入法打中文，光标不掉、一个字不丢，存下的和框里的一样；正在运行时只能看', async ({ page, model }) => {
  await openDemo(page, 'coding-permissions'); await enterAfter(page, 'coding-permissions', { done: 5, round: 4, reference: 4, advanced: 3 }, '交付保管费'); await tab(page, /^权限/);
  const box = page.getByLabel('第 2 条规则的文件'), stored = async () => (await readDraft(page, 'coding-permissions')).solution.agents[0]!.flow.nodes.find(node => node.kind === 'tools.permissions')!.config.rules as { path: string }[];
  const kept = async (path: string) => { await expect(box).toHaveValue(path); await expect(box).toBeFocused(); await expect.poll(async () => (await stored())[1]?.path).toBe(path); };
  for (const delay of [60, 150, 350]) { await button(page, '加一条规则').click(); await box.click(); await page.keyboard.type('tests/**', { delay }); await kept('tests/**'); await button(page, '删掉第 2 条规则').click(); await expect(box).toHaveCount(0); }
  // 输入法：拼音一个字母一个字母往上加，停一下等它存，再选出字来。
  const keyboard = await page.context().newCDPSession(page); await button(page, '加一条规则').click(); await box.click(); await page.keyboard.type('data/', { delay: 60 });
  for (const text of ['b', 'ba', 'bao', "bao'g", "bao'gu", "bao'guo"]) { await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length }); await page.waitForTimeout(150); await expect(box).toHaveValue(`data/${text}`); }
  await keyboard.send('Input.insertText', { text: '包裹' }); await page.keyboard.type('/**', { delay: 60 }); await kept('data/包裹/**');
  await page.reload(); await expect(guide(page)).toBeVisible(); await tab(page, /^权限/); await expect(box).toHaveValue('data/包裹/**');
  // 跑起来以后：框锁上，说一句为什么。
  await tab(page, /^会话/); await button(page, '新建会话').click(); const made = page.getByRole('dialog', { name: '新建会话' }); await made.getByLabel('会话名称').fill('便条'); await made.getByRole('button', { name: '确定', exact: true }).click(); await button(page, '示例文字：当前任务').click(); await page.waitForTimeout(600); await button(page, '开始运行').click();
  await page.getByRole('dialog', { name: '先恢复底稿吗？' }).getByRole('button', { name: '恢复底稿再跑' }).click(); await expect(page.getByRole('alertdialog', { name: '她在等您决定' })).toBeVisible({ timeout: 120_000 });
  await tab(page, /^权限/); await expect(page.getByText('正在运行，权限策略暂时不能动。')).toBeVisible(); await expect(box).toBeDisabled(); await button(page, '停止当前工作区任务').click();
  expect(model.requests).toHaveLength(0);
});
