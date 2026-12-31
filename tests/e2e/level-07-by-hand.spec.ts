// 第七关从头自己动手走到通关，不点“帮我做这一步”。在演示里做：模型的回复是预设好的，别的都是正式代码。
// 接线那一步走最绕的一条：在外面拿了“Skill 清单”，照提示收进“上下文组装”，进到里面先删掉原来那根线，再接两根。外面一根线都不动。
import { drag, guide, nextTask, openDemo, openTools, runSample, seen, step, take, toWiring } from './by-hand';
import { cutWire, finishLevel, now, openCompare } from './level-by-hand';
import { deliver, intoModule, outOfModule } from './session-page';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

test('第七关从头自己动手走到通关：外面拿的收进“上下文组装”，删掉原来那根线，换成两根', async ({ page, model }) => {
  test.setTimeout(300_000);
  await openDemo(page, 'skills-resources'); await runSample(page, '糖糖的告示'); await seen(page, '她这次收到的全在这里'); await nextTask(page, '只念目录');
  for (let i = 0; i < 2; i++) await button(page, '加入可用列表').first().click(); await expect(now(page)).toContainText('进到“上下文组装”里，找到系统提示和消息组装。拿一张“Skill 清单”，放在空的地方，接在它俩中间。');
  await toWiring(page); const wires = page.locator('.session-wiring .react-flow__edge'), outside = await wires.count(), list = await take(page, 'skills.list'); await button(page, '把“Skill 清单”收进“上下文组装”').click(); await expect(page.locator(`.canvas-node[data-node-id="${list}"]`)).toHaveCount(0);
  await intoModule(page, 'context'); await cutWire(page, 'data/system:text/compose:system'); await expect(now(page)).toContainText('把目录递给她'); await drag(page, `system.text → ${list}.system`); await drag(page, `${list}.system → compose.system`); await expect(step(page, '把目录递给她')).toHaveAttribute('data-state', 'done');
  await outOfModule(page); await expect(page.locator('.canvas-module-card[data-module="context"]')).toContainText('6 样'); await expect(wires).toHaveCount(outside);
  await runSample(page, '有哪些手册');
  const clue = page.locator('.coach-bubble');
  await expect(clue).toContainText('写告示的具体步骤也在里面吗？');
  await expect(clue).not.toContainText('没有正文');
  await seen(page, '清单里写了什么'); await nextTask(page, '要正文');
  await toWiring(page); const tools = await openTools(page);
  await expect(tools).toContainText('读手册的工具已经有了');
  await expect(tools.getByRole('textbox', { name: '名称' })).toHaveValue('');
  await tools.getByRole('textbox', { name: '名称' }).fill('readskill'); await expect(tools).toContainText('名称要写 read_skill'); await tools.getByRole('textbox', { name: '名称' }).fill('read_skill'); await tools.getByRole('textbox', { name: '用途' }).fill('按名称读一份 Skill 的正文，名称看清单。'); await tools.getByRole('button', { name: '加进来' }).click(); await expect(tools).toContainText('加进来了'); await tools.getByRole('button', { name: '关闭' }).click();
  // 接着问目录的那次写告示，最后对照时左边会多出一封信。
  await page.getByRole('tab', { name: /^会话/ }).click();
  await expect(page.locator('.session-talk-head h3')).toHaveText('有哪些手册');
  await button(page, '示例文字：当前任务').click();
  await expect(page.locator('.session-status')).toContainText('方案已保存');
  await button(page, '开始运行').click();
  await expect(now(page)).toContainText('翻到头一次，再一次一次往后看');
  // 翻一下，正文那行还在，气泡接着叫往回翻；翻到没有正文的那次，才有“看完了”。
  const body = page.locator('.context-parts details[data-part="skillBody"]'), bubble = page.locator('.coach-bubble'), over = bubble.getByRole('button', { name: '看完了' });
  await expect(bubble).toContainText('点“上一次”，翻到头一次。'); await button(page, '上一次').click(); await expect(page.locator('.context-position')).toContainText('第 2 次调用'); await expect(body).toHaveCount(1); await expect(over).toHaveCount(0);
  await body.locator('summary').click();
  const manual = body.locator('pre');
  // details 展开前也能读到 textContent。等页面真正显示了分行正文，再拿它和原文逐字对照。
  await expect(manual).toContainText('写告示', { useInnerText: true });
  const text = await manual.innerText(); expect(text).toContain('\n');
  await body.getByRole('button', { name: '看原始 JSON' }).click();
  expect(JSON.parse(await manual.innerText())).toEqual({ skill: 'notice-card', body: text });
  await body.getByRole('button', { name: '看分行正文' }).click(); expect(await manual.innerText()).toBe(text);
  await button(page, '上一次').click(); await expect(body).toHaveCount(0); await expect(bubble).toContainText('点“下一次”往后看。'); await seen(page, '找“Skill 正文”那一行'); await openCompare(page); await nextTask(page, '交问答');
  await runSample(page, '周老师的问答');
  // “只有左边有”不是出错，不用红的。
  await now(page).getByRole('button', { name: '对照', exact: true }).click(); const compare = page.locator('dialog.session-dialog[open]'), left = compare.locator('.compare-row[data-kind=left] .compare-card').first(), colour = (name: string) => page.evaluate(token => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = `var(${token})`; const found = getComputedStyle(probe).color; probe.remove(); return found; }, name);
  await expect(left).toContainText('你现在有哪些 Skill');
  const pairs = compare.locator('.compare-row[data-kind=both]');
  await expect(pairs.locator('.compare-card[data-kind=user]')).toHaveText([/奶茶店的糖糖/, /周老师/]);
  const reads = pairs.filter({ hasText: '读了手册' });
  await expect(reads).toHaveCount(1);
  await expect(reads.locator('.compare-card[data-kind=tool]')).toHaveText([/notice-card/, /faq-card/]);
  await expect(left).toContainText('只有左边有'); await expect(left).not.toHaveCSS('background-color', await colour('--danger-soft')); await expect(left.locator('header small')).not.toHaveCSS('color', await colour('--danger-ink')); await compare.getByRole('button', { name: '关闭' }).click(); await expect(compare).toHaveCount(0);
  await deliver(page); await finishLevel(page); await expect(guide(page)).toContainText('这一关通关了'); expect(model.requests).toHaveLength(0);
});
