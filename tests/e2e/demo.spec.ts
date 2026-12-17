// 演示：没有 key 也能看完第 1–5 关，而且不碰学习者自己的进度。
import type { Page } from '@playwright/test';
import { button, closeModelConnection, databases, expect, FAKE_KEY, fillConnection, openCourse, openModelConnection, openResults, test } from './support';

/** 每个库里存的东西，拼成一段文字，用来找不该出现的内容。 */
const everything = (page: Page) => page.evaluate(async () => {
  const parts = [JSON.stringify({ ...localStorage })];
  for (const { name } of await indexedDB.databases()) { const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open(name!); open.onsuccess = () => resolve(open.result); }); for (const table of db.objectStoreNames) parts.push(JSON.stringify(await new Promise(resolve => { const all = db.transaction(table).objectStore(table).getAll(); all.onsuccess = () => resolve(all.result); }))); db.close(); }
  return parts.join('\n');
});
/** 演示第一关：一路点“帮我做这一步”，直到盖上大章。 */
async function walkFirstLevel(page: Page) {
  const help = async (step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  await help('把 LLM Call 放到画布上'); await help('双击 LLM Call'); await help('粘贴 API key');
  await expect(page.locator('.guide-announce')).toContainText('任务 1 完成'); await page.locator('.guide-strip').click(); await button(page, '下一个任务：回第一封信').click();
  await help('放上“本轮用户消息”'); await help('把信接到电话线上'); await help('把回答接到出口'); await help('点右上角的“运行”');
  await expect(page.locator('.guide-announce')).toContainText('任务 2 完成', { timeout: 60_000 }); await page.locator('.guide-strip').click(); await button(page, '下一个任务：再来一封').click();
  await help('回这封信'); await help('看看模型这次收到了什么'); await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了');
}
test('第一关演示：从空画布开始，一路“帮我做这一步”到通关；带走以后填上自己的 key，运行一次就算通关', async ({ page, model }) => {
  await page.goto('/?demo=connect-model');
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(0);
  await page.locator('.guide-announce').waitFor({ state: 'attached' });
  await walkFirstLevel(page);
  // 三个组件从左到右摆成一排，没有叠在一起。
  const left = async (kind: string) => (await page.locator(`.canvas-node[data-node-id^="${kind}-"]`).boundingBox())!.x; expect(await left('input-current')).toBeLessThan(await left('llm-call')); expect(await left('llm-call')).toBeLessThan(await left('output'));
  expect(model.requests).toHaveLength(0);
  expect((await databases(page)).filter(name => !name.startsWith('agent-learning-demo-') && !name.startsWith('agent-learning-canvas-runs-v1-test-'))).toEqual([]);
  // 演示里通关不算数：回去以后第二关还锁着。
  await page.getByRole('link', { name: '退出演示' }).first().click(); await expect(page.getByRole('dialog', { name: '把演示里搭好的带走吗？' })).toContainText('3 个组件、2 根线'); await button(page, '带走').click();
  await expect(page).toHaveURL(url => !url.search.includes('demo')); await expect(page.getByText('演示里搭好的已经放进来了')).toBeVisible();
  await expect(page.locator('.react-flow__edge')).toHaveCount(2); await expect(page.locator('.guide-announce')).toContainText('任务 3 · 第 1 / 4 步。重新接上电话线'); await expect(button(page, '运行')).toBeDisabled();
  const second = page.locator('#course-navigation .course-level').filter({ hasText: '组装消息' }); await expect(second).toHaveAttribute('data-state', 'locked');
  await openModelConnection(page); await expect(page.locator('.connection-phase')).toHaveText('未连接'); await fillConnection(page); await closeModelConnection(page);
  await button(page, '运行').click(); await expect(page.locator('.guide-strip')).toContainText('看看模型这次收到了什么', { timeout: 60_000 }); await expect(second).toHaveAttribute('data-state', 'open');
  expect(model.requests).toHaveLength(1); expect(model.requests[0]!.authorization).toBe(`Bearer ${FAKE_KEY}`); expect(await everything(page)).not.toContain(FAKE_KEY);
});
test('自己已经搭了一半：带回来默认不换，勾了才换，还能换回去；去看演示前提醒 key 会没', async ({ page }) => {
  await openCourse(page); await page.locator('[data-add="llm.call"]').click(); await openModelConnection(page); await fillConnection(page); await closeModelConnection(page);
  await page.getByRole('link', { name: '看演示', exact: true }).click(); await expect(page.getByRole('dialog', { name: '回来以后要重新填 key' })).toBeVisible(); await button(page, '去看演示').click();
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await walkFirstLevel(page);
  await page.getByRole('link', { name: '退出演示' }).first().click(); await button(page, '带走').click();
  await expect(page.getByRole('dialog', { name: '演示里搭的，要换进来吗？' })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(1); await button(page, '留着现在的').click();
  await expect(page.locator('.canvas-node')).toHaveCount(1);
  // 当时没换，还能从课程目录里再带。
  await button(page, '打开目录').click(); await button(page, '把演示里搭好的带过来').click(); await page.getByRole('checkbox', { name: '换成演示里的' }).check(); await button(page, '换进来').click();
  await expect(page.locator('.canvas-node')).toHaveCount(3); await openResults(page); await button(page, '换回带走以前的方案').click(); await button(page, '换回来').click();
  await expect(page.locator('.canvas-node')).toHaveCount(1); await page.reload(); await expect(page.locator('.canvas-node')).toHaveCount(1);
});

test('第二关演示：从第一关搭好的三样开始，先听听她怎么答，再一路“帮我做这一步”到通关', async ({ page, model }) => {
  await page.goto('/?demo=compose-messages');
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(3);
  await page.locator('.guide-announce').waitFor({ state: 'attached' });
  const help = async (step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  const done = async (task: string, next: string) => { await expect(page.locator('.guide-announce')).toContainText(`${task} 完成`, { timeout: 60_000 }); await page.locator('.guide-strip').click(); await button(page, next).click(); };
  // 导入：没有工牌、没有聊天记录时，回放里她自称 AI 助手，也不知道寄到哪里。
  await help('点“运行”，听听她怎么介绍自己'); await expect(page.locator('.letter-results')).toContainText('AI 助手', { timeout: 60_000 });
  await help('换下一封，再点“运行”'); await help('换下一封，再点“运行”'); await help('看看她这次收到了什么');
  await done('导入', '下一个任务：工牌');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('她不知道自己是谁、在哪上班');
  await help('放上“系统提示”和“消息组装”'); await help('在工牌上写她的名字'); await help('把工牌接到组装上'); await help('把信接到组装上'); await help('删掉上一关那根直通的线'); await help('把叠好的消息交给电话线'); await help('再点“运行”，和导入那次比一比');
  await expect(page.getByRole('region', { name: '前后对照' })).toContainText('加工牌之前', { timeout: 60_000 }); await help('看看她这次收到了什么');
  await done('任务 1', '把这封信和回信放进聊天记录');
  await help('放上“历史消息”'); await help('把聊天记录接到组装上'); await help('再点“运行”，和导入那次比一比'); await help('看看她这次收到了什么');
  await done('任务 2', '把这封信和回信放进聊天记录');
  await help('先点“运行”，看她自己写的登记单'); await help('把登记单的格式写进工牌'); await help('再点“运行”，和第一次比一比');
  await expect(page.getByRole('region', { name: '前后对照' })).toContainText('写格式之后', { timeout: 60_000 });
  await done('任务 3', '下一个任务：换一位客人');
  await help('点“运行”，回这封信'); await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('都解决了');
  expect(model.requests).toHaveLength(0);
});

test('第三关演示：从第二关搭好的六样开始，先听听她怎么答，再一路“帮我做这一步”到通关', async ({ page, model }) => {
  await page.goto('/?demo=call-tools');
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(6);
  await page.locator('.guide-announce').waitFor({ state: 'attached' });
  const help = async (step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  const done = async (task: string, next: string) => { await expect(page.locator('.guide-announce')).toContainText(`${task} 完成`, { timeout: 60_000 }); await page.locator('.guide-strip').click(); await button(page, next).click(); };
  // 导入：没有借阅单，回放里她说自己打不开链接，只能凭印象答。
  await help('把工牌上登记单的格式要求删掉'); await help('点“运行”，听听她怎么答'); await expect(page.locator('.letter-results')).toContainText('打不开链接', { timeout: 60_000 });
  await help('看看她这次收到了什么');
  await done('导入', '下一个任务：借阅单');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('她没看过资料就答');
  await help('放上“工具定义”'); await help('填好借阅单，点“确认工具定义”'); await help('把借阅单交给电话线'); await help('让她能填单子');
  await done('任务 1', '下一个任务：她填单子');
  await help('再点“运行”，和导入那次比一比'); await expect(page.getByRole('region', { name: '前后对照' })).toContainText('印单子之前', { timeout: 60_000 }); await help('看看她填的单子');
  await done('任务 2', '下一个任务：替她去取');
  await help('放上“Tool Use”'); await help('把借阅单交给跑腿的'); await help('删掉回答连到出口的线'); await help('把取回的资料放到出口'); await help('点“运行”，和导入那次比一比');
  await expect(page.getByRole('region', { name: '前后对照' })).toContainText('取回的原文', { timeout: 60_000 }); await help('看看取回了什么');
  await done('任务 3', '下一个任务：换一份资料');
  await help('点“运行”'); await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('第四关再说');
  expect(model.requests).toHaveLength(0);
});

test('第四关演示：从第三关搭好的八样开始，先听听她怎么答，再一路“帮我做这一步”到通关', async ({ page, model }) => {
  await page.goto('/?demo=build-loop');
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(8);
  await expect(page.locator('dialog.tutorial-player')).toHaveCount(0);
  const announce = page.locator('.guide-announce'); await announce.waitFor({ state: 'attached' });
  const help = async (step: string) => { await expect(announce).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  // 执行线一步接一根，同一句话要按好几次，直到换成下一步。
  const again = async (step: string) => { await expect(announce).toContainText(step, { timeout: 60_000 }); for (let i = 0; i < 12 && (await announce.textContent())?.includes(step); i++) { await button(page, '帮我做这一步').first().click(); await page.waitForTimeout(200); } await expect(announce).not.toContainText(step); };
  const done = async (task: string, next: string) => { await expect(announce).toContainText(`${task} 完成`, { timeout: 60_000 }); await page.locator('.guide-strip').click(); await button(page, next).click(); };
  // 导入：第三关的方案，跑腿的只取回一份就停了，资料原样放到出口。
  await help('点“运行”，听听她怎么答'); await help('看看她被叫了几次');
  await done('导入', '下一个任务：递回她手上');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('一趟不够');
  await help('放上“历史回传”'); await help('接上原来的消息'); await help('接上她的回复'); await help('接上取回的资料'); await help('删掉取回的资料直通出口的线'); await help('把新的消息放到出口');
  await help('定起点'); await again('接执行线'); await help('点“运行”，看看出口这回放了什么');
  await done('任务 1', '下一个任务：看完再回');
  await help('放上“是否有工具请求”'); await help('放上“循环历史”'); await help('把原来的消息交给循环历史'); await help('从循环历史交给电话线'); await help('从循环历史交给历史回传');
  await help('把接好资料的消息交回循环历史'); await help('让判断看她填没填单子'); await help('删掉历史回传连到出口的线'); await help('把她的回信放到出口');
  await again('把循环历史和判断接进执行线'); await help('让历史回传转回循环历史'); await help('点“运行”，看看出口这回放了什么');
  await done('任务 2', '下一个任务：查完再查');
  await help('点“运行”，这回要两份资料'); await help('看看她被叫了几次');
  await done('任务 3', '下一个任务：三件事的资料卡');
  await help('点“运行”，和导入那次比一比'); await expect(page.getByRole('region', { name: '前后对照' })).toContainText('导入那次', { timeout: 60_000 });
  await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了');
  // 模型的回复来自回放：一个请求都没有发给模型服务，学习者自己的库也没有建出来。
  expect(model.requests).toHaveLength(0);
  expect((await databases(page)).filter(name => !name.startsWith('agent-learning-demo-') && !name.startsWith('agent-learning-canvas-runs-v1-test-'))).toEqual([]);
});

test('第五关演示：跟着右边的引导走完六个任务，A、B 两份作品通过检查，退出后自己的进度不变', async ({ page, model }) => {
  test.setTimeout(400_000); // 回放是一小段一小段给的，五轮两个会话大约要三分钟。
  await page.goto('/?demo=session-control');
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible({ timeout: 60_000 });
  const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click(), guide = page.locator('.session-guide');
  const pick = async (name: string) => { await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); };
  // 课程页去掉了，没有“进入第 N 轮”。
  await expect(page.getByRole('tab', { name: '课程', exact: true })).toHaveCount(0);
  await tab('会话');
  for (const [name, topic] of [['A 寄信', 'mailing'], ['B 线路', 'timetable']] as const) {
    await button(page, '新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建会话' });
    await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic); await dialog.getByRole('button', { name: '确定', exact: true }).click(); await expect(dialog).not.toBeVisible();
    await button(page, '保存输入，先不运行').click(); // 任务 1 只准备输入，不运行
  }
  await pick('A 寄信');
  // 任务 2–5：每个任务第一步先照旧跑的那次跳过，新组件在演示里替你接好，A、B 各跑一次。
  for (const title of ['记进登记簿', '接着上次办', '客人补一句', '再排一件']) {
    await guide.getByRole('button', { name: `下一个任务：${title}` }).click();
    await guide.getByRole('button', { name: '跳过这一步' }).click();
    for (const name of ['A 寄信', 'B 线路']) {
      await pick(name);
      await button(page, '开始运行').click();
      await expect(button(page, '停止当前工作区任务')).toBeVisible(); await expect(button(page, '停止当前工作区任务')).toHaveCount(0, { timeout: 90_000 });
      await expect(page.locator('.session-status')).toContainText(/空闲|运行完成/);
    }
  }
  await guide.getByRole('button', { name: '下一个任务：交付小测' }).click();
  await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click();
  await expect(page.getByRole('heading', { name: '两份作品都通过了' })).toBeVisible();
  expect(model.requests).toHaveLength(0);
  await page.getByRole('link', { name: '退出演示' }).first().click();
  await expect(page).toHaveURL(url => !url.search.includes('demo')); await expect(page.getByRole('region', { name: '连接模型工作台' })).toBeVisible();
  await expect(page.locator('#course-navigation .course-level').filter({ hasText: '组装消息' })).toHaveAttribute('data-state', 'locked');
});

test('第六关演示：不用先过第五关，跟着引导走完六个任务，装满、压缩、自动压缩都发生，公告通过', async ({ page, model }) => {
  test.setTimeout(400_000);
  await page.goto('/?demo=context-management');
  const story = page.getByRole('dialog', { name: /暴雨夜/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  await expect(page.locator('.employee-card').first()).toContainText('DeepSeek');
  const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click(), context = page.getByRole('region', { name: '上下文', exact: true }), stop = button(page, '停止当前工作区任务');
  const guide = page.locator('.session-guide');
  const idle = async () => { await expect(stop).toHaveCount(0, { timeout: 90_000 }); await expect(page.locator('.session-status')).toContainText(/空闲|运行完成|运行失败/); };
  // 演示里输入框跟着进度填好下一条示例，直接点运行。
  const run = async () => { await expect(page.getByRole('textbox', { name: '当前任务文本' })).not.toHaveValue(''); await button(page, '开始运行').click(); await expect(stop).toBeVisible(); await idle(); };
  // 进下一个任务；页面会跳到那个任务默认的那一页，这里都回到“会话”。
  const next = async (title: string) => { await guide.getByRole('button', { name: `下一个任务：${title}` }).click(); await tab('会话'); };
  await tab('会话'); await button(page, '新建会话').click(); await page.getByRole('dialog', { name: '新建会话' }).getByRole('button', { name: '确定', exact: true }).click();
  await run(); await run();
  await next('装满了'); await run(); await expect(context).toContainText('超出窗口');
  // 写便签：演示里压缩组件群替你接好了。
  await next('写便签'); await context.getByRole('button', { name: '压缩', exact: true }).click(); await expect(context).toContainText('已整理：约', { timeout: 60_000 }); await idle(); await run();
  await next('取舍'); await context.getByRole('button', { name: '撤销这次压缩' }).click();
  for (const name of ['甲：尽量短', '乙：尽量稳']) { const trial = context.getByRole('region', { name }); await trial.getByRole('button', { name: '试一次' }).click(); await expect(trial.getByRole('button', { name: '用这份' })).toBeVisible({ timeout: 60_000 }); await idle(); }
  await context.getByRole('region', { name: '乙：尽量稳' }).getByRole('button', { name: '用这份' }).click(); await expect(button(page, '正在用这份')).toBeVisible();
  await next('自动压缩'); await run(); await expect(context).toContainText('会先自动压缩'); await run(); await expect(context).toContainText('不会自动压缩');
  await next('交付公告'); await run();
  await tab('作品与评测'); await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click();
  await expect(page.getByRole('heading', { name: '作品通过了' })).toBeVisible();
  // 收好信才算通关，感谢信这时才来。
  await guide.getByRole('button', { name: '收好信' }).click();
  await expect(page.getByRole('dialog', { name: /感谢信/ })).toBeVisible(); await page.getByRole('button', { name: '跳过' }).click();
  expect(model.requests).toHaveLength(0);
});
