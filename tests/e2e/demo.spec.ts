// 演示：没有 key 也能看完第 1–5 关，而且不碰学习者自己的进度。
import { button, databases, expect, openResults, test } from './support';

test('第一关演示：跟着任务走，运行完自动核对', async ({ page, model }) => {
  await page.goto('/?demo=connect-model');
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 });
  await button(page, '下一个任务：回第一封信').click(); await button(page, '运行').click();
  await expect(page.locator('.guide-rail')).toContainText('任务 2 完成', { timeout: 60_000 });
  await expect(page.getByTestId('usage-line')).toContainText('按字数估的');
  expect(model.requests).toHaveLength(0);
  expect((await databases(page)).filter(name => !name.startsWith('agent-learning-demo-') && !name.startsWith('agent-learning-canvas-runs-v1-test-'))).toEqual([]);
});

const levels = [['compose-messages', '组装消息'], ['call-tools', '调用工具'], ['build-loop', '搭建循环']] as const;
for (const [id, title] of levels) {
  test(`第 2–4 关演示：${title}`, async ({ page, model }) => {
    await page.goto(`/?demo=${id}`);
    await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('region', { name: `${title}工作台` })).toBeVisible();
    await expect(page.locator('dialog.tutorial-player')).toHaveCount(0);
    await button(page, '运行').click();
    const evaluate = button(page, '评测本次结果'); await expect(evaluate).toBeEnabled({ timeout: 60_000 }); await evaluate.click();
    await expect(page.getByText('本题通过').first()).toBeVisible();
    // 回放没有真实用量，按字数估，写明“约”。第二关起有上下文页；第四关一次运行调用好几次，可以往前翻。
    // 结果弹窗出来得晚一点，先等到它再关，不然它会盖住后面要点的按钮。
    const result = page.locator('dialog[data-feedback-dialog]'); await expect(result).toBeVisible(); await page.keyboard.press('Escape'); await expect(result).toBeHidden(); await openResults(page);
    await expect(page.getByTestId('usage-line')).toContainText('按字数估的');
    const context = page.getByRole('region', { name: '上下文', exact: true }); await expect(context).toHaveCount(1);
    if (id === 'call-tools') await expect(context).toContainText('工具定义');
    if (id === 'build-loop') {
      await expect(context).toContainText('工具结果'); await context.getByRole('button', { name: '上一次' }).click();
      while (await context.getByRole('button', { name: '上一次' }).isEnabled()) await context.getByRole('button', { name: '上一次' }).click();
      await expect(context).toContainText('第 1 次调用'); await expect(context).not.toContainText('工具结果');
    }
    // 模型的回复来自回放：一个请求都没有发给模型服务，学习者自己的库也没有建出来。
    expect(model.requests).toHaveLength(0);
    expect((await databases(page)).filter(name => !name.startsWith('agent-learning-demo-') && !name.startsWith('agent-learning-canvas-runs-v1-test-'))).toEqual([]);
  });
}

test('第五关演示：五轮走完，A、B 两份作品通过检查，退出后自己的进度不变', async ({ page, model }) => {
  test.setTimeout(400_000); // 回放是一小段一小段给的，五轮两个会话大约要三分钟。
  await page.goto('/?demo=session-control');
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible({ timeout: 60_000 });
  const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click();
  await tab('会话');
  for (const [name, topic] of [['A 寄信', 'mailing'], ['B 线路', 'timetable']] as const) {
    await button(page, '新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建会话' });
    await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic); await dialog.getByRole('button', { name: '确定', exact: true }).click(); await expect(dialog).not.toBeVisible();
    await button(page, '保存输入，先不运行').click(); // 第 1 轮只认识会话，不运行
  }
  for (const round of [2, 3, 4, 5]) {
    await tab('课程'); await button(page, `进入第 ${round} 轮`).click(); await tab('会话');
    for (const name of ['A 寄信', 'B 线路']) {
      await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name);
      await button(page, '开始运行').click();
      await expect(button(page, '停止当前工作区任务')).toBeVisible(); await expect(button(page, '停止当前工作区任务')).toHaveCount(0, { timeout: 90_000 });
      await expect(page.locator('.session-status')).toContainText(/空闲|运行完成/);
    }
  }
  await tab('作品与评测'); await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click();
  await expect(page.getByRole('heading', { name: '两份作品都通过了' })).toBeVisible();
  expect(model.requests).toHaveLength(0);
  await page.getByRole('link', { name: '退出演示' }).first().click();
  await expect(page).toHaveURL(url => !url.search.includes('demo')); await expect(page.getByRole('region', { name: '连接模型工作台' })).toBeVisible();
  await expect(page.locator('#course-navigation .course-level').filter({ hasText: '组装消息' })).toHaveAttribute('data-state', 'locked');
});

test('第六关演示：不用先过第五关，五轮走完，装满、压缩、自动压缩都发生，公告通过', async ({ page, model }) => {
  test.setTimeout(400_000);
  await page.goto('/?demo=context-management');
  const story = page.getByRole('dialog', { name: /暴雨夜/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  await expect(page.locator('.employee-card')).toContainText('DeepSeek');
  const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click(), context = page.getByRole('region', { name: '上下文', exact: true }), stop = button(page, '停止当前工作区任务');
  const idle = async () => { await expect(stop).toHaveCount(0, { timeout: 90_000 }); await expect(page.locator('.session-status')).toContainText(/空闲|运行完成|运行失败/); };
  // 演示里输入框跟着进度填好下一条示例，直接点运行。
  const run = async () => { await expect(page.getByRole('textbox', { name: '当前任务文本' })).not.toHaveValue(''); await button(page, '开始运行').click(); await expect(stop).toBeVisible(); await idle(); };
  const enter = async (round: number) => { await tab('课程'); await button(page, `进入第 ${round} 轮`).click(); await tab('会话'); };
  await tab('会话'); await button(page, '新建会话').click(); await page.getByRole('dialog', { name: '新建会话' }).getByRole('button', { name: '确定', exact: true }).click();
  await run(); await run();
  await enter(2); await run(); await expect(context).toContainText('超出窗口'); await context.getByRole('button', { name: '压缩', exact: true }).click(); await expect(context).toContainText('已整理：约', { timeout: 60_000 }); await idle(); await run();
  await enter(3); await context.getByRole('button', { name: '撤销这次压缩' }).click();
  for (const name of ['甲：尽量短', '乙：尽量稳']) { const trial = context.getByRole('region', { name }); await trial.getByRole('button', { name: '试一次' }).click(); await expect(trial.getByRole('button', { name: '用这份' })).toBeVisible({ timeout: 60_000 }); await idle(); }
  await context.getByRole('region', { name: '乙：尽量稳' }).getByRole('button', { name: '用这份' }).click(); await expect(button(page, '正在用这份')).toBeVisible();
  await enter(4); await run(); await expect(context).toContainText('会先自动压缩'); await run(); await expect(context).toContainText('不会自动压缩');
  await enter(5); await run();
  await tab('作品与评测'); await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click();
  await expect(page.getByRole('dialog', { name: /感谢信/ })).toBeVisible(); await page.getByRole('button', { name: '跳过' }).click(); await expect(page.getByRole('heading', { name: '作品通过了' })).toBeVisible();
  expect(model.requests).toHaveLength(0);
});
