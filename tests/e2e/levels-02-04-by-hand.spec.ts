// 第二关连着走到第四关，全用鼠标自己动手，中间不刷新，一次“帮我做这一步”都不点。看两个模块收得成、带得过去，要接的口亮在看得见的地方。
// 在演示里做：模型的回复是预设好的，别的都是正式代码。按 1920×1080 看。
import type { Page } from '@playwright/test';
import { collect, seen } from './by-hand';
import { intoModule, outOfModule } from './session-page';
import { button, doneDialog, expect, takeDoneDialog, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
const said = (page: Page, text: string) => expect(page.locator('.guide-announce')).toContainText(text, { timeout: 60_000 });
const cards = (page: Page) => page.locator('.canvas-node[data-node-id]').evaluateAll(nodes => nodes.map(node => (node as HTMLElement).dataset.nodeId!));
const module = (page: Page, kind: string) => page.locator(`.canvas-module-card[data-module="${kind}"]`);
async function take(page: Page, kind: string) { const before = await cards(page); await page.locator(`[data-add="${kind}"]`).click(); await expect.poll(async () => (await cards(page)).length).toBe(before.length + 1); return (await cards(page)).find(id => !before.includes(id))!; }
/** 这一步亮着的两个口，用鼠标从输出拖到输入。 */
async function join(page: Page, step: string) {
  await said(page, step); const lit = page.locator('.canvas-port[data-hinted=true] [data-port]'); await expect(lit).toHaveCount(2); await page.waitForTimeout(400);
  const ports = await lit.evaluateAll(list => list.map(port => (port as HTMLElement).dataset.port!)), center = async (key: string) => { const box = (await page.locator(`[data-port="${key}"]`).boundingBox())!; return [box.x + box.width / 2, box.y + box.height / 2] as const; };
  const [x, y] = await center(ports.find(port => port.includes(':output:'))!), [u, v] = await center(ports.find(port => port.includes(':input:'))!);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move((x + u) / 2, (y + v) / 2, { steps: 6 }); await page.mouse.move(u, v, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
}
const cut = async (page: Page, step: string) => { await said(page, step); await page.locator('.canvas-cut-tag').click(); await page.keyboard.press('Delete'); };
const run = (page: Page) => button(page, '运行').click();
const close = async (page: Page) => { const details = page.getByRole('button', { name: '关闭组件详情' }); if (await details.count()) await details.click(); };
/** 双击一张卡，看要看的那一处。 */
async function look(page: Page, step: string, card: string, title: string, turn?: number) {
  await said(page, step); await page.locator(`.canvas-node[data-node-id^="${card}"] header`).dblclick(); if (turn) await page.locator('.detail-activations button').nth(turn - 1).click(); await seen(page, title);
  // 任务做完，完成页自己弹出来，右边那一栏跟着让开；没弹的才自己关。
  await page.waitForTimeout(500); if (!await doneDialog(page).count()) await close(page);
}
const next = async (page: Page, task: string, name: string) => { await said(page, `${task} 完成`); await (task === '导入' ? page.locator('.guide-rail') : doneDialog(page)).getByRole('button', { name, exact: true }).click(); };
/** 双击“系统提示”，照旁边给的写。 */
async function badge(page: Page, write: (old: string, given: string) => string) {
  await page.locator('.canvas-node[data-node-id^="system"] header').dblclick(); const field = page.locator('textarea[aria-label="系统提示"]'), given = (await page.locator('.coach-bubble').innerText()).match(/(?:照抄这句就行|照抄这段就行|用这句换掉原来的话)：([\s\S]*?)(?:\n您自己加过|\n复制)/)![1]!.trim();
  await field.fill(write(await field.inputValue(), given)); await close(page);
}
const finish = async (page: Page, level: string) => { await said(page, '收好信，结束这一关'); await button(page, '收好信').first().click(); await doneDialog(page).getByRole('button', { name: `进入${level}` }).click(); };

test('第二关到第四关自己动手：收成“上下文组装”，进第三关还收着，进去改工牌；第四关收成“工具执行”，进第五关两个都收着', async ({ page, model }) => {
  test.setTimeout(300_000); takeDoneDialog(page); await page.goto('/?demo=compose-messages'); await expect(page.locator('.canvas-node')).toHaveCount(3, { timeout: 60_000 }); await page.waitForTimeout(500);
  await said(page, '点“运行”，听听她怎么介绍自己'); await run(page); await said(page, '换下一封'); await button(page, '换下一封').click(); await said(page, '看她怎么答这一封'); await run(page); await look(page, '看看她这次收到了什么', 'call', '只有这一封信'); await next(page, '导入', '下一个任务：工牌');
  await take(page, 'system.prompt'); await take(page, 'messages.build'); await said(page, '在工牌上写她的名字'); await badge(page, (_old, given) => given); await join(page, '把工牌接到组装上'); await join(page, '把信接到组装上'); await cut(page, '删掉上一关那根直通的线'); await join(page, '把叠好的消息交给电话线');
  await said(page, '再点“运行”'); await run(page); await look(page, '看看她这次收到了什么', 'call', '这回是两条消息'); await next(page, '任务 1', '放进聊天记录，去下一个任务');
  await take(page, 'input.history'); await join(page, '把聊天记录接到组装上'); await said(page, '再点“运行”'); await run(page); await look(page, '看看她这次收到了什么', 'call', '这回有四条'); await next(page, '任务 2', '放进聊天记录，去下一个任务');
  await said(page, '先点“运行”'); await run(page); await seen(page, '她自己编的格式'); await button(page, '知道了').click(); await badge(page, (old, given) => `${old}\n${given}`); await said(page, '再点“运行”'); await run(page); await next(page, '任务 3', '下一个任务：换一位客人');

  // 收成模块，进去看看，再回来，跑一次。四样换成一张卡，外面只剩“消息列表”一个口。
  // 任务 3 刚双击过“系统提示”，进来时已经不选中了：四样都圈着，照提示点四下正好选齐。
  await said(page, '把备消息的四样收成一个模块');
  await expect(page.locator('.canvas-spot-tag')).toHaveCount(4);
  const pendingPicks = page.locator('.awaiting-pick .canvas-spot-tag');
  await expect(pendingPicks).toHaveCount(4);
  const pickColor = await pendingPicks.first().evaluate(el => getComputedStyle(el).backgroundColor);
  await expect(page.locator('.awaiting-pick .paper-ring').first()).toHaveCSS('stroke', pickColor);
  await page.locator('.canvas-node header').getByText('历史消息', { exact: true }).dblclick();
  await expect(page.locator('.canvas-spot-tag')).toHaveCount(4); await expect(button(page, '运行')).toBeDisabled(); await expect(button(page, '运行')).toHaveAttribute('title', '先做这一步：把备消息的四样收成一个模块'); await collect(page, 'context', ['系统提示', '历史消息', '本轮用户消息', '消息组装']);
  await expect(page.locator('.canvas-node')).toHaveCount(3); await expect(module(page, 'context').locator('.canvas-port')).toHaveCount(1); await said(page, '双击“上下文组装”，进去看看，再回来'); await intoModule(page, 'context'); await expect(page.locator('.canvas-module-back-tag')).toContainText('先回到上一层'); await outOfModule(page);
  await said(page, '点“运行”，回这封信'); await run(page); await finish(page, '第三关');

  // 第三关：还收着，圈着“双击进去”；进去圈工牌。
  await said(page, '进到“上下文组装”里，把工牌上登记单的格式要求删掉'); await expect(module(page, 'context')).toContainText('4 样'); await expect(page.locator('.canvas-spot-tag')).toHaveText('双击进去'); await expect(page.locator('.canvas-spot-tag')).not.toHaveCSS('background-color', pickColor); await intoModule(page, 'context'); await expect(page.locator('.canvas-spot-tag')).toHaveText('双击这里，打开设置'); await badge(page, (_old, given) => given);
  await said(page, '点“运行”，听听她怎么答'); await outOfModule(page); await run(page); await look(page, '看看她这次收到了什么', 'call', '没有《寄信须知》的原文'); await next(page, '导入', '下一个任务：给她工具目录');
  await take(page, 'tools.define'); await said(page, '填好工具目录'); await page.locator('.canvas-node[data-node-id^="tools-define"] header').dblclick(); await page.getByRole('button', { name: /^编辑工具定义/ }).click(); const form = page.locator('.task-settings-dialog');
  await form.getByRole('textbox', { name: '工具用途' }).fill('读取一个公开网页，返回网页的标题和正文。'); await form.getByRole('combobox', { name: '网址参数的类型' }).selectOption('string'); await form.getByRole('checkbox').check(); await form.getByRole('textbox', { name: '网址参数说明' }).fill('从客人的信里取完整的网址。'); await form.getByRole('button', { name: '确认工具定义' }).click(); await expect(form).toHaveCount(0); await close(page);
  await join(page, '把工具目录交给电话线'); await said(page, '让她能说要用工具'); await page.locator('.canvas-node[data-node-id="call"] header').dblclick(); await page.locator('[data-coach="toolCalls"] input').check(); await close(page); await next(page, '任务 1', '下一个任务：她说要用工具');
  await run(page); await look(page, '看看她要用哪个工具', 'call', '她提出的工具请求'); await next(page, '任务 2', '下一个任务：让工具去取');
  const toolCard = await take(page, 'tools.execute'); await join(page, '把工具请求交给 Tool Use'); await cut(page, '删掉回答连到出口的线'); await join(page, '把取回的资料放到出口'); await said(page, '点“运行”'); await run(page); await look(page, '看看取回了什么', 'tools-execute', '取回来的原文'); await next(page, '任务 3', '下一个任务：先后由您定');
  await expect(page.locator('dialog.concept-card[open]')).toContainText('数据线和执行线'); await button(page, '知道了').click(); await join(page, '接执行线：LLM Call 做完'); await join(page, '再接一根：Tool Use 做完'); await said(page, '点“运行”');
  // 画布头一回乱起来：气泡指着“整理”，在工具条上面，不盖住哪个按钮，每张卡也都还看得到大半。点了自己收。
  const tidy = page.locator('.coach-bubble'), frame = async (name: string) => (await page.locator(name).boundingBox())!; await expect(tidy.locator('h4')).toHaveText('线绕在一起了？'); await expect(page.locator('.canvas-arrange')).toHaveAttribute('data-coached', ''); await expect(button(page, '运行')).toBeEnabled();
  const bubble = await frame('.coach-bubble'); expect(bubble.y + bubble.height).toBeLessThan((await frame('.canvas-toolbar')).y); expect(await page.locator('.canvas-node').evaluateAll(nodes => nodes.filter(node => { const box = node.getBoundingClientRect(); return !node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); }).length)).toBe(0);
  await button(page, '整理布局').click(); await expect(tidy).toHaveCount(0); await run(page); await finish(page, '第四关');

  // 第四关：先试跑直线，最后再从收着的“上下文组装”接到循环历史。
  await said(page, '点“运行”，听听她怎么答'); await expect(module(page, 'context')).toContainText('4 样'); await run(page); await said(page, '找另一份资料写在哪'); await page.locator('.letter-results .fetched-page-more').click(); await seen(page, '找另一份资料写在哪'); await look(page, '看看她被叫了几次', 'call', '她只被叫了一次'); await next(page, '导入', '下一个任务：看完再回');
  await take(page, 'round.context'); const requestUpdate = await take(page, 'round.append');
  for (const step of ['让第一张“更新”收到她的原话', '让她说完就记', '记完请求，再去取资料']) await join(page, step);
  const resultUpdate = await take(page, 'round.append');
  for (const step of ['让第二张“更新”收到资料', '取到资料就记下来', '记完资料，先照旧送到出口']) await join(page, step);
  await said(page, '点“运行”，试试这条直线'); await run(page); await said(page, '看看记下了什么'); await seen(page, '记下了，她读过了吗？');
  const decision = await take(page, 'branch.tools'); await join(page, '让判断看她有没有工具请求'); await join(page, '记完她的话，先判断'); await join(page, '有请求才去取资料');
  await cut(page, '删掉资料直通出口的线'); await join(page, '把她的回信放到出口'); await join(page, '无请求才送出回信');
  const historyCard = await take(page, 'history.loop'); await said(page, '先放进原来的消息'); await expect(page.locator('.guide-steps li[aria-current=step]')).toContainText('“上下文组装”的“消息列表”'); await expect(module(page, 'context').locator('.canvas-port')).toHaveAttribute('data-hinted', 'true');
  for (const step of ['先放进原来的消息', '让循环历史把消息递给她', '每次备好消息就叫她', '把刚才记下的内容接在后面', '记完资料，转回去再读']) await join(page, step);
  await said(page, '点“运行”，看她的回信');
  // 两张同名卡按实际拿取、接线的身份核对。整理后照常运行同一封信。
  await button(page, '整理布局').click();
  const arranged = () => page.locator('.react-flow__node').evaluateAll(nodes => Object.fromEntries(nodes.map(node => {
    const { x, y, right, bottom } = node.getBoundingClientRect();
    return [(node as HTMLElement).dataset.id!, { x, y, right, bottom }];
  })));
  await expect.poll(async () => {
    const boxes = await arranged(), chain = ['module-context', historyCard, 'call', requestUpdate, decision, toolCard, resultUpdate];
    return chain.slice(1).every((id, i) => boxes[chain[i]!]!.right < boxes[id]!.x);
  }).toBe(true);
  const boxes = await arranged();
  expect(boxes[toolCard]!.bottom).toBeLessThan(boxes.output!.y);
  expect(boxes[toolCard]!.x).toBeCloseTo(boxes.output!.x, 0);
  await run(page); await look(page, '看看她第二次看到了什么', 'call', '后面多了两条', 2); await next(page, '任务 1', '下一个任务：查完再查'); await run(page); await look(page, '看看第二次请求的网址是哪来的', 'call', '第二次请求的网址', 2); await next(page, '任务 2', '下一个任务：顺着查到底');
  // 两张“更新本轮上下文”，要选的那张圈着。
  await said(page, '把 Tool Use 和它后面那张收成一个模块'); const spots = page.locator('.react-flow__node:has(.canvas-spot-tag)'); await expect(spots).toHaveCount(2);
  await expect(spots.locator('.component-assembly.assembly-act').first()).toHaveCSS('border-top-color', pickColor);
  for (const id of await spots.evaluateAll(list => list.map(node => (node as HTMLElement).dataset.id!))) await page.locator(`.canvas-node[data-node-id="${id}"] header`).click({ modifiers: ['Shift'] });
  await expect(page.locator('.canvas-module-collect .canvas-spot-tag')).toHaveText('点这里'); await page.locator('.canvas-module-collect').click(); await expect(module(page, 'tools')).toContainText('2 样'); await said(page, '点“运行”，和导入那次比一比'); await run(page); await finish(page, '第五关');
  await page.getByRole('tab', { name: /^接线/ }).click(); await expect(page.locator('.session-wiring .canvas-module-card')).toHaveCount(2, { timeout: 60_000 }); expect(model.requests).toHaveLength(0);
});
