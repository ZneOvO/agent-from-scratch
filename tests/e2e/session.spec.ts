// 第五关的学习流程：五轮接线和运行、A/B 交付、刷新页面、两个标签页。模型的回复是假的，别的都是正式代码。
import type { Page } from '@playwright/test';
import type { CompletionSnapshot, SessionInput } from '@agent-learning/contracts';
import { artifact } from '../fixtures/level05/session-artifact';
import { connectModels, create, deliver, draft, finished, jumpToLastRound, queue, running, select, tab, useExample, waiting, wireCanvasRound } from './session-page';
import { button, doneDialog, expect, fillConnection, openCourse, openLevel, passCanvasLevels, stored, takeDoneDialog, test } from './support';

// 接线页铺满整页，二十来张卡照 1080p 摆。
test.use({ viewport: { width: 1920, height: 1080 } });
async function openSession(page: Page) {
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '会话与运行控制', 'session-control');
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
}
test('跟着右边的引导，每个任务都自己接线、运行，A、B 两份作品通过检查；改坏 A 就不通过，重做就通过', async ({ page, model }) => {
  test.setTimeout(400_000);
  await openSession(page); await tab(page, '会话');
  for (const [name, topic] of [['A 寄信小测', 'mailing'], ['B 线路小测', 'timetable']] as const) { await create(page, name, topic); await useExample(page, '当前任务'); await button(page, '先存着，不运行').click(); }
  // 任务 1 最后一步：两边都存好了还不算，要真的切回 A。
  await expect(page.locator('.guide-announce')).toContainText('第 4 / 4 步'); await select(page, 'A 寄信小测'); await expect(page.locator('.guide-announce')).toContainText('这个任务做完了');
  const before = model.requests.length, guide = page.locator('.session-guide');
  /** 在这个会话上跑这一轮要的那一次。 */
  const runOn = async (round: number, name: string) => {
    await select(page, name);
    if (!await page.getByRole('textbox', { name: '当前任务文本' }).inputValue()) await useExample(page, '当前任务');
    if (round === 4) await useExample(page, '自动补充');
    if (round === 5) await useExample(page, '自动排队');
    if (round >= 4) await page.getByRole('checkbox', { name: round === 4 ? '自动补充' : '自动排队', exact: true }).setChecked(round === 4);
    if (round >= 4) model.hold();
    const count = model.requests.length;
    await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBeGreaterThan(count);
    // 第 4 轮自动发补充，第 5 轮手动排队下一任务。都在第一次模型调用还没回复的时候。
    if (round === 4) await expect(waiting(page).last()).toContainText('补充，等她看');
    if (round === 5) await queue(page);
    model.release(); await finished(page);
  };
  const seeRequests = async () => { await button(page, '看每次递给她什么').last().click(); const sent = page.getByRole('dialog', { name: '每次递给她什么' }); await expect(sent.locator('[data-kind=user]').first()).toBeVisible(); return sent; };
  for (const [round, title] of [[2, '记进登记簿'], [3, '接着上次办'], [4, '客人补一句'], [5, '再排一件']] as const) {
    // 每个任务第一步先照旧跑一次，不能跳过；组件箱随后多出新组件，自己拿出来，用鼠标接上。
    await guide.getByRole('button', { name: `下一个任务：${title}` }).click();
    if (round === 2) {
      // 进任务 2，页面停在 A，存着的那条就能跑。没接模型：“开始运行”灰着，就在这一页打开设置，接好就亮。
      await expect(page.getByText('点“开始运行”就跑这条')).toBeVisible(); await expect(button(page, '开始运行')).toBeDisabled(); if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/no-model.png` });
      await button(page, '先接上模型').click(); await expect(page.getByRole('dialog', { name: /^LLM Call/ })).toBeVisible(); if (process.env.E2E_SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.E2E_SHOTS}/no-model-settings.png` }); }
      await fillConnection(page); await button(page, '回到会话').click(); await expect(button(page, '开始运行')).toBeEnabled(); await expect(button(page, '先接上模型')).toHaveCount(0);
    }
    await expect(guide.getByRole('button', { name: '跳过这一步' })).toHaveCount(0); if (round > 2) await useExample(page, '当前任务'); await button(page, '开始运行').click(); await expect(page.locator('.guide-steps > li').first()).toHaveAttribute('data-state', 'done', { timeout: 30_000 }); await finished(page);
    // 任务 3 先看看她收到了什么，看过才轮到接线。
    if (round === 3) { const sent = await seeRequests(); await sent.getByRole('button', { name: '关闭' }).click(); }
    await expect.poll(async () => (await draft(page)).editorState.fieldValues.sessionAdvanced).toBe(round); await wireCanvasRound(page, round, 'session-control', round === 5 ? '收成一个模块' : undefined);
    // 接完“检查下一任务”，要收成“答复处理”才能往下走：圈着哪张就按住 Shift 点哪张。
    if (round === 5) { const ringed = page.locator('.canvas-node:visible').filter({ has: page.locator('.canvas-spot-tag') }); for (let left = await ringed.count(); left; left--) { await ringed.first().locator('header').click({ modifiers: ['Shift'] }); await expect(ringed).toHaveCount(left - 1); } await page.locator('.canvas-module-collect:visible').click(); await expect(page.locator('.canvas-module-card[data-module="answer"]:visible')).toContainText('4 样'); }
    // 任务 2 两位客人都跑；任务 3、4、5 只跑 A，跑成了就能进下一个。
    for (const name of round === 2 ? ['A 寄信小测', 'B 线路小测'] : ['A 寄信小测']) await runOn(round, name);
    // 任务 3 载入了任务 2 存下的对话：“看每次递给她什么”里，这次的任务前面有以前的话。
    if (round === 3) { const sent = await seeRequests(); await expect(sent.locator('[data-kind=said]').first()).toBeVisible(); expect(await sent.locator('[data-kind=user]').count()).toBeGreaterThan(1); await sent.getByRole('button', { name: '关闭' }).click(); }
  }
  expect(model.requests.length).toBeGreaterThan(before); expect(model.requests.every(item => item.url === 'https://api.deepseek.com/chat/completions')).toBe(true);

  // 交付前，B 才再做一趟。
  await guide.getByRole('button', { name: '下一个任务：交付小测' }).click(); await expect(page.locator('.guide-announce')).toContainText('在 B 上做糖糖的两份'); await runOn(5, 'B 线路小测'); await expect(page.locator('.guide-announce')).toContainText('选择作品并评测');
  const calls = model.requests.length; await deliver(page);
  await expect(page.getByRole('heading', { name: '两份作品都通过了' })).toBeVisible(); expect(model.requests).toHaveLength(calls);
  const completion = (await stored<CompletionSnapshot>(page, 'completionSnapshots')).find(item => item.levelId === 'session-control');
  expect(completion?.evaluationSnapshot.sessionSubmission?.works.map(work => work.runs.length)).toEqual([2, 2]);

  // 笔记和纯文本不再出现在选卷框里。交一份答错固定题的卷子，确实要评到这份错误。
  const wrong = artifact('mailing');
  wrong.answers[0]!.optionKey = 'A';
  for (const broken of [true, false]) {
    await select(page, 'A 寄信小测');
    model.answer = broken ? request => request.messages.at(-1)?.role === 'tool' ? { text: JSON.stringify(wrong) } : undefined : undefined;
    await useExample(page, '当前任务'); await useExample(page, '自动排队'); await page.getByRole('checkbox', { name: '自动排队', exact: true }).setChecked(false); model.hold(); const count = model.requests.length;
    await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBeGreaterThan(count);
    await queue(page); model.release(); await finished(page);
    await deliver(page); await expect(page.getByRole('heading', { name: broken ? '还没通过' : '两份作品都通过了', exact: true })).toBeVisible();
  }
  // 收好信，直接从引导进第六关；正式模式里它这时已经解锁了。
  takeDoneDialog(page); await guide.getByRole('button', { name: '收好信' }).click(); await doneDialog(page).getByRole('button', { name: '进入第六关' }).click();
  await expect(page.getByRole('region', { name: '第六关工作区' })).toBeVisible();
});

