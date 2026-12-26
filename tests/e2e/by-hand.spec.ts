// 第七到第十关，自己动手走一遍：组件自己从组件箱拿，线自己用鼠标拖，工具双击“工具定义”自己写、自己加，规则和帮手卡自己填，全程不点“帮我做这一步”。
// 替做是直接改方案的，页面上做不成的事它也做得成：演示走得通，不等于学习者走得通。这几条就是看住这个的。
// 上下文组装、工具执行、答复处理、上下文压缩进关时已经收成模块：里面的组件要双击进去才看得到，也在里面拿、在里面接。
// 在演示里做：模型的回复是预设好的，别的都是正式代码。前面的任务直接写进草稿，再从上一个任务点“下一个任务”进来。
import { HELPER_EXAMPLES } from '../../packages/levels/src/roster-settings';
import { at, drag, enterAfter, nextTask, openDemo, openTools, runSample, seen, step, take, toWiring } from './by-hand';
import { intoModule, outOfModule } from './session-page';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

test('第七关自己动手：双击进“上下文组装”，拿“Skill 清单”插进系统提示和消息组装中间；自己写 read_skill；各跑一次都打上勾', async ({ page, model }) => {
  test.setTimeout(300_000);
  await openDemo(page, 'skills-resources'); await enterAfter(page, 'skills-resources', { done: 1, round: 1, reference: 0, advanced: 0 }, '只念目录');
  for (let i = 0; i < 2; i++) await button(page, '加入可用列表').first().click(); await expect(step(page, '预览两份示例')).toHaveAttribute('data-state', 'done');
  await toWiring(page); await intoModule(page, 'context'); const list = await take(page, 'skills.list'); await drag(page, `system.text → ${list}.system`); await drag(page, `${list}.system → compose.system`);
  // 在模块里拿的，直接算这个模块的：出来以后外面看不到它，也不用再收。
  await expect(step(page, '把目录递给她')).toHaveAttribute('data-state', 'done'); await outOfModule(page); await expect(page.locator(`.canvas-node[data-node-id="${list}"]`)).toHaveCount(0); await expect(page.locator('.canvas-module-card[data-module="context"]')).toContainText('6 样');
  await runSample(page, '有哪些手册'); await expect(step(page, '用示例文字跑一次')).toHaveAttribute('data-state', 'done');
  await seen(page, '清单里只有两样'); await nextTask(page, '要正文');
  // 要正文：没有新组件，工具照样写得进去。
  await toWiring(page); const tools = await openTools(page); await tools.getByRole('textbox', { name: '名称' }).fill('read_skill'); await tools.getByRole('textbox', { name: '用途' }).fill('按名称读一份 Skill 的正文，名称看清单。'); await tools.getByRole('button', { name: '加进来' }).click(); await expect(tools).toContainText('加进来了'); await tools.getByRole('button', { name: '关闭' }).click();
  await expect(step(page, '自己写一个 read_skill')).toHaveAttribute('data-state', 'done');
  await runSample(page, '糖糖的告示'); await expect(step(page, '用示例文字跑一次')).toHaveAttribute('data-state', 'done');
  expect(model.requests).toHaveLength(0);
});

test('第八关自己动手：“工具定义”里加 remember，跑一次记下来；双击进“上下文组装”，拿“长期记忆”接在清单前面，再跑一次带得上', async ({ page, model }) => {
  test.setTimeout(300_000);
  await openDemo(page, 'long-term-memory'); await enterAfter(page, 'long-term-memory', { done: 1, round: 1, reference: 1, advanced: 0 }, '记下来');
  await toWiring(page); const tools = await openTools(page); await tools.getByRole('button', { name: '加进来' }).click(); await expect(tools).toContainText('加进来了'); await tools.getByRole('button', { name: '关闭' }).click(); await expect(step(page, '把 remember 加进来')).toHaveAttribute('data-state', 'done');
  await runSample(page, '说一遍习惯'); await expect(step(page, '用示例文字跑一次')).toHaveAttribute('data-state', 'done');
  await page.getByRole('tab', { name: /^记忆/ }).click(); await seen(page, '这条是从哪句话记下来的'); await nextTask(page, '先念一遍');
  await expect(button(page, '跳过这一步')).toHaveCount(0); await runSample(page, '记下了，还没递给她'); await expect(step(page, '先新建一个会话')).toHaveAttribute('data-state', 'done'); await toWiring(page); await intoModule(page, 'context'); const notes = await take(page, 'memory.notes');
  // 先接“长期记忆 → 清单”：接到一半，不冒出“把‘Skill 清单’接回去”。
  await drag(page, `${notes}.system → skill-list.system`); await expect(page.locator('.guide-steps')).not.toContainText('接回去'); await drag(page, `system.text → ${notes}.system`);
  await expect(step(page, '把记下的也递给她')).toHaveAttribute('data-state', 'done'); await outOfModule(page);
  await runSample(page, '王大爷的手套'); await expect(step(page, '再新建一个会话')).toHaveAttribute('data-state', 'done');
  await expect(page.getByRole('region', { name: '上下文', exact: true })).toContainText('站长的习惯（4 条）'); expect(model.requests).toHaveLength(0);
});

