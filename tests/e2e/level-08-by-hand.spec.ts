// 第八关从头自己动手走到通关，不点“帮我做这一步”。在演示里做：模型的回复是预设好的，别的都是正式代码。
// 接线那一步：进到“上下文组装”里拿“长期记忆”，先删掉清单到消息组装那根，再接两根。
import { drag, guide, nextTask, openDemo, openTools, runSample, seen, step, take, toWiring } from './by-hand';
import { cutWire, finishLevel, now, openCompare } from './level-by-hand';
import { deliver, intoModule, outOfModule } from './session-page';
import { expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

test('第八关从头自己动手走到通关：进“上下文组装”拿“长期记忆”，插在清单和消息组装中间', async ({ page, model }) => {
  test.setTimeout(300_000);
  await openDemo(page, 'long-term-memory'); await runSample(page, '说习惯'); await runSample(page, '王大爷的手套'); await openCompare(page); await nextTask(page, '记下来');
  const add = async (name: string) => { await toWiring(page); const tools = await openTools(page), put = tools.getByRole('button', { name }); /* 一打开就整颗看得见，不用往下滚 */ await expect(put).toBeInViewport({ ratio: 1 }); await put.click(); await expect(tools).toContainText('加进来了'); await tools.getByRole('button', { name: '关闭' }).click(); }, memory = async (title: string) => { await page.getByRole('tab', { name: /^记忆/ }).click(); await seen(page, title); };
  await add('加进来'); await runSample(page, '再说一遍习惯'); await memory('这条是从哪句话记下来的'); await nextTask(page, '先念一遍');
  await runSample(page, '先试一次王大爷'); await expect(now(page)).toContainText('进到“上下文组装”里改。'); await toWiring(page); await intoModule(page, 'context'); const notes = await take(page, 'memory.notes'); const grey = guide(page).locator('.session-guide-seen'); await expect(grey).toContainText('第 1 步那次');
  await cutWire(page, 'data/skill-list:system/compose:system'); await expect(now(page)).toContainText('把记下的也递给她'); await drag(page, `skill-list.system → ${notes}.system`); await drag(page, `${notes}.system → compose.system`); await expect(step(page, '把记下的也递给她')).toHaveAttribute('data-state', 'done');
  await outOfModule(page); await expect(page.locator('.canvas-module-card[data-module="context"]')).toContainText('7 样'); await runSample(page, '再回王大爷'); await expect(page.getByRole('region', { name: '上下文', exact: true })).toContainText('站长的习惯（4 条）'); await expect(grey).toHaveCount(0); await openCompare(page); await nextTask(page, '改主意');
  await add('都加进来'); await runSample(page, '改两条'); await expect(page.locator('.session-talk')).toContainText('划掉了 m4，就是您说的“钱的那条不用了”'); await memory('划掉的还留着'); await nextTask(page, '交付回信');
  await runSample(page, '李阿姨的伞'); await openCompare(page); await deliver(page); await finishLevel(page); await expect(guide(page)).toContainText('这一关通关了'); expect(model.requests).toHaveLength(0);
});
