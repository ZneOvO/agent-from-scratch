// 第六关的学习流程：通过第五关后解锁，五个任务：一份一份读到装满，自己把写摘要的那一串接起来，试两种设置，半路自动压缩，交付公告。模型的回复和用量是假的，别的都是正式代码。
import type { CompletionSnapshot, SessionInput } from '@agent-learning/contracts';
import { connectModels, create, deliver, finished, intoModule, jumpToLastRound, outOfModule, queue, select, tab, useExample, wireCanvasRound } from './session-page';
import { button, expect, openCourse, openLevel, passCanvasLevels, stored, test } from './support';

const LEVEL = 'context-management';
test('第六关：第五关通过后解锁；跟着右边的引导走完五个任务，公告漏了要求不通过，重做就通过', async ({ page, model }) => {
  test.setTimeout(400_000);
  // 二十几张卡，照 1080 的屏幕摆：再矮，写摘要的那一串就压在底下的工具条后面了。
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '会话与运行控制', 'session-control'); await jumpToLastRound(page); await connectModels(page); await tab(page, '会话');
  const entry = page.locator('#course-navigation .course-level').filter({ hasText: '上下文管理与压缩' });
  await expect(entry).toHaveAttribute('data-state', 'locked');
  for (const [name, topic] of [['A 寄信', 'mailing'], ['B 线路', 'timetable']] as const) {
    await create(page, name, topic); await useExample(page, '当前任务'); await useExample(page, '自动排队'); await page.getByRole('checkbox', { name: '自动排队', exact: true }).setChecked(false);
    model.hold(); const count = model.requests.length; await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBeGreaterThan(count);
    await queue(page); model.release(); await finished(page);
  }
  await deliver(page); await expect(page.getByRole('heading', { name: '两份作品都通过了' })).toBeVisible();

  // 开场先放剧情。模型连接沿用第五关的，员工是学习者选的那位。
  await openLevel(page, '上下文管理与压缩', LEVEL);
  const story = page.getByRole('dialog', { name: /暴雨夜/ }); await expect(story).toBeVisible(); await story.getByRole('button', { name: '跳过' }).click(); await expect(story).toHaveCount(0);
  const employee = page.locator('.employee-card:visible'); await expect(employee).toContainText('DeepSeek');
  const context = page.getByRole('region', { name: '上下文', exact: true }), guide = page.locator('.session-guide');
  const run = async () => { await useExample(page, '当前任务'); await button(page, '开始运行').click(); await finished(page); };
  const next = async (title: string) => { await guide.getByRole('button', { name: `下一个任务：${title}` }).click(); };
  /** 要看的一步：气泡说到这句，点“看完了”才打勾。 */
  const bubble = page.locator('.coach-bubble'), read = async (title: string) => { await expect(bubble).toContainText(title); await bubble.getByRole('button', { name: '看完了' }).click(); };

  // 任务 1：读第一份；第二次没读资料，它还在。课程页去掉了。
  await expect(page.getByRole('tab', { name: '课程', exact: true })).toHaveCount(0);
  await tab(page, '会话'); await create(page, '暴雨夜'); await run(); await expect(context).toContainText('/ 12,000 token'); await expect(employee).toContainText('第一份摆上桌了'); await read('她手里有什么，各占多少');
  await run(); await expect(context).toContainText('工具结果'); await expect(context.getByRole('button', { name: '压缩', exact: true })).toHaveCount(0);
  // 翻过一次才有“看完了”。
  await expect(bubble).toContainText('点“上一次”'); await expect(bubble.getByRole('button', { name: '看完了' })).toHaveCount(0); await context.getByRole('button', { name: '上一次' }).click(); await read('再看一眼“工具结果”');
  // 不用自己翻回“现在”：停在以前那一次，下面一开跑就回到最新的。
  await expect(context.getByRole('button', { name: '下一次' })).toBeEnabled();

  // 任务 2：顺着一份一份读，读到放不下，一次一次的清单里看得到哪一次满的；再自己拿三张卡接成一串，压缩。没接好时“压缩”是灰的，旁边说先去接。
  await next('写成摘要'); await tab(page, '会话'); await run(); await expect(context).toContainText('超出窗口'); await expect(page.locator('.chat-stopped').last()).toContainText('超过了教学窗口 12000 token'); await expect(context).toContainText('最近一次运行，每次递给她多少'); await expect(employee).toContainText('放不下了');
  await expect(context.getByRole('button', { name: '压缩', exact: true })).toBeDisabled(); await expect(context).toContainText('先把压缩接好，在接线页。'); await expect(context).toContainText('压缩还没接好，先去接。');
  await wireCanvasRound(page, 2, LEVEL, '把这一串收成一个模块');
  // 照着圈出来的三张，按住 Shift 一张一张点，收成“上下文压缩”。
  const asked = page.locator('.session-wiring .canvas-node').filter({ has: page.locator('.canvas-spot-tag') }); while (await asked.count()) await asked.first().locator('header').click({ modifiers: ['Shift'] });
  await page.locator('.canvas-module-collect:visible').click(); await expect(page.locator('.guide-steps:visible > li[data-state=now]')).toContainText('点“压缩”'); await tab(page, '会话'); const calls = model.requests.length;
  await context.getByRole('button', { name: '压缩', exact: true }).click(); await expect(context).toContainText('已压缩：约'); expect(model.requests).toHaveLength(calls + 1); expect(model.requests.at(-1)!.tools).toEqual([]);
  await expect(page.locator('.chat-line').filter({ hasText: '压缩了一次' })).toBeVisible(); await finished(page); await run(); await expect(employee).not.toContainText('放不下了');

  // 任务 3：撤销，两种设置各试一次，选第二份。试的时候会话里的对话不变。
  await next('取舍'); await tab(page, '会话'); await context.getByRole('button', { name: '撤销', exact: true }).click(); await expect(context).toContainText('超出窗口');
  await context.getByRole('button', { name: '试两种设置' }).click();
  const trials = page.getByRole('dialog', { name: '试两种设置' }), short = trials.getByRole('region', { name: '设置 1：尽量短' }), steady = trials.getByRole('region', { name: '设置 2：尽量稳' });
  await short.getByRole('button', { name: '试一次' }).click(); await expect(short).toContainText('下一份资料的地址（丢了）'); await finished(page);
  await steady.getByRole('button', { name: '试一次' }).click(); await expect(steady.getByRole('button', { name: '用这份' })).toBeVisible(); await expect(steady).not.toContainText('丢了'); await finished(page);
  // 两边都试过，窗口里的气泡才有“看完了”。
  await read('哪几条丢了');
  await steady.getByRole('button', { name: '用这份' }).click(); await expect(trials).toHaveCount(0);
  // 选定了的那份，对话里也画着压缩那条线。
  await expect(page.locator('.chat-line').filter({ hasText: '压缩了一次' })).toBeVisible();
  // 双击“划分历史”，看到的就是挑中的那份：设置写回了卡上。
  await tab(page, '接线'); await intoModule(page, 'compaction'); await page.locator('.session-wiring .canvas-node').filter({ hasText: '划分历史' }).locator('header').dblclick(); const split = page.getByRole('dialog', { name: '划分历史' }); await expect(split.getByRole('checkbox', { name: '留下您说过的原话' })).toBeChecked(); await split.getByRole('button', { name: '关闭' }).click(); await outOfModule(page);
  // 画布的样子停手以后才存，存的那一下按钮是灰的：等它存完再点下一个任务。
  await page.waitForTimeout(600); await expect(page.locator('.session-status:visible')).toContainText('方案已保存');

  // 任务 4：把“检查用量”接到每次叫她之前。重读十三份，读到快满自动压缩一次，接着读完。
  await next('自动压缩'); await wireCanvasRound(page, 4, LEVEL, '重读一遍'); await tab(page, '会话'); await run(); await expect(context).toContainText('压缩：约');
  await expect(context).toContainText('下一次叫她之前不用压缩'); 
  await guide.getByRole('button', { name: '对照', exact: true }).click(); await page.getByRole('dialog', { name: /^对照/ }).getByRole('button', { name: '关闭' }).click(); await expect(guide.getByRole('button', { name: '下一个任务：交付公告' })).toBeVisible();

  // 任务 5：先交一份署名不对的，再重做。
  await next('交付公告'); await tab(page, '会话');
  model.answer = () => ({ text: JSON.stringify({ formatVersion: '1.0.0', title: '公告', audience: '普通客人', firstBrokenLine: '山脚线', allRecoveredAt: '02:35', compensationDays: 3, timeline: [], signature: '驿站' }) });
  await run(); model.answer = undefined; await deliver(page); await expect(page.getByRole('heading', { name: '还没通过', exact: true })).toBeVisible();
  await expect(page.locator('.session-work:visible')).toContainText('补偿天数不对'); await expect(employee).toContainText('公告退回来了');
  await select(page, '暴雨夜'); await run(); await tab(page, '作品与评测');
  const lastResult = page.getByRole('region', { name: '作品评测结果' });
  await expect(lastResult).toContainText('之前提交的版本');
  await expect(lastResult).toContainText('与当前选择不同');
  await deliver(page);
  await expect(page.getByRole('heading', { name: '作品通过了' })).toBeVisible();
  await expect(lastResult).not.toContainText('与当前选择不同');
  // 收好信才算这一关做完，感谢信这时才来。
  await guide.getByRole('button', { name: '收好信' }).click();
  const letter = page.getByRole('dialog', { name: /感谢信/ }); await expect(letter).toBeVisible(); await letter.getByRole('button', { name: '跳过' }).click(); await expect(entry).toHaveAttribute('data-state', 'passed');
  const completion = (await stored<CompletionSnapshot>(page, 'completionSnapshots')).find(item => item.levelId === LEVEL); expect(completion?.evaluationSnapshot.sessionSubmission?.works).toHaveLength(1);

  // 刷新以后，会话、压缩和通关记录都在；开场不再放；key 不在了，员工还在，只是联系不上。
  await page.reload(); await tab(page, '会话'); await expect(context).toContainText('已压缩：约'); await expect(page.locator('dialog[open]')).toHaveCount(0); await expect(employee).toContainText('还没接上模型');
  expect((await stored<SessionInput & { levelId?: string }>(page, 'sessionInputs')).filter(item => item.text.startsWith('按我提过的最新要求'))).toHaveLength(2);
});