test('刷新就是结束：那次运行记为中断、不重发，排队的任务暂停，手动继续后能跑完', async ({ page, model }) => {
  await openSession(page); await jumpToLastRound(page); await connectModels(page); await tab(page, '会话'); await create(page, 'A 寄信', 'mailing'); await useExample(page, '当前任务');
  model.hold(); const count = model.requests.length;
  await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBe(count + 1);
  await queue(page, '刷新以后要手动继续的任务'); await expect(waiting(page, '刷新以后要手动继续的任务')).toBeVisible();
  // 有运行在进行时离开页面，浏览器先问一句。
  const asked = page.waitForEvent('dialog').then(async dialog => { expect(dialog.type()).toBe('beforeunload'); await dialog.accept(); });
  await Promise.all([asked, page.reload()]); model.release();
  await expect(page.locator('.session-status')).toContainText(/空闲|运行中断/); await expect(running(page)).toHaveCount(0); await expect(page.getByText('连接代次')).toHaveCount(0);
  await tab(page, '会话'); await select(page, 'A 寄信');
  const queued = waiting(page, '刷新以后要手动继续的任务'); await expect(queued).toContainText('停了，要您点开始');
  const runs = await stored<{ response: { state: { status: string } } }>(page, 'sessionRuns'); expect(runs.map(item => item.response.state.status)).toEqual(['interrupted']);
  expect(model.requests).toHaveLength(count + 1); // 没有重发
  await connectModels(page); await select(page, 'A 寄信');
  await queued.getByRole('button', { name: '开始运行', exact: true }).click();
  await expect.poll(() => model.requests.length).toBeGreaterThan(count + 1); await finished(page);
  expect((await stored<SessionInput>(page, 'sessionInputs')).find(item => item.text === '刷新以后要手动继续的任务')?.state).toBe('consumed');
});

test('两个标签页：一个在运行时另一个只能等，运行的那个关掉以后另一个接手', async ({ page, context, model }) => {
  await openSession(page); await jumpToLastRound(page); await connectModels(page); await tab(page, '会话'); await create(page, 'A 寄信', 'mailing'); await useExample(page, '当前任务');
  model.hold(); const count = model.requests.length;
  await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBe(count + 1);
  const other = await context.newPage(); await other.goto('/?learn');
  await expect(other.getByText('另一个标签页正在运行第五关的任务')).toBeVisible();
  await tab(other, '会话'); await expect(button(other, '新建会话')).toBeDisabled(); await expect(running(other)).toBeDisabled(); await expect(button(other, '开始运行')).toHaveCount(0);
  // 还在跑，不说“这次没跑完”。
  await expect(other.locator('.chat-stopped')).toHaveCount(0);
  await page.close({ runBeforeUnload: false }); model.release();
  await expect(other.getByText('另一个标签页正在运行第五关的任务')).toHaveCount(0); await expect(button(other, '新建会话')).toBeEnabled(); await expect(other.locator('.chat-stopped')).toContainText('这次没跑完：页面刷新或关掉过');
  const runs = await stored<{ response: { state: { status: string } } }>(other, 'sessionRuns'); expect(runs.map(item => item.response.state.status)).toEqual(['interrupted']);
  expect(model.requests).toHaveLength(count + 1);
});