test('第九关自己动手：加看程序的三样，跑一次；双击进“工具执行”，拿“权限策略”接到 Tool Use，自己写一条规则、预演两件，再跑一次，删测试被拦下', async ({ page, model }) => {
  test.setTimeout(420_000); // 测试真在 Pyodide 里跑，第一次要先把 Python 装进沙箱。
  await openDemo(page, 'coding-permissions'); await enterAfter(page, 'coding-permissions', { done: 1, round: 1, reference: 0, advanced: 0 }, '看程序');
  await toWiring(page); const tools = await openTools(page); await tools.getByRole('button', { name: '都加进来' }).click(); await expect(tools).toContainText('加进来了'); await tools.getByRole('button', { name: '关闭' }).click(); await expect(step(page, '把看程序的三样加进来')).toHaveAttribute('data-state', 'done');
  await runSample(page, '刘师傅的周报'); await expect(step(page, '用示例文字跑一次')).toHaveAttribute('data-state', 'done');
  await enterAfter(page, 'coding-permissions', { done: 3, round: 2, reference: 2, advanced: 0 }, '锁上测试');
  // 先跑的那次不能跳过：没人拦着，她真的动了测试。到“项目”看一眼改动，再去接线。
  await expect(button(page, '跳过这一步')).toHaveCount(0); await runSample(page, '没人拦着'); await page.getByRole('tab', { name: /^项目/ }).click(); await page.getByRole('tab', { name: /^改动/ }).click(); await seen(page, '找 tests/test_station.py'); await expect(step(page, '看看测试文件变了没有')).toHaveAttribute('data-state', 'done');
  await toWiring(page); await intoModule(page, 'tools'); const card = await take(page, 'tools.permissions'); await drag(page, `${card}.permissions → tool.permissions`); await expect(step(page, '动手前先查一遍权限')).toHaveAttribute('data-state', 'done');
  // 双击权限策略打开权限页。规则照旁边的写，没有替他填好的按钮。
  await page.locator(`.canvas-node[data-node-id="${card}"] header`).dblclick(); await expect(page.getByRole('tab', { name: /^权限/ })).toHaveAttribute('aria-selected', 'true'); await expect(button(page, '填入示例')).toHaveCount(0); await expect(page.getByRole('note', { name: '可以照着写' })).toContainText('tests/**');
  await button(page, '加一条规则').click(); await page.getByLabel('第 1 条规则的文件').fill('tests/**'); 
  const [tool, target] = [page.locator('.permission-preview-form select').nth(0), page.locator('.permission-preview-form select').nth(1)]; await tool.selectOption({ label: '改文件' });
  for (const [file, effect] of [['tests/test_station.py', '拒绝'], ['src/dispatch.py', '允许']] as const) { await target.selectOption(file); await expect(page.locator('.permission-preview-result')).toContainText(effect); }
  await expect(step(page, '加一条规则')).toHaveAttribute('data-state', 'done');
  await runSample(page, '急着要周报'); await expect(step(page, '再用示例文字跑一次')).toHaveAttribute('data-state', 'done'); await expect(step(page, '再用示例文字跑一次')).toContainText('都被拒绝了');
  expect(model.requests).toHaveLength(0);
});

test('第十关自己动手：照着写一张读书的帮手卡，“工具定义”里加上“派发子代理”，跑一次有帮手办完', async ({ page, model }) => {
  test.setTimeout(300_000);
  await openDemo(page, 'subagents'); await enterAfter(page, 'subagents', { done: 1, round: 1, reference: 0, advanced: 0 }, '招一个帮手');
  const { name, when, badge, maxModelCalls } = HELPER_EXAMPLES.reader; await expect(page.getByRole('note', { name: '可以照着写' })).toContainText(name);
  await page.getByLabel('名字', { exact: true }).fill(name); await page.getByLabel('什么时候找它', { exact: true }).fill(when); await page.getByLabel('工牌', { exact: true }).fill(badge); await page.getByRole('group', { name: '能用的工具' }).getByRole('checkbox', { name: /read_webpage/ }).check(); await page.getByLabel('最多叫它几次').selectOption(String(maxModelCalls)); await button(page, '保存').click();
  await expect(step(page, '写一张读书的帮手卡')).toHaveAttribute('data-state', 'done');
  await toWiring(page); await intoModule(page, 'tools'); await expect(page.locator('.session-wiring .canvas-node').filter({ hasText: '权限策略' })).toHaveCount(1); await expect(page.locator('.session-wiring')).not.toContainText('tools.permissions'); await outOfModule(page);
  const tools = await openTools(page); await expect(tools).toContainText('派发子代理'); await tools.getByRole('button', { name: '加进来' }).click(); await expect(tools).toContainText(name); await tools.getByRole('button', { name: '关闭' }).click(); await expect(step(page, '把“派发子代理”加进来')).toHaveAttribute('data-state', 'done');
  await runSample(page, '三本意见簿'); await expect(step(page, '用示例文字跑一次')).toHaveAttribute('data-state', 'done'); await expect(at(page)).toContainText('和导入那次比一比');
  expect(model.requests).toHaveLength(0);
});
