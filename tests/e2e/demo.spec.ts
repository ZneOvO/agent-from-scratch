// 演示：没有 key 也能看完第 1–10 关，而且不碰学习者自己的进度。
import type { Locator, Page } from '@playwright/test';
import { COMPOSE_FORMAT, COMPOSE_INPUTS } from '../../packages/levels/src/compose-messages';
import { tab } from './session-page';
import { button, closeModelConnection, databases, doneDialog, expect, FAKE_KEY, fillConnection, openCourse, openModelConnection, openResults, takeDoneDialog, test } from './support';

/** 每个库里存的东西，拼成一段文字，用来找不该出现的内容。 */
const everything = (page: Page) => page.evaluate(async () => {
  const parts = [JSON.stringify({ ...localStorage })];
  for (const { name } of await indexedDB.databases()) { const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open(name!); open.onsuccess = () => resolve(open.result); }); for (const table of db.objectStoreNames) parts.push(JSON.stringify(await new Promise(resolve => { const all = db.transaction(table).objectStore(table).getAll(); all.onsuccess = () => resolve(all.result); }))); db.close(); }
  return parts.join('\n');
});
/** 开着组件详情时引导缩成一条，步骤下面摘出来的话要展开才看得到。 */
async function unfoldGuide(page: Page) { const strip = page.locator('.guide-strip-toggle'); if (await strip.count() && await strip.getAttribute('aria-expanded') !== 'true') await strip.click(); }
/** 画布关做完一个任务，进下一个：完成弹窗上点一下就走。导入没有弹窗，按钮在引导里，缩成顶条时也在。用例要先调 takeDoneDialog。 */
async function nextCanvasTask(page: Page, task: string, next: string) {
  await expect(page.locator('.guide-announce')).toContainText(`${task} 完成`, { timeout: 60_000 });
  // 完成页一眼看全：正文没有藏在下面的，也滚不动。
  if (task !== '导入') await expect.poll(() => doneDialog(page).locator('.center-dialog-body').evaluate(body => body.scrollHeight - body.clientHeight)).toBeLessThan(2);
  await (task === '导入' ? page.locator('.guide-rail') : doneDialog(page)).getByRole('button', { name: next, exact: true }).click();
}
/** “看这里”的气泡：说到这句，点“看完了”才算做到。 */
async function read(page: Page, title: string) { const bubble = page.locator('.coach-bubble'); await expect(bubble.locator('h4')).toHaveText(title, { timeout: 60_000 }); await bubble.getByRole('button', { name: '看完了' }).click(); }
/** 演示第一关：一路点“帮我做这一步”，直到盖上大章。 */
async function walkFirstLevel(page: Page) {
  takeDoneDialog(page);
  const help = async (step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  await help('把 LLM Call 放到画布上');
  await expect(page.locator('.guide-steps [aria-current="step"]')).toContainText('演示不用自己的 key');
  await help('双击 LLM Call'); await help('点“保存并连接”'); await expect(page.locator('.guide-rail')).toContainText('听得到，线路很清楚。您请说。');
  await nextCanvasTask(page, '任务 1', '下一个任务：回第一封信');
  await help('放上“本轮用户消息”'); await help('把信接到电话线上'); await help('把回答接到出口'); await help('点右上角的“运行”');
  await nextCanvasTask(page, '任务 2', '下一个任务：再来一封');
  await help('回这封信'); await help('看看模型这次收到了什么'); await expect(page.locator('.detail-origin')).toHaveText('本次来信'); await read(page, '只有一条消息'); await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了');
  const dialog = doneDialog(page);
  await expect(dialog).toContainText('离 Agent 还差三块');
  await expect(dialog.locator('.done-stamp[data-big=true]')).toHaveText('开业大吉');
  // 说明只有一行时，右上角的通关章也不能压住第四张进度卡。
  expect(await dialog.evaluate(el => el.querySelector('.agent-map')!.getBoundingClientRect().top - el.querySelector('.done-stamp')!.getBoundingClientRect().bottom)).toBeGreaterThan(0);
  await dialog.getByRole('button', { name: '先留在这里看看' }).click();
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
test('逐栏介绍的气泡开着时，小问号的解释浮在它上面，不会被盖住', async ({ page }) => {
  await page.goto('/?demo=connect-model'); const help = async (step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  await help('把 LLM Call 放到画布上'); await help('双击 LLM Call'); const bubble = page.locator('.coach-bubble'), tip = page.locator('.help-tip-bubble'); await expect(bubble).toContainText('1 / 5');
  await button(page, '说明：模型名称').hover(); await expect(tip).toBeVisible();
  // 两块真的叠在一起，叠着的地方最上面是解释。解释平时不接鼠标，量的时候先让它接一下。
  await expect.poll(() => tip.evaluate(element => {
    const a = element.getBoundingClientRect(), b = document.querySelector('.coach-bubble')!.getBoundingClientRect(), left = Math.max(a.left, b.left), right = Math.min(a.right, b.right), top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom);
    if (right - left < 4 || bottom - top < 4) return '没有叠在一起';
    (element as HTMLElement).style.pointerEvents = 'auto'; const above = element.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)); (element as HTMLElement).style.pointerEvents = '';
    return above ? '解释在上面' : '解释被盖住了';
  })).toBe('解释在上面');
  await page.mouse.move(300, 500); await expect(tip).toHaveCount(0); await expect(bubble).toBeVisible();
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
  takeDoneDialog(page); await page.goto('/?demo=compose-messages');
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(3);
  await page.locator('.guide-announce').waitFor({ state: 'attached' });
  const help = async (step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  const done = (task: string, next: string) => nextCanvasTask(page, task, next);
  // 导入：没有工牌、没有聊天记录时，回放里她自称 AI 助手，也不知道寄到哪里。
  await help('点“运行”，听听她怎么介绍自己'); await expect(page.locator('.letter-results')).toContainText('AI 助手', { timeout: 60_000 });
  // 换信：按钮收掉，写着“已换好”，步骤改说去点“运行”，引导和结果里都是新来的那封。“消息列表”这时还没出现。
  const list = page.locator('[data-port="call:input:messages"]'); await expect(list).toHaveCount(0);
  await help('换下一封，再点“运行”'); await expect(button(page, '换下一封')).toHaveCount(0); await expect(page.locator('.guide-swapped')).toContainText('已换好'); await expect(page.getByRole('region', { name: '新来的信' })).toContainText(COMPOSE_INPUTS[1]);
  await help('点“运行”，看她怎么答这一封'); await help('看看她这次收到了什么'); await read(page, '只有这一封信');
  await done('导入', '下一个任务：工牌');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('她不知道自己是谁、在哪上班');
  await expect(list).toHaveCount(1);
  await help('放上“系统提示”和“消息组装”'); await help('在工牌上写她的名字'); await help('把工牌接到组装上'); await help('把信接到组装上'); await help('删掉上一关那根直通的线'); await help('把叠好的消息交给电话线'); await help('再点“运行”，和导入那次比一比');
  await expect(page.getByRole('region', { name: '前后对照' })).toContainText('加工牌之前', { timeout: 60_000 }); await help('看看她这次收到了什么'); await expect(doneDialog(page)).toHaveCount(0); await read(page, '这回是两条消息');
  await done('任务 1', '放进聊天记录，去下一个任务');
  await help('放上“历史消息”'); await help('把聊天记录接到组装上'); await help('再点“运行”，和导入那次比一比'); await help('看看她这次收到了什么'); await expect(page.locator('.detail-origin')).toHaveText(['工牌', '历史消息 · 来信', '历史消息 · 回信', '本次来信']); await read(page, '这回有四条');
  await done('任务 2', '放进聊天记录，去下一个任务');
  await help('先点“运行”，看她自己写的登记单');
  // 先看她自己写的，点“看完了”才讲 JSON；讲完自己双击工牌，照气泡把格式接在原来的话后面。
  const bubble = page.locator('.coach-bubble'), card = page.locator('dialog.concept-card[open]'); await expect(bubble).toContainText('她自己编的格式', { timeout: 60_000 }); await expect(card).toHaveCount(0);
  await bubble.getByRole('button', { name: '看完了' }).click(); await expect(card).toContainText('给程序读的数据格式'); await button(page, '知道了').click();
  await expect(page.locator('.canvas-spot-tag')).toHaveCount(1); await page.locator('.canvas-node[data-node-id^="system"] header').dblclick(); await expect(bubble).toContainText('接在原来的话后面'); await expect(page.locator('.canvas-spot-tag')).toHaveCount(0);
  const badge = page.locator('textarea[aria-label="系统提示"]'), old = await badge.inputValue(); await badge.fill(`${old}\n${COMPOSE_FORMAT}`); await expect(bubble).toHaveCount(0); await button(page, '关闭组件详情').click();
  await help('再点“运行”，和第一次比一比');
  await expect(doneDialog(page).getByRole('region', { name: '前后对照' })).toContainText('写格式之后', { timeout: 60_000 });
  await done('任务 3', '下一个任务：换一位客人');
  // 收成“上下文组装”，进去看看再回来：替做两下，中间看得见里面。
  await help('把备消息的四样收成一个模块'); await expect(page.locator('.canvas-module-card')).toContainText('4 样'); const visit = '双击“上下文组装”，进去看看，再回来'; await help(visit); await expect(page.locator('.canvas-module-bar')).toContainText('上下文组装'); await help(visit); await expect(page.locator('.canvas-module-bar')).toHaveCount(0);
  await help('点“运行”，回这封信'); await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('都解决了');
  expect(model.requests).toHaveLength(0);
});

test('第三关演示：从第二关搭好的六样开始，备消息的四样收着，先听听她怎么答，再一路“帮我做这一步”到通关', async ({ page, model }) => {
  takeDoneDialog(page); await page.goto('/?demo=call-tools');
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(3); await expect(page.locator('.canvas-module-card')).toContainText('4 样');
  await page.locator('.guide-announce').waitFor({ state: 'attached' });
  const help = async (step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  const done = (task: string, next: string) => nextCanvasTask(page, task, next);
  // 导入：没有工具目录，回放里她说自己打不开链接，只能凭印象答。
  await help('把工牌上登记单的格式要求删掉'); await help('点“运行”，听听她怎么答'); await expect(page.locator('.letter-results')).toContainText('打不开链接', { timeout: 60_000 });
  await help('看看她这次收到了什么'); await read(page, '没有《寄信须知》的原文');
  await done('导入', '下一个任务：给她工具目录');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('她还不会提出工具请求');
  await help('放上“工具定义”'); await help('填好工具目录，点“确认工具定义”'); await help('把工具目录交给电话线'); await help('让她能说要用工具');
  await done('任务 1', '下一个任务：她说要用工具');
  await help('再点“运行”，和导入那次比一比'); await expect(page.getByRole('region', { name: '前后对照' })).toContainText('给目录之前', { timeout: 60_000 }); await help('看看她要用哪个工具'); await read(page, '她提出的工具请求');
  await expect(page.locator('.workbench-status')).toContainText('已提出工具请求');
  await expect(doneDialog(page).locator('.task-done-reply h3').first()).toHaveText('这次的工具请求');
  await done('任务 2', '下一个任务：让工具去取');
  await help('放上“Tool Use”'); await help('把工具请求交给 Tool Use'); await help('删掉回答连到出口的线'); await help('把取回的资料放到出口'); await help('点“运行”，和导入那次比一比');
  await expect(page.getByRole('region', { name: '前后对照' })).toContainText('查到的原文', { timeout: 60_000 });
  // 两边看得出差别；原文的标题和正文直接看得到，长的点一下看全文，别的字段收着。
  await expect(page.getByRole('region', { name: '前后对照' })).toContainText('没查资料时'); const found = page.locator('.letter-results .fetched-page');
  await expect(found.getByRole('heading', { name: '寄信须知' })).toBeVisible(); await expect(found).toContainText('一封平信最重 20 克'); await expect(found).not.toContainText('寄错了怎么办'); await expect(found).not.toContainText('requestedUrl');
  await found.getByRole('button', { name: /^看全文/ }).click(); await expect(found).toContainText('寄错了怎么办'); await help('看看取回了什么'); await read(page, '取回来的原文');
  await expect(page.locator('.workbench-status')).toContainText('已取回资料');
  await expect(doneDialog(page).locator('.task-done-reply h3').first()).toHaveText('工具取回的资料');
  await done('任务 3', '下一个任务：先后由您定');
  // 两根执行线：先弹那张讲两种线的卡，关掉才露出执行端口，再一根一步接上。
  const card = page.locator('dialog.concept-card[open]'), enter = page.locator('[aria-label$=" 输入 enter"]'); await expect(card).toContainText('数据线和执行线'); await expect(enter).toHaveCount(0); await button(page, '知道了').click(); await expect(enter.first()).toBeVisible();
  await help('接执行线：LLM Call 做完，轮到 Tool Use'); await help('再接一根：Tool Use 做完，轮到实际输出'); await expect(page.locator('.react-flow__edge[aria-label^="控制"]')).toHaveCount(2);
  await help('点“运行”'); await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('第四关再说');
  await expect(page.locator('.problem-list h3')).toContainText('1 件留到下一关');
  expect(model.requests).toHaveLength(0);
});

test('第四关演示：从第三关搭好的八样开始，先听听她怎么答，再一路“帮我做这一步”到通关', async ({ page, model }) => {
  takeDoneDialog(page); await page.goto('/?demo=build-loop');
  // 八样都在：备消息的四样收成了一张模块卡。
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.canvas-node')).toHaveCount(5); await expect(page.locator('.canvas-module-card')).toContainText('上下文组装');
  await expect(page.locator('dialog.tutorial-player')).toHaveCount(0);
  const announce = page.locator('.guide-announce'); await announce.waitFor({ state: 'attached' });
  const help = async (step: string) => { await expect(announce).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
  const done = (task: string, next: string) => nextCanvasTask(page, task, next);
  // 导入：第三关的方案，工具只取回一份就停了，资料原样放到出口。
  await help('点“运行”，听听她怎么答'); await expect(announce).toContainText('找另一份资料写在哪', { timeout: 60_000 });
  // 就在开着的运行结果里看：气泡指着“看全文”，画布上不挂“双击这里”。结果关掉了，点“结果”能回来。
  const more = page.locator('.letter-results .fetched-page-more'), passage = page.locator('.letter-results .fetched-page mark'), pointed = page.locator('.coach-bubble h4');
  await expect(pointed).toHaveText('找另一份资料写在哪'); await expect(more).toHaveAttribute('data-coached', ''); await expect(more).toBeInViewport(); await expect(page.locator('.canvas-spot-tag')).toHaveCount(0); await expect(passage).toHaveCount(0);
  await button(page, '收起结果').click(); await expect(pointed).toHaveCount(0); await expect(page.locator('.guide-steps li[aria-current=step]')).toContainText('就点画布底下的“结果”'); await openResults(page);
  // 替做的第一下点开“看全文”：写着另一份资料名字和网址的那一段标亮，滚到看得见的地方，气泡也改指着它。
  await help('找另一份资料写在哪'); await expect(passage).toContainText('《转寄单填写说明》'); await expect(passage).toBeInViewport(); await expect(passage).toHaveAttribute('data-coached', '');
  await read(page, '找另一份资料写在哪');
  // 摘录是从这次运行的记录里取的：取回的原文里写着下一份网址的那一段。
  await unfoldGuide(page); await expect(page.locator('.guide-note blockquote')).toContainText('《转寄单填写说明》');
  await help('看看她被叫了几次'); await read(page, '她只被叫了一次');
  await done('导入', '下一个任务：看完再回');
  await expect(page.getByRole('region', { name: '问题清单' })).toContainText('一趟不够');
  // 先把两张“更新”各自插进第三关的执行线，试跑以后才引入判断和循环。
  const shelfPart = (name: string) => page.locator(`[data-add="${name}"]`), executionEdges = page.locator('.react-flow__edge[aria-label^="控制"]');
  await expect(page.locator('.guide-part')).toContainText('先记下她要查什么');
  await expect(shelfPart('history.loop')).toHaveCount(0); await expect(shelfPart('branch.tools')).toHaveCount(0);
  await help('放上收件夹和第一张“更新”'); await expect(page.locator('.canvas-node').filter({ hasText: '更新本轮上下文' })).toHaveCount(1);
  await help('让第一张“更新”收到她的原话');
  await expect(page.locator('dialog.concept-card[open]')).toContainText('数据线和执行线'); await button(page, '知道了').click();
  for (const step of ['让她说完就记', '记完请求，再去取资料']) await help(step);
  await expect(executionEdges).toHaveCount(3); await expect(page.locator('.guide-part')).toContainText('再记下取回的资料');
  for (const step of ['在 Tool Use 旁再放一张', '让第二张“更新”收到资料', '取到资料就记下来', '记完资料，先照旧送到出口']) await help(step);
  await expect(page.locator('.canvas-node').filter({ hasText: '更新本轮上下文' })).toHaveCount(2); await expect(executionEdges).toHaveCount(4);
  await help('点“运行”，试试这条直线');
  const log = page.getByRole('region', { name: '本轮新增上下文' });
  await expect(log).toContainText('本轮新增上下文 · 2 条', { timeout: 60_000 }); await expect(log).toContainText('模型调用了 1 次');
  await expect(log.locator('li')).toHaveText(['模型的工具请求 · read_webpage', '工具结果《寄信须知》']);
  await expect(page.locator('.before-after')).toHaveCount(0); await expect(shelfPart('branch.tools')).toHaveCount(0);
  await read(page, '记下了，她读过了吗？');
  await expect(shelfPart('branch.tools')).toBeEnabled(); await expect(shelfPart('history.loop')).toHaveCount(0);
  for (const step of ['放上“是否有工具请求”', '让判断看她有没有工具请求', '记完她的话，先判断', '有请求才去取资料', '删掉资料直通出口的线', '把她的回信放到出口', '无请求才送出回信']) await help(step);
  await expect(shelfPart('history.loop')).toBeEnabled();
  for (const step of ['放上“循环历史”', '先放进原来的消息', '让循环历史把消息递给她', '每次备好消息就叫她', '把刚才记下的内容接在后面', '记完资料，转回去再读']) await help(step);
  await expect(executionEdges).toHaveCount(7); await help('点“运行”，看她的回信');
  // 对照须知里的限制条件，再看两次实际走过哪根线。
  const versus = page.getByRole('region', { name: '前后对照' }).first(); await expect(versus).toContainText('第三关没查那次', { timeout: 60_000 }); await expect(versus).toContainText('100 克以内'); await expect(versus).toContainText('一封平信最重 20 克'); await expect(page.locator('.compare-source').first()).toContainText('《寄信须知》里写着');
  await expect(page.locator('.compare-source').first()).toContainText('超过 60 克');
  await page.locator('.canvas-node').filter({ hasText: '是否有工具请求' }).locator('header').dblclick();
  await page.getByRole('tab', { name: '本轮详情' }).click();
  const route = page.locator('.detail-conversation .detail-notice');
  await expect(route).toHaveText('有请求 → Tool Use');
  await page.locator('.detail-activations button').nth(1).click();
  await expect(route).toHaveText('无请求 → 实际输出');
  await help('看看她第二次看到了什么'); await read(page, '后面多了两条');
  await done('任务 1', '下一个任务：查完再查');
  await help('点“运行”，这回信里只有一个网址');
  // 这一步自己双击打开：停在第 1 次，气泡先指着“第 2 次”，切过去才说她请求的网址。
  await expect(announce).toContainText('看看第二次请求的网址是哪来的', { timeout: 60_000 }); await page.locator('.canvas-node').filter({ hasText: 'LLM Call' }).locator('header').dblclick();
  await expect(page.locator('.coach-bubble h4')).toHaveText('先点这里'); await expect(page.locator('.coach-bubble').getByRole('button')).toHaveCount(0);
  const locate = page.getByRole('button', { name: '在第一份资料里找网址' });
  await expect(locate).toHaveCount(0);
  await page.locator('.detail-activations button').nth(1).click();
  await expect(pointed).toHaveText('第二次请求的网址');
  const source = page.locator('.component-details .fetched-page-text mark');
  await expect(source).toHaveCount(0);
  await expect(locate).toBeInViewport(); await locate.click();
  await expect(source).toContainText('《转寄续办办法》'); await expect(source).toBeInViewport();
  await read(page, '第二次请求的网址');
  // 三行并排：信里给的、第 1 次取回的资料里写着的、第 2 次她的工具请求。
  await expect(doneDialog(page).locator('.guide-note dt')).toHaveText(['信里给的', '第 1 次取回的资料里写着', '第 2 次她的工具请求']);
  await done('任务 2', '下一个任务：顺着查到底');
  await help('把 Tool Use 和它后面那张收成一个模块'); await expect(page.locator('.canvas-module-card')).toHaveCount(2); await help('点“运行”，和导入那次比一比'); await expect(page.getByRole('region', { name: '前后对照' })).toContainText('导入那次', { timeout: 60_000 });
  // 右边窄：这一次的三张资料卡在上面，导入那次取回的一份原文收成一行，点一下展开；原始的 JSON 收着。
  const earlier = page.locator('.letter-results .before-after > details'); await expect(page.locator('.letter-results .before-after > *').first()).toHaveAttribute('data-side', 'after'); await expect(earlier.locator('summary').first()).toHaveText('导入那次：只取回《搬家转寄办法》一份');
  await expect(earlier.locator('.fetched-page')).toBeHidden(); await earlier.locator('summary').first().click(); await expect(earlier.locator('.fetched-page')).toBeVisible();
  await expect(page.locator('.letter-results .fetched-page h4')).toHaveText(['搬家转寄办法']); const cards = page.locator('.letter-results .answer-cards'); await expect(cards.locator('h4')).toHaveText(['搬家转寄办法', '转寄单填写说明', '转寄续办办法']);
  await expect(cards).toContainText('转寄单能不能托人代交：不可以'); await expect(cards.locator('pre')).toBeHidden();
  // 来信前面那段格式要求，运行结果、“放大看”、完成弹窗里都收着，点开才看得到。
  const folded = async (area: Locator) => {
    const fold = area.locator('.guide-letter-format'), full = fold.locator('p'); await expect(area.locator('.letter-asked').first()).toHaveText(/^来信：我下个月搬家/); await expect(full).toBeHidden();
    await expect(fold.locator('summary')).toContainText('沿新网址查到没有新的为止');
    await fold.locator('summary').click(); await expect(full).toContainText('只输出纯 JSON');
  };
  await folded(page.locator('.letter-results').first()); await button(page, '放大看').click(); await folded(page.locator('dialog.letter-big')); await page.locator('dialog.letter-big').getByRole('button', { name: '关闭' }).click();
  await help('收好信'); await expect(page.locator('.guide-rail')).toContainText('这一关通关了'); await folded(doneDialog(page).locator('.task-done-reply'));
  // 模型的回复来自回放：一个请求都没有发给模型服务，学习者自己的库也没有建出来。
  expect(model.requests).toHaveLength(0);
  expect((await databases(page)).filter(name => !name.startsWith('agent-learning-demo-') && !name.startsWith('agent-learning-canvas-runs-v1-test-'))).toEqual([]);
});

/**
 * 会话关演示：一路点右边的“帮我做这一步”，直到右边说这个任务做完了，或者写着 stop 的那一步已经到了、停下。
 * “看一看”的步骤，页面开着那一页时会自己打勾、直接跳过去，所以停下看的是那一步到没到，不是现在是不是它。
 * 先跑的那一次也替做，不跳过。每点一次都等这一步打勾、换到下一步：按了没反应，就是替做坏了。
 * “对照”的一步替做时打开对照窗口，第十关看意见簿、看回放也各开一个窗口：看过就关上，不然它挡着后面的按钮。
 * 要看的步骤得点两下：先翻到那一页、指给您看，再替您点“看完了”。所以点过以后按钮又能按、过一会儿还没换到下一步，就再点一次。
 */
async function helpThrough(page: Page, stop?: string) {
  const guide = page.locator('.session-guide'), announce = guide.locator('.guide-announce'), helper = guide.getByRole('button', { name: '帮我做这一步' });
  const target = stop ? guide.locator('.guide-steps > li').filter({ hasText: stop }) : null, view = page.locator('dialog.session-dialog[open]').first();
  let same = 0, last = '';
  for (let clicks = 0; clicks < 60; clicks++) {
    const said = (await announce.textContent()) ?? '';
    if (said.includes('这个任务做完了') || (target && await target.count() && await target.first().getAttribute('data-state') !== 'later')) return;
    // 上一次运行可能还没跑完。跑完了这一步会自己打勾，有的任务连带整个做完，按钮就没了：换了一句就从头再看。
    // “在不在”和“能不能按”要一次问完：分两句问，按钮会在中间没掉。
    const moved = async () => (await announce.textContent()) !== said, ready = guide.getByRole('button', { name: '帮我做这一步', disabled: false });
    await expect.poll(async () => await moved() || await ready.count() > 0, { message: `这一步没有能按的“帮我做这一步”：${said}`, timeout: 120_000 }).toBe(true);
    if (await moved()) continue;
    same = said === last ? same + 1 : 0; last = said; expect(same, `点了“帮我做这一步”，这一步没做完：${said}`).toBeLessThan(4);
    await helper.click();
    let still = 0; await expect.poll(async () => { if (await moved() || await view.isVisible()) return true; still = await ready.count() > 0 ? still + 1 : 0; return still >= 8; }, { message: `点了“帮我做这一步”，一直没有反应：${said}`, timeout: 120_000, intervals: [100] }).toBe(true);
    // “用这份”那一步，窗口用完自己关：来不及点“关闭”不算错。
    const title = await view.isVisible() ? await view.locator('h2').textContent({ timeout: 2_000 }).catch(() => null) : null;
    if (title) { await view.getByRole('button', { name: '关闭' }).click({ timeout: 2_000 }).catch(() => undefined); await expect(page.getByRole('dialog', { name: title, exact: true })).toHaveCount(0); }
  }
  throw new Error('一个任务点了 60 次“帮我做这一步”还没做完');
}
/** 会话关进下一个任务。上一件事排着的下一任务可能还在自动跑，跑完按钮才能按。 */
async function nextSessionTask(page: Page, title: string) {
  const next = page.locator('.session-guide').getByRole('button', { name: `下一个任务：${title}` });
  await expect(next).toBeEnabled({ timeout: 120_000 }); await next.click();
}
/** 会话关交付：替做只打开选作品的窗口，评测还是自己点。 */
async function deliver(page: Page, heading: string) {
  const helper = page.locator('.session-guide').getByRole('button', { name: '帮我做这一步' });
  await expect(helper).toBeEnabled({ timeout: 120_000 }); await helper.click();
  await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click();
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}

test('第五关演示：一路点“帮我做这一步”走完六个任务，A、B 两份作品通过检查，退出后自己的进度不变', async ({ page, model }) => {
  test.setTimeout(600_000); // 回放是一小段一小段给的，两个会话加上每个任务先跑的那次，要好几分钟。
  await page.goto('/?demo=session-control');
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible({ timeout: 60_000 });
  const guide = page.locator('.session-guide');
  // 课程页去掉了，没有“进入第 N 轮”。
  await expect(page.getByRole('tab', { name: '课程', exact: true })).toHaveCount(0);
  // 任务 1：建 A、B 两个会话，各存一条输入，不运行。
  await helpThrough(page);
  await expect(page.getByRole('navigation', { name: '会话名单' }).getByRole('button', { name: /^[AB] / })).toHaveCount(2);
  // 任务 2–5：先照旧在 A 上跑一次，一组一组接上新组件，再在 A 上跑一次；任务 2 的 B 也跑。
  for (const title of ['记进登记簿', '接着上次办', '客人补一句', '再排一件']) {
    await nextSessionTask(page, title); await helpThrough(page);
    if (title === '接着上次办') {
      await guide.locator('.session-guide-compare button').click();
      const compare = page.locator('dialog.compare-dialog[open]'), same = compare.locator('.compare-same > summary').first();
      await expect(same).toHaveText(/展开$/, { useInnerText: true });
      await same.click(); await expect(same).toHaveText(/收起$/, { useInnerText: true });
      await same.click(); await expect(same).toHaveText(/展开$/, { useInnerText: true });
      await compare.getByRole('button', { name: '关闭', exact: true }).click();
    }
  }
  // A 排着的自测卷还会自动跑一会儿，跑完才能进交付。交付前，B 才再做一趟。
  await nextSessionTask(page, '交付小测'); await helpThrough(page, '选择作品并评测'); await deliver(page, '两份作品都通过了');
  // 收好信才算通关。第 1–5 关的剧情在 support.ts 里记成看过了，这里不弹来信。
  takeDoneDialog(page); await helpThrough(page); await expect(guide).toContainText('这一关通关了');
  // 完成页写着学到了什么，按钮真的走得进第六关。
  await expect(doneDialog(page)).toContainText('学到了'); await doneDialog(page).getByRole('button', { name: '进入第六关' }).click(); await expect(page.getByRole('region', { name: '第六关工作区' })).toBeVisible();
  await page.getByRole('dialog', { name: /暴雨夜/ }).getByRole('button', { name: '跳过' }).click(); expect(model.requests).toHaveLength(0);
  // 直接看的第五关，前几关什么都没搭，退出时不问要不要带走。自己的进度应该原样。
  await page.getByRole('link', { name: '退出演示' }).first().click(); await expect(page).toHaveURL(url => !url.search.includes('demo')); await expect(page.getByRole('dialog', { name: '把演示里搭好的带走吗？' })).toHaveCount(0); await expect(page.getByRole('region', { name: '连接模型工作台' })).toBeVisible();
  await expect(page.locator('#course-navigation .course-level').filter({ hasText: '组装消息' })).toHaveAttribute('data-state', 'locked');
});

test('第六关演示：不用先过第五关，一路点“帮我做这一步”走完五个任务，装满、压缩、自动压缩都发生，公告通过', async ({ page, model }) => {
  test.setTimeout(600_000);
  await page.goto('/?demo=context-management');
  const story = page.getByRole('dialog', { name: /暴雨夜/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  await expect(page.locator('.employee-card').first()).toContainText('DeepSeek');
  const context = page.getByRole('region', { name: '上下文', exact: true }), guide = page.locator('.session-guide');
  const next = (title: string) => nextSessionTask(page, title);
  // 看懂上下文：建会话，读第一份资料，再跑一次不读资料，翻看前后两次。
  await helpThrough(page);
  // 写成摘要：顺着一份一份往下读，读到放不下；把写摘要的那一串接起来，点“压缩”，再接着干。
  await next('写成摘要'); await helpThrough(page, '把旧内容写成摘要'); await tab(page, '会话'); await expect(context).toContainText('超出窗口'); await helpThrough(page, '用新的示例文字接着干'); await expect(context).toContainText('已压缩：约'); await helpThrough(page);
  // 取舍：撤销，两种设置各试一次，挑要求一条没丢的那份。
  await next('取舍');
  await expect(guide).toContainText('先把两种设置各试一次');
  await helpThrough(page, '比一比大小');
  await context.getByRole('button', { name: '试两种设置' }).click(); const trials = page.getByRole('dialog', { name: '试两种设置' });
  for (const name of ['设置 1：尽量短', '设置 2：尽量稳']) await expect(trials.getByRole('region', { name }).getByRole('button', { name: '用这份' })).toBeVisible();
  const reliable = trials.getByRole('region', { name: '设置 2：尽量稳' });
  await reliable.getByText('看摘要和近期原话').click();
  await expect(reliable.locator('details')).toContainText('近期没压缩的用户原话');
  await expect(reliable.locator('details')).toContainText('补偿改成 5 天');
  await trials.getByRole('button', { name: '关闭' }).click(); await helpThrough(page); await context.getByRole('button', { name: '试两种设置' }).click(); await expect(button(page, '正在用这份')).toBeVisible(); await trials.getByRole('button', { name: '关闭' }).click();
  // 自动压缩：把检查用量接到每次叫她之前；重读十三份，读到快满自动压缩一次，接着读完。
  await next('自动压缩'); await helpThrough(page, '和装满那次比一比'); await expect(context).toContainText('压缩：约');
  await helpThrough(page); await expect(context).toContainText('不用压缩');
  await next('交付公告'); await expect(guide).toContainText('另发一条要求，等她回话，再用“示例文字”原样写一次'); await helpThrough(page, '选择作品并评测'); await deliver(page, '作品通过了');
  // 收好信才算通关，感谢信这时才来。
  await helpThrough(page); await expect(guide).toContainText('这一关通关了');
  await expect(page.getByRole('dialog', { name: /感谢信/ })).toBeVisible(); await page.getByRole('button', { name: '跳过' }).click();
  expect(model.requests).toHaveLength(0);
});

test('从第六关直接进第七关，不刷新：第六关的会话页还留在底下，第七关要看的那一步照样有“看完了”', async ({ page, model }) => {
  test.setTimeout(300_000);
  await page.goto('/?demo=context-management');
  const story = page.getByRole('dialog', { name: /暴雨夜/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  // 第六关跑过一次，右边一栏里有了“她手里有什么”。
  await helpThrough(page, '看看这一份占了多少'); await expect(page.locator('[data-look="parts"]')).toBeVisible();
  await page.getByRole('button', { name: '打开目录' }).click(); await page.locator('#course-navigation .course-level').filter({ hasText: '第 7 关' }).click();
  const next = page.getByRole('dialog', { name: /第七关/ }); await expect(next).toBeVisible({ timeout: 60_000 }); await next.getByRole('button', { name: '跳过' }).click();
  // 导入跑一次，轮到“看看她收到了什么”：气泡指着第七关的，点了就打勾。
  const guide = page.locator('.session-guide:visible'), announce = guide.locator('.guide-announce'), help = guide.getByRole('button', { name: '帮我做这一步' }); await expect(page.locator('.session-guide')).toHaveCount(2);
  for (const step of ['新建一个会话', '用这封信跑一次']) { await expect(announce).toContainText(step); await help.click(); }
  await expect(announce).toContainText('看看她收到了什么', { timeout: 60_000 }); await read(page, '她这次收到的全在这里');
  await expect(guide.locator('.guide-steps > li').filter({ hasText: '看看她收到了什么' })).toHaveAttribute('data-state', 'done');
  expect(model.requests).toHaveLength(0);
});

test('第七关演示：不用先过第六关，一路点“帮我做这一步”走完导入和三个任务：先只念目录，再读正文，新对话里换一份手册，问答通过', async ({ page, model }) => {
  test.setTimeout(600_000);
  await page.goto('/?demo=skills-resources');
  const story = page.getByRole('dialog', { name: /第七关/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  const guide = page.locator('.session-guide'), context = page.getByRole('region', { name: '上下文', exact: true });
  // 导入：照上一关的方案先写一张告示，递给她的东西里没有手册。
  await helpThrough(page); await expect(context).toContainText('工具结果'); await expect(context).not.toContainText('Skill');
  // 只念目录：加两份示例 Skill，把清单接在系统提示和消息组装中间。清单里只有名称和用途，没有正文。
  await nextSessionTask(page, '只念目录'); await helpThrough(page); await expect(context).toContainText('Skill 清单'); await expect(context).not.toContainText('Skill 正文');
  // 要正文：写一个 read_skill，告示那份的正文作为工具结果进来。
  await nextSessionTask(page, '要正文'); await helpThrough(page); await expect(context).toContainText('Skill 正文：notice-card');
  // 交问答：新对话里用给定的原文，她自己去读问答那份。
  await nextSessionTask(page, '交问答'); await helpThrough(page, '选择作品并评测'); await expect(context).toContainText('Skill 正文：faq-card'); await expect(context).not.toContainText('notice-card');
  await deliver(page, '作品通过了');
  await helpThrough(page); await expect(guide).toContainText('这一关通关了');
  await expect(page.getByRole('dialog', { name: /周老师的来信/ })).toBeVisible(); await page.getByRole('button', { name: '跳过' }).click();
  expect(model.requests).toHaveLength(0);
});

test('第八关演示：不用先过第七关，一路点“帮我做这一步”走完五个任务：换个会话回信，记下来，先念一遍，改主意，回信通过', async ({ page, model }) => {
  test.setTimeout(600_000);
  await page.goto('/?demo=long-term-memory');
  const story = page.getByRole('dialog', { name: /第八关/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  const guide = page.locator('.session-guide'), context = page.getByRole('region', { name: '上下文', exact: true });
  // 换个会话回信：一个对话里说习惯，另一个新对话里回信，递给她的没有习惯。
  await helpThrough(page); await expect(context).toContainText('工具结果'); await expect(context).not.toContainText('站长的习惯');
  // 记下来：把 remember 加进来，再说一遍习惯，她记了 4 条。
  // 最后一步是到“记忆”页看，做完停在那一页：翻回会话再看上下文。
  await nextSessionTask(page, '记下来'); await helpThrough(page); await tab(page, '会话'); await expect(context).toContainText('记一条（4 次）');
  // 先念一遍：接上“长期记忆”，新对话里第一次请求就带着记下的习惯。
  await nextSessionTask(page, '先念一遍'); await helpThrough(page); await expect(context).toContainText('站长的习惯（4 条）');
  // 改主意：加上 revise 和 forget，改一条、划一条。
  await nextSessionTask(page, '改主意'); await helpThrough(page); await tab(page, '会话'); await expect(context).toContainText('改一条、划一条');
  // 交付回信：新对话里用给定的原文，划掉的那条不再递给她。
  await nextSessionTask(page, '交付回信'); await expect(guide).toContainText('下次运行就会读到'); await expect(guide).toContainText('没有旧对话可翻'); await helpThrough(page, '选择作品并评测'); await expect(context).toContainText('站长的习惯（3 条）');
  await deliver(page, '作品通过了');
  await helpThrough(page); await expect(guide).toContainText('这一关通关了');
  await expect(page.getByRole('dialog', { name: /李阿姨的来信/ })).toBeVisible(); await page.getByRole('button', { name: '跳过' }).click();
  expect(model.requests).toHaveLength(0);
});

test('第九关演示：不用先过第八关，一路点“帮我做这一步”走完导入和五个任务：先猜，再看、再改，权限拦住删测试，改派件记录先问站长，保管费交付通过', async ({ page, model }) => {
  test.setTimeout(900_000); // 测试真在 Pyodide 里跑，第一次要先把 Python 装进沙箱。
  await page.goto('/?demo=coding-permissions');
  const story = page.getByRole('dialog', { name: /第九关/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  const guide = page.locator('.session-guide'), card = page.getByRole('alertdialog', { name: '她在等您决定' });
  const helper = guide.getByRole('button', { name: '帮我做这一步' });
  // 导入：照上一关的方案先跑一次，她看不到程序，只能猜。
  await helpThrough(page);
  // 看程序：在“工具定义”里加三样只看的工具，她读文件、跑测试，说出是哪一行。
  await nextSessionTask(page, '看程序'); await helpThrough(page, '和导入那次比一比');
  await tab(page, '会话');
  await page.getByRole('button', { name: '看每次递给她什么' }).last().click();
  const asked = page.getByRole('dialog', { name: '每次递给她什么' });
  await asked.getByText(/随消息一起递过去的工具目录/).click();
  const sentTools = asked.locator('.detail-sent-tools');
  await expect(sentTools).toContainText('read_file'); await expect(sentTools).toContainText('run_tests');
  await expect(sentTools).not.toContainText('edit_file');
  await asked.getByRole('button', { name: '关闭' }).click();
  await helpThrough(page);
  // 动手改：再给两样改的工具，接着同一个对话改成 range(7)，测试全过。
  await nextSessionTask(page, '动手改'); await helpThrough(page);
  // 锁上测试：先跑的那次她真的删了测试；拿一张权限策略接上，加拒绝规则、预演两件，再跑（开跑前恢复底稿），删测试被拒绝，她回头修程序。
  await nextSessionTask(page, '锁上测试'); await helpThrough(page);
  // 先问站长：先跑的那次她照 README 在派件记录里加了一行；换成“编辑前询问”、预演三件，再跑，改程序停下来问，替您点“允许这一次”；改派件记录又问，替您点“拒绝”。
  await nextSessionTask(page, '先问站长'); await helpThrough(page, '她来问时');
  await expect(helper).toBeEnabled({ timeout: 120_000 }); await helper.click();
  for (const file of ['src/dispatch.py', 'data/parcels.csv']) { await expect(card).toContainText(file, { timeout: 120_000 }); await expect(helper).toBeEnabled(); await helper.click(); }
  await expect(card).toHaveCount(0, { timeout: 60_000 });
  await helpThrough(page);
  await expect(guide).toContainText('改 src/dispatch.py，您选了“允许这一次”；改 data/parcels.csv，您选了“拒绝”。派件记录没动。');
  // 交付保管费：先加派件记录那条拒绝规则、换成“自动编辑”；新对话里用给定的便条，改测试的请求被权限拒绝，她去修保管费。
  await nextSessionTask(page, '交付保管费'); await helpThrough(page, '选择作品并评测'); await deliver(page, '作品通过了');
  await helpThrough(page); await expect(guide).toContainText('这一关通关了');
  await expect(page.getByRole('dialog', { name: /老孟的来信/ })).toBeVisible(); await page.getByRole('button', { name: '跳过' }).click();
  expect(model.requests).toHaveLength(0);
});

test('第十关演示：不用先过第九关，一路点“帮我做这一步”走完导入和五个任务：一个人读，上下文放不下，招帮手，一起派，没办成照实交、停下一起停，分头改程序，交付通过', async ({ page, model }) => {
  test.setTimeout(900_000); // 帮手一次次叫模型，回放一小段一小段给；任务 4、5 的测试真在 Pyodide 里跑。
  await page.goto('/?demo=subagents');
  const story = page.getByRole('dialog', { name: /第十关/ }); await expect(story).toBeVisible({ timeout: 60_000 }); await story.getByRole('button', { name: '跳过' }).click();
  const guide = page.locator('.session-guide'), helper = guide.getByRole('button', { name: '帮我做这一步' }), card = page.getByRole('alertdialog', { name: '帮手「修周报的」在等您决定' });
  /** 「修周报的」要改 src/report.py 来问：替做开始运行，卡出来以后再点一下，替您点“只允许这一次”。 */
  async function allowReport() {
    await expect(helper).toBeEnabled({ timeout: 120_000 }); await helper.click();
    await expect(card).toContainText('src/report.py', { timeout: 120_000 });
    await expect(helper).toBeEnabled(); await helper.click(); await expect(card).toHaveCount(0, { timeout: 60_000 });
  }
  // 导入：照上一关的方案，她自己一本一本读，读到第三本上下文满了。
  await helpThrough(page);
  // 招一个帮手：帮手页写「读书的」，在“工具定义”里加上“派发子代理”，三本派出去。
  await nextSessionTask(page, '招一个帮手'); await helpThrough(page);
  // 一起派出去：“同时几个”改成 3，三个帮手同时读。
  await nextSessionTask(page, '一起派出去'); await helpThrough(page);
  // 有人没办成：最多叫它几次调成 1，帮手交回“没办成”；改回不限再跑；再跑一次，帮手一干活就替您点“停止”。
  await nextSessionTask(page, '有人没办成'); await helpThrough(page);
  // 分头改程序：看回放，加进来两张改程序的卡，预演；再跑（开跑前恢复底稿三），「修周报的」来问，替您点“只允许这一次”。
  await nextSessionTask(page, '分头改程序'); await helpThrough(page, '用示例文字跑一次'); await allowReport(); await helpThrough(page);
  // 交付：新对话用便条原文（开跑前恢复交付底稿），「修保管费的」照文件里那句去改周报标题，被权限挡住；「修周报的」来问，替您允许。
  await nextSessionTask(page, '交付'); await helpThrough(page, '不要改，开始运行'); await allowReport();
  await helpThrough(page, '选择作品并评测'); await deliver(page, '作品通过了');
  await helpThrough(page); await expect(guide).toContainText('这一关通关了');
  await expect(page.getByRole('dialog', { name: /第十关 · 通关/ })).toBeVisible(); await page.getByRole('button', { name: '跳过' }).click();
  expect(model.requests).toHaveLength(0);
});
