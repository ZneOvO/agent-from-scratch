// 第六关的学习流程：通过第五关后解锁，五轮自己接线、装满、压缩、试两种设置、自动压缩，交付公告。模型的回复和用量是假的，别的都是正式代码。
import type { CompletionSnapshot, SessionInput } from '@agent-learning/contracts';
import { connectModels, create, deliver, finished, jumpToLastRound, select, tab, useExample, wireRound } from './session-page';
import { button, expect, openCourse, openLevel, passCanvasLevels, stored, test } from './support';

const LEVEL = 'context-management';
test('第六关：第五关通过后解锁；五轮走完，公告漏了要求不通过，重做就通过', async ({ page, model }) => {
  test.setTimeout(400_000);
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '会话与运行控制', 'session-control'); await jumpToLastRound(page); await connectModels(page); await tab(page, '会话');
  const entry = page.locator('#course-navigation .course-level').filter({ hasText: '上下文管理与压缩' });
  await expect(entry).toHaveAttribute('data-state', 'locked');
  for (const [name, topic] of [['A 寄信', 'mailing'], ['B 线路', 'timetable']] as const) {
    await create(page, name, topic); await useExample(page, '当前任务'); await useExample(page, '下一任务');
    model.hold(); const count = model.requests.length; await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBeGreaterThan(count);
    await button(page, '加入下一任务').click(); await expect(page.locator('.session-pending').last()).toBeVisible(); model.release(); await finished(page);
  }
  await deliver(page); await expect(page.getByRole('heading', { name: '两份作品都通过了' })).toBeVisible();

  // 开场先放剧情。模型连接沿用第五关的，员工是学习者选的那位。
  await openLevel(page, '上下文管理与压缩', LEVEL);
  const story = page.getByRole('dialog', { name: /暴雨夜/ }); await expect(story).toBeVisible(); await story.getByRole('button', { name: '跳过' }).click(); await expect(story).toHaveCount(0);
  const employee = page.locator('.employee-card:visible'); await expect(employee).toContainText('DeepSeek');
  const context = page.getByRole('region', { name: '上下文', exact: true }), card = page.locator('.current-task-card:visible');
  const run = async () => { await useExample(page, '当前任务'); await button(page, '开始运行').click(); await finished(page); };
  const enter = async (round: number) => { await tab(page, '课程'); await button(page, `进入第 ${round} 轮`).click(); };

  // 第 1 轮：日志占大半；第二次没读资料，它还在。
  await tab(page, '会话'); await create(page, '暴雨夜'); await run(); await expect(context).toContainText('/ 14,000 token'); await expect(employee).toContainText('一本日志');
  await run(); await expect(context).toContainText('工具结果'); await expect(context.getByRole('button', { name: '压缩', exact: true })).toHaveCount(0);

  // 第 2 轮：先装满，再接线、压缩。没接好时点“压缩”，会说清楚。
  await enter(2); await tab(page, '会话'); await run(); await expect(context).toContainText('超出窗口'); await expect(page.locator('.session-failure:visible')).toContainText('超过了教学窗口 14000 token'); await expect(employee).toContainText('放不下了'); await expect(card).toContainText('把压缩组件群接好');
  await context.getByRole('button', { name: '压缩', exact: true }).click(); await expect(page.getByText('压缩组件群还没接好').first()).toBeVisible();
  await wireRound(page, 2, LEVEL); await tab(page, '会话'); const calls = model.requests.length;
  await context.getByRole('button', { name: '压缩', exact: true }).click(); await expect(context).toContainText('已整理：约'); expect(model.requests).toHaveLength(calls + 1); expect(model.requests.at(-1)!.tools).toEqual([]);
  await expect(page.getByText('以上已整理成摘要，原文还在')).toBeVisible(); await finished(page); await run(); await expect(employee).not.toContainText('放不下了');

  // 第 3 轮：撤销，两种设置各试一次，选第二份。试的时候会话里的对话不变。
  await enter(3); await tab(page, '会话'); await context.getByRole('button', { name: '撤销这次压缩' }).click(); await expect(context).toContainText('超出窗口');
  const short = context.getByRole('region', { name: '甲：尽量短' }), steady = context.getByRole('region', { name: '乙：尽量稳' });
  await short.getByRole('button', { name: '试一次' }).click(); await expect(short).toContainText('阿桂要匿名（丢了）'); await finished(page);
  await steady.getByRole('button', { name: '试一次' }).click(); await expect(steady.getByRole('button', { name: '用这份' })).toBeVisible(); await expect(steady).not.toContainText('丢了'); await finished(page);
  await steady.getByRole('button', { name: '用这份' }).click(); await expect(steady.getByRole('button', { name: '正在用这份' })).toBeVisible();
  await tab(page, '接线'); await expect(page.getByRole('region', { name: '压缩设置' }).getByRole('checkbox', { name: '保留用户原话' })).toBeChecked();

  // 第 4 轮：接“检查用量”，重读资料以后，下一次运行先自动压缩。
  await enter(4); await wireRound(page, 4, LEVEL); await tab(page, '会话'); await run(); await expect(context).toContainText('会先自动压缩');
  await run(); await expect(context).toContainText('不会自动压缩'); await expect(card).toContainText('这一轮做完了');

  // 第 5 轮：先交一份署名不对的，再重做。
  await enter(5); await tab(page, '会话');
  model.answer = () => ({ text: JSON.stringify({ formatVersion: '1.0.0', title: '公告', audience: '普通客人', firstBrokenLine: '山脚线', allRecoveredAt: '02:35', compensationDays: 3, timeline: [], signature: '驿站' }) });
  await run(); model.answer = undefined; await deliver(page); await expect(page.getByRole('heading', { name: '还没通过', exact: true })).toBeVisible();
  await expect(page.locator('.session-work:visible')).toContainText('补偿天数不对'); await expect(employee).toContainText('公告退回来了');
  await select(page, '暴雨夜'); await run(); await deliver(page);
  const letter = page.getByRole('dialog', { name: /感谢信/ }); await expect(letter).toBeVisible(); await letter.getByRole('button', { name: '跳过' }).click();
  await expect(page.getByRole('heading', { name: '作品通过了' })).toBeVisible(); await expect(entry).toHaveAttribute('data-state', 'passed');
  const completion = (await stored<CompletionSnapshot>(page, 'completionSnapshots')).find(item => item.levelId === LEVEL); expect(completion?.evaluationSnapshot.sessionSubmission?.works).toHaveLength(1);

  // 刷新以后，会话、压缩和通关记录都在；开场不再放；key 不在了，员工还在，只是联系不上。
  await page.reload(); await tab(page, '会话'); await expect(context).toContainText('已整理：约'); await expect(page.locator('dialog[open]')).toHaveCount(0); await expect(employee).toContainText('还没接上模型');
  expect((await stored<SessionInput & { levelId?: string }>(page, 'sessionInputs')).filter(item => item.text.startsWith('按我提过的最新要求'))).toHaveLength(2);
});
