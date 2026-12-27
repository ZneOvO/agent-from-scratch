// 第五关和模块有关的几步，用鼠标自己走一遍，不点“帮我做这一步”（docs/plans/learner-experience/modules-tasks.md 第五节“第五关”）。
// 从任务 5 走起，前面几个任务的线都没接：引导一步一步叫他接回去，正好把“工具执行”“上下文组装”和外面都走到，最后收成“答复处理”。
// 在演示里做：模型的回复是预设好的，别的都是正式代码。按 1920×1080 看。
import type { Page } from '@playwright/test';
import { at, drag, enterAfter, guide, step, take, toWiring } from './by-hand';
import { create, intoModule, outOfModule, select } from './session-page';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
const LEVEL = 'session-control', canvas = (page: Page) => page.locator('.teaching-canvas:visible'), face = (page: Page, kind: string) => canvas(page).locator(`.canvas-module-card[data-module="${kind}"]`);
/** 里面的输入块、输出块写成“输入.X”“输出.X”。摆开了再接，鼠标才够得着每个口。 */
const wires = async (page: Page, inside: string, ...all: string[]) => { await button(page, '整理布局').click(); await page.waitForTimeout(400); for (const wire of all) await drag(page, wire.replace(/输[入出]\.(\w+)/gu, `module-${inside}:$1.$1`)); };
/** 在 A 上用示例文字跑一次，不等跑完。 */
const runA = async (page: Page) => { await select(page, 'A'); await button(page, '示例文字：当前任务').click(); await page.waitForTimeout(600); await expect(page.locator('.session-status')).toContainText('方案已保存'); await button(page, '开始运行').click(); };
const hint = (page: Page) => guide(page).locator('.guide-steps > li[data-state=now]');

