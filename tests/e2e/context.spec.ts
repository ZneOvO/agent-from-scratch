// 第六关的学习流程：通过第五关后解锁，五轮自己接线、一份一份读到装满、压缩、试两种设置、半路自动压缩，交付公告。模型的回复和用量是假的，别的都是正式代码。
import type { CompletionSnapshot, SessionInput } from '@agent-learning/contracts';
import { connectModels, create, deliver, draft, finished, jumpToLastRound, queue, select, tab, useExample, wireRound } from './session-page';
import { button, expect, openCourse, openLevel, passCanvasLevels, stored, test } from './support';

const LEVEL = 'context-management';
test('第六关：第五关通过后解锁；跟着右边的引导走完六个任务，公告漏了要求不通过，重做就通过', async ({ page, model }) => {
  test.setTimeout(400_000);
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
  // 进下一个任务。有新组件的任务，等页面把半接好的组件放上再接线。
  const next = async (title: string) => { await guide.getByRole('button', { name: `下一个任务：${title}` }).click(); };
  const placed = async (round: number) => { await expect.poll(async () => (await draft(page, LEVEL)).editorState.fieldValues.sessionAdvanced).toBe(round); };

  // 任务 1：读第一份；第二次没读资料，它还在。课程页去掉了。
  await expect(page.getByRole('tab', { name: '课程', exact: true })).toHaveCount(0);
  await tab(page, '会话'); await create(page, '暴雨夜'); await run(); await expect(context).toContainText('/ 12,000 token'); await expect(employee).toContainText('第一份摆上桌了');
  await run(); await expect(context).toContainText('工具结果'); await expect(context.getByRole('button', { name: '压缩', exact: true })).toHaveCount(0);

  // 任务 2：顺着一份一份读，读到放不下，一次一次的清单里看得到哪一次满的。任务 3：接线、压缩，没接好时点“压缩”，会说清楚。
  await next('装满了'); await tab(page, '会话'); await run(); await expect(context).toContainText('超出窗口'); await expect(page.locator('.chat-stopped').last()).toContainText('超过了教学窗口 12000 token'); await expect(context).toContainText('最近一次运行，每次递给她多少'); await expect(employee).toContainText('放不下了'); await expect(guide.getByRole('button', { name: '下一个任务：写便签' })).toBeVisible();
  await next('写便签'); await placed(2); await tab(page, '会话');
  await context.getByRole('button', { name: '压缩', exact: true }).click(); await expect(page.getByText('压缩组件群还没接好').first()).toBeVisible();
  await wireRound(page, 2, LEVEL); await tab(page, '会话'); const calls = model.requests.length;
  await context.getByRole('button', { name: '压缩', exact: true }).click(); await expect(context).toContainText('已整理：约'); expect(model.requests).toHaveLength(calls + 1); expect(model.requests.at(-1)!.tools).toEqual([]);
  await expect(page.getByText('以上已整理成摘要，原文还在')).toBeVisible(); await finished(page); await run(); await expect(employee).not.toContainText('放不下了');

  // 任务 4：撤销，两种设置各试一次，选第二份。试的时候会话里的对话不变。
  await next('取舍'); await tab(page, '会话'); await context.getByRole('button', { name: '撤销这次压缩' }).click(); await expect(context).toContainText('超出窗口');
  await context.getByRole('button', { name: '试两种设置' }).click();
  const trials = page.getByRole('dialog', { name: '试两种设置' }), short = trials.getByRole('region', { name: '甲：尽量短' }), steady = trials.getByRole('region', { name: '乙：尽量稳' });
  await short.getByRole('button', { name: '试一次' }).click(); await expect(short).toContainText('下一份资料的地址（丢了）'); await finished(page);
  await steady.getByRole('button', { name: '试一次' }).click(); await expect(steady.getByRole('button', { name: '用这份' })).toBeVisible(); await expect(steady).not.toContainText('丢了'); await finished(page);
  await steady.getByRole('button', { name: '用这份' }).click(); await expect(steady.getByRole('button', { name: '正在用这份' })).toBeVisible(); await trials.getByRole('button', { name: '关闭' }).click();
  await tab(page, '接线'); await expect(page.getByRole('region', { name: '压缩设置' }).getByRole('checkbox', { name: '保留用户原话' })).toBeChecked();

  // 任务 5：把“检查用量”接到每次叫模型之前。重读十三份，读到快满她自己收一次桌子，接着读完。
  await next('自动压缩'); await placed(4); await wireRound(page, 4, LEVEL); await tab(page, '会话'); await run(); await expect(context).toContainText('收桌子：约');
  await expect(context).toContainText('下一次叫她之前不用收桌子'); await expect(guide.getByRole('button', { name: '下一个任务：交付公告' })).toBeVisible();

  // 任务 6：先交一份署名不对的，再重做。
  await next('交付公告'); await tab(page, '会话');
  model.answer = () => ({ text: JSON.stringify({ formatVersion: '1.0.0', title: '公告', audience: '普通客人', firstBrokenLine: '山脚线', allRecoveredAt: '02:35', compensationDays: 3, timeline: [], signature: '驿站' }) });
  await run(); model.answer = undefined; await deliver(page); await expect(page.getByRole('heading', { name: '还没通过', exact: true })).toBeVisible();
  await expect(page.locator('.session-work:visible')).toContainText('补偿天数不对'); await expect(employee).toContainText('公告退回来了');
  await select(page, '暴雨夜'); await run(); await deliver(page);
  await expect(page.getByRole('heading', { name: '作品通过了' })).toBeVisible();
  // 收好信才算这一关做完，感谢信这时才来。
  await guide.getByRole('button', { name: '收好信' }).click();
  const letter = page.getByRole('dialog', { name: /感谢信/ }); await expect(letter).toBeVisible(); await letter.getByRole('button', { name: '跳过' }).click(); await expect(entry).toHaveAttribute('data-state', 'passed');
  const completion = (await stored<CompletionSnapshot>(page, 'completionSnapshots')).find(item => item.levelId === LEVEL); expect(completion?.evaluationSnapshot.sessionSubmission?.works).toHaveLength(1);

  // 刷新以后，会话、压缩和通关记录都在；开场不再放；key 不在了，员工还在，只是联系不上。
  await page.reload(); await tab(page, '会话'); await expect(context).toContainText('已整理：约'); await expect(page.locator('dialog[open]')).toHaveCount(0); await expect(employee).toContainText('还没接上模型');
  expect((await stored<SessionInput & { levelId?: string }>(page, 'sessionInputs')).filter(item => item.text.startsWith('按我提过的最新要求'))).toHaveLength(2);
});
