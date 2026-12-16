// 第五关的学习流程：五轮接线和运行、A/B 交付、刷新页面、两个标签页。模型的回复是假的，别的都是正式代码。
import type { Page } from '@playwright/test';
import { DraftSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import type { CompletionSnapshot, SessionInput } from '@agent-learning/contracts';
import { sessionRoundReference, sessionRoundScope } from '../../packages/levels/src';
import type { SessionRound } from '../../packages/levels/src';
import { REFERENCE_LABELS } from '../../apps/web/src/levels/session/level-05/copy';
import { button, expect, fillConnection, openCourse, openLevel, passCanvasLevels, stored, test } from './support';

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
const draft = async (page: Page) => DraftSchema.parse((await stored<{ levelId: string }>(page, 'drafts')).find(item => item.levelId === 'session-control'));
const running = (page: Page) => button(page, '停止当前工作区任务');

async function openSession(page: Page) {
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '会话与运行控制', 'session-control');
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
}
/** 每个模型组件都填上 key。刷新以后 key 不在了，要重新填。 */
async function connectModels(page: Page) {
  await tab(page, '接线');
  for (const entry of await page.locator('[data-configure-model]').all()) { await entry.click(); await fillConnection(page); await button(page, '回到接线').click(); }
}
async function create(page: Page, name: string, topic: string) {
  await button(page, '新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建会话' });
  await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic);
  await dialog.getByRole('button', { name: '确定', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(page.locator('.session-main h3').first()).toHaveText(name);
}
async function select(page: Page, name: string) { await tab(page, '会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
async function useExample(page: Page, kind: '当前任务' | '补充' | '下一任务') {
  await button(page, `使用示例文字：${kind}`).click(); await page.getByRole('dialog', { name: '示例文字' }).getByRole('button', { name: '填入输入框', exact: true }).click();
}
/** 只用键盘，把这一轮缺的线一条条接上。 */
async function wireRound(page: Page, round: SessionRound) {
  await tab(page, '接线');
  const current = (await draft(page)).solution, solved = sessionRoundReference(SolutionSpecSchema.parse(current), round), scope = sessionRoundScope(solved, round);
  const panel = page.locator('.session-kernel:visible').last();
  const wire = async (from: string, to: string, reference = false) => {
    const source = reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true }), target = panel.getByRole('button', { name: to, exact: true });
    await expect(source).toBeEnabled(); await source.focus(); await page.keyboard.press('Enter'); await expect(source).toHaveAttribute('aria-pressed', 'true');
    await expect(target).toBeEnabled(); await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  };
  const before = current.agents[0]!.flow;
  for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
    if (JSON.stringify(before.nodes.find(item => item.id === node.id)?.inputs[port]) === JSON.stringify(value)) continue;
    if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`);
    else { const ref = scope.references.find(item => JSON.stringify(item.ref) === JSON.stringify(value))!; await wire(REFERENCE_LABELS[ref.id] ?? ref.label, `${node.id} input ${port}`, true); }
  }
  for (const edge of solved.agents[0]!.flow.edges) if (!before.edges.some(item => item.from === edge.from && item.exit === edge.exit && item.to === edge.to)) await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  await expect.poll(async () => (await draft(page)).solution).toEqual(solved);
}
/** 直接换成第 5 轮的参考接线。接线本身由第一个用例覆盖，这里只要一个能排队的方案。 */
async function jumpToLastRound(page: Page) {
  const value = await draft(page); value.solution = sessionRoundReference(SolutionSpecSchema.parse(value.solution), 5); value.editorState.fieldValues.sessionRound = 5;
  await page.evaluate(text => new Promise<void>(resolve => { const open = indexedDB.open('agent-learning-workspace-v2'); open.onsuccess = () => { const db = open.result, tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(JSON.parse(text)); tx.oncomplete = () => { db.close(); resolve(); }; }; }), JSON.stringify(value));
  await page.reload(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
}
const finished = async (page: Page) => { await expect(running(page)).toHaveCount(0, { timeout: 60_000 }); await expect(page.locator('.session-status')).toContainText(/空闲|运行完成/); };

test('五轮都自己接线、运行，A、B 两份作品通过检查；改坏 A 就不通过，重做就通过', async ({ page, model }) => {
  test.setTimeout(400_000);
  await openSession(page); await connectModels(page); await tab(page, '会话');
  for (const [name, topic] of [['A 算术学习', 'arithmetic'], ['B 条件分支学习', 'conditionals']] as const) { await create(page, name, topic); await useExample(page, '当前任务'); await button(page, '保存输入，先不运行').click(); }
  const before = model.requests.length;
  for (const round of [2, 3, 4, 5] as const) {
    await tab(page, '课程'); await button(page, `进入第 ${round} 轮`).click(); await wireRound(page, round);
    for (const name of ['A 算术学习', 'B 条件分支学习']) {
      await select(page, name);
      if (!await page.getByRole('textbox', { name: '当前任务文本' }).inputValue()) await useExample(page, '当前任务');
      if (round === 4) await useExample(page, '补充');
      if (round === 5) await useExample(page, '下一任务');
      if (round >= 4) await page.getByRole('checkbox', { name: /自动帮我发送/ }).setChecked(round === 4);
      if (round >= 4) model.hold();
      const count = model.requests.length;
      await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBeGreaterThan(count);
      // 第 4 轮自动发补充，第 5 轮手动排队下一任务。都在第一次模型调用还没回复的时候。
      if (round === 4) await expect(page.locator('.session-pending').filter({ hasText: '自动发送' }).last()).toContainText('等着处理');
      if (round === 5) { await button(page, '加入下一任务').click(); await expect(page.locator('.session-pending').last()).toBeVisible(); }
      model.release(); await finished(page);
      // 第 3 轮载入了第 2 轮存下的对话：上下文页里看得到是第 2 次运行，带着之前的对话。
      if (round === 3) { const context = page.getByRole('region', { name: '上下文', exact: true }); await expect(context).toContainText('第 2 次运行'); await expect(context).toContainText('之前的对话约'); }
    }
  }
  expect(model.requests.length).toBeGreaterThan(before); expect(model.requests.every(item => item.url === 'https://api.deepseek.com/chat/completions')).toBe(true);

  const deliver = async () => { await tab(page, '作品与评测'); await button(page, '选择作品并评测').click(); await page.getByRole('dialog', { name: '选择作品并评测' }).getByRole('button', { name: '开始评测' }).click(); };
  const calls = model.requests.length; await deliver();
  await expect(page.getByRole('heading', { name: '两份作品都通过了' })).toBeVisible(); expect(model.requests).toHaveLength(calls);
  const completion = (await stored<CompletionSnapshot>(page, 'completionSnapshots')).find(item => item.levelId === 'session-control');
  expect(completion?.evaluationSnapshot.sessionSubmission?.works.map(work => work.runs.length)).toEqual([2, 2]);

  for (const broken of [true, false]) {
    await select(page, 'A 算术学习'); // 坏的那次：资料照常读，读完以后练习卷交的不是 JSON。
    model.answer = broken ? request => request.messages.at(-1)?.role === 'tool' ? { text: '这不是 JSON' } : undefined : undefined;
    await useExample(page, '当前任务'); await useExample(page, '下一任务'); model.hold(); const count = model.requests.length;
    await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBeGreaterThan(count);
    await button(page, '加入下一任务').click(); await expect(page.locator('.session-pending').filter({ hasText: '下一任务' }).last()).toBeVisible(); model.release(); await finished(page);
    await deliver(); await expect(page.getByRole('heading', { name: broken ? '还没通过' : '两份作品都通过了', exact: true })).toBeVisible();
  }
});

test('刷新就是结束：那次运行记为中断、不重发，排队的任务暂停，手动继续后能跑完', async ({ page, model }) => {
  await openSession(page); await jumpToLastRound(page); await connectModels(page); await tab(page, '会话'); await create(page, 'A 算术', 'arithmetic'); await useExample(page, '当前任务');
  model.hold(); const count = model.requests.length;
  await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBe(count + 1);
  await page.getByRole('textbox', { name: '后续任务文本' }).fill('刷新以后要手动继续的任务'); await button(page, '加入下一任务').click(); await expect(page.locator('.session-pending').filter({ hasText: '刷新以后要手动继续的任务' })).toBeVisible();
  // 有运行在进行时离开页面，浏览器先问一句。
  const asked = page.waitForEvent('dialog').then(async dialog => { expect(dialog.type()).toBe('beforeunload'); await dialog.accept(); });
  await Promise.all([asked, page.reload()]); model.release();
  await expect(page.locator('.session-status')).toContainText(/空闲|运行中断/); await expect(running(page)).toHaveCount(0); await expect(page.getByText('连接代次')).toHaveCount(0);
  await tab(page, '会话'); await select(page, 'A 算术');
  const queued = page.locator('.session-pending').filter({ hasText: '刷新以后要手动继续的任务' }); await expect(queued).toContainText('已暂停，要你手动继续');
  const runs = await stored<{ response: { state: { status: string } } }>(page, 'sessionRuns'); expect(runs.map(item => item.response.state.status)).toEqual(['interrupted']);
  expect(model.requests).toHaveLength(count + 1); // 没有重发
  await connectModels(page); await select(page, 'A 算术');
  await queued.getByRole('button', { name: '查看并继续运行' }).click(); await page.getByRole('dialog', { name: '继续运行' }).getByRole('button', { name: '开始运行', exact: true }).click();
  await expect.poll(() => model.requests.length).toBeGreaterThan(count + 1); await finished(page);
  expect((await stored<SessionInput>(page, 'sessionInputs')).find(item => item.text === '刷新以后要手动继续的任务')?.state).toBe('consumed');
});

test('两个标签页：一个在运行时另一个只能等，运行的那个关掉以后另一个接手', async ({ page, context, model }) => {
  await openSession(page); await jumpToLastRound(page); await connectModels(page); await tab(page, '会话'); await create(page, 'A 算术', 'arithmetic'); await useExample(page, '当前任务');
  model.hold(); const count = model.requests.length;
  await button(page, '开始运行').click(); await expect.poll(() => model.requests.length).toBe(count + 1);
  const other = await context.newPage(); await other.goto('/');
  await expect(other.getByText('另一个标签页正在运行第五关的任务')).toBeVisible();
  await tab(other, '会话'); await expect(button(other, '新建会话')).toBeDisabled(); await expect(running(other)).toBeDisabled(); await expect(button(other, '开始运行')).toBeDisabled();
  await page.close({ runBeforeUnload: false }); model.release();
  await expect(other.getByText('另一个标签页正在运行第五关的任务')).toHaveCount(0); await expect(button(other, '新建会话')).toBeEnabled();
  const runs = await stored<{ response: { state: { status: string } } }>(other, 'sessionRuns'); expect(runs.map(item => item.response.state.status)).toEqual(['interrupted']);
  expect(model.requests).toHaveLength(count + 1);
});