test('第五关自己动手：“保存会话”拿在了外面，收进去接着接；里外都接好，把回信以后的四样收成“答复处理”，跑一次打上勾', async ({ page, model }) => {
  test.setTimeout(240_000);
  // 第五关的演示不弹开场，不能用 openDemo 等“跳过”。
  await page.goto(`/?demo=${LEVEL}`); await expect(at(page).last()).toContainText('任务 1', { timeout: 60_000 }); await enterAfter(page, LEVEL, { done: 4, round: 4, reference: 0, advanced: 4 }, '再排一件');
  for (const [name, topic] of [['A', 'mailing'], ['B', 'timetable']] as const) await create(page, name, topic); await toWiring(page); await expect(at(page)).toContainText('把“保存会话”接回去'); await expect(hint(page)).toContainText('前一处在“工具执行”里，后一处在外面。');
  // 拿在了外面：卡上挂着“收进‘工具执行’”，点一下就进去了。
  const save = await take(page, 'session.save'); await canvas(page).locator('.canvas-join[data-asked=true]').click(); await expect(face(page, 'tools')).toContainText('3 样'); await intoModule(page, 'tools');
  const read = await take(page, 'session.readSupplements'), more = await take(page, 'round.append');
  await wires(page, 'tools', `got.next → ${save}.enter`, `输入.response → ${save}.response`, `tool.results → ${save}.results`, `${save}.next → ${read}.enter`, `${read}.take → ${more}.enter`, `${read}.supplements → ${more}.content`, `${read}.empty → 输出.again`, `${more}.next → 输出.again`);
  await expect(page.locator('.canvas-module-bar:visible')).toContainText('“工具执行”的“原始响应”，外面还没接。'); await outOfModule(page); await expect(face(page, 'tools')).toContainText('“原始响应”外面还没接'); await drag(page, 'call.response → module-tools.response'); await expect(face(page, 'tools')).not.toContainText('还没接');
  const answer = await take(page, 'session.save'); await wires(page, '', `predicate.false → ${answer}.enter`, `call.response → ${answer}.response`, `${answer}.next → output.enter`);
  await expect(at(page)).toContainText('把“载入会话”接回去'); await expect(hint(page)).toContainText('进到“上下文组装”里接。'); await intoModule(page, 'context'); const load = await take(page, 'session.load'); await wires(page, 'context', `${load}.history → compose.history`);
  await expect(at(page)).toContainText('把“读取补充”接回去'); await outOfModule(page); const look = await take(page, 'session.readSupplements'), add = await take(page, 'round.append');
  await wires(page, '', `${answer}.next → ${look}.enter`, `${look}.take → ${add}.enter`, `${look}.supplements → ${add}.content`, `${add}.next → history.repeat`, `${look}.empty → output.enter`);
  // 断了的都接回去了，轮到这个任务自己的：先跑一次，组件箱里才有“检查下一任务”。
  await expect(at(page)).toContainText('先在 A 上跑一次练习卷'); await runA(page); await expect(step(page, '先在 A 上跑一次练习卷')).toHaveAttribute('data-state', 'done', { timeout: 60_000 });
  // 演示里自测卷替他排上了，没人看：先撤回，再接线。
  await expect(at(page)).toContainText('把还在排队的自测卷撤回'); await button(page, '撤回').first().click(); await expect(step(page, '把还在排队的自测卷撤回')).toHaveAttribute('data-state', 'done'); await toWiring(page); const next = await take(page, 'session.nextTask');
  await wires(page, '', `${look}.empty → ${next}.enter`, `call.response → ${next}.response`, `${next}.task → output.enter`, `${next}.empty → output.enter`);

  // 收成“答复处理”：圈着的四样按住 Shift 点，点中一个少一个；点齐了，牌子挂到“收成模块”上。
  await expect(at(page)).toContainText('把回信以后的几样收成一个模块'); await button(page, '整理布局').click(); await page.waitForTimeout(400); await canvas(page).locator('.react-flow__pane').click({ position: { x: 700, y: 20 } });
  const ringed = canvas(page).locator('.canvas-spot-tag').filter({ hasText: '按住 Shift 点它' }); await expect(ringed).toHaveCount(4);
  for (const [index, id] of [answer, look, add].entries()) await canvas(page).locator(`.canvas-node[data-node-id="${id}"] header`).click(index ? { modifiers: ['Shift'] } : {}); await expect(ringed).toHaveCount(1);
  const collect = page.locator('.canvas-module-collect:visible'), notice = canvas(page).locator('.canvas-notice'); await collect.click(); await expect(notice).toContainText('还差“检查下一任务”：它看后面还有没有排队的，也是这件事。'); await expect(face(page, 'answer')).toHaveCount(0);
  await canvas(page).locator(`.canvas-node[data-node-id="${next}"] header`).click({ modifiers: ['Shift'] }); await expect(ringed).toHaveCount(0); await collect.click(); await expect(notice).toContainText('已收成“答复处理”，里面有 4 样'); await expect(face(page, 'answer')).toContainText('4 样'); await expect(face(page, 'answer')).not.toContainText('还没');
  await expect(step(page, '把回信以后的几样收成一个模块')).toHaveAttribute('data-state', 'done');

  await runA(page); await expect(step(page, '再在 A 上跑一次练习卷')).toHaveAttribute('data-state', 'done', { timeout: 120_000 }); expect(model.requests).toHaveLength(0);
});

test('新建会话、改名：窗口一打开就能打字，按回车就算“确定”（第八轮走查第 3 条）', async ({ page }) => {
  await page.goto(`/?demo=${LEVEL}`); await expect(at(page).last()).toContainText('任务 1', { timeout: 60_000 }); const title = page.locator('.session-talk-head h3'), names = page.getByRole('navigation', { name: '会话名单' });
  await button(page, '新建会话').click(); await expect(page.getByRole('dialog', { name: '新建会话' }).getByLabel('会话名称')).toBeFocused(); await page.keyboard.type('A 周老师'); await page.keyboard.press('Enter');
  await expect(page.locator('dialog[open]')).toHaveCount(0); await expect(title).toHaveText('A 周老师'); await expect(names.getByRole('button', { name: /^A 周老师/ })).toHaveCount(1);
  // 字已经在框里了，引导不再叫他点“示例文字”。
  await expect(hint(page)).toContainText('字已经填好了，直接点“先存着，不运行”。');
  // 改名接着原来的字往后写。
  await button(page, '改名').click(); await expect(page.getByRole('dialog', { name: '会话改名' }).getByLabel('会话名称')).toBeFocused(); await page.keyboard.type('的信'); await page.keyboard.press('Enter'); await expect(title).toHaveText('A 周老师的信');
});
