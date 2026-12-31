// @vitest-environment jsdom
// 第九关在整张页面上自己动手，从头走到通关（docs/plans/learner-experience/modules-tasks.md 第五节“第九关任务 4、5：换走法”、第六节“怎么算做完”）：
// 从第八关的完成页点进来，不刷新；进第九关以后一步也不点“帮我做这一步”。她来问的时候故意点错“允许”和“拒绝”，看走不走得回来。
// 第二条：真的模型不一定照 README 做，她一次都没去动派件记录，引导也有话接着，照样走完这个任务。
// 测试沙箱换成假的（见 fake-sandbox），回复是演示里预设好的，权限真判，别的和学习者看到的一样。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ReplayReply, ReplayRequest } from '../../../packages/integrations/src/replay';
import { press } from './demo-walk';
import { fakeDispatchTests } from './fake-sandbox';
import { announce, back, card, enter, find, open, page, read, step, take, through, wire } from './modules-walk';

vi.mock('../src/local-backend/sandbox-client', () => ({
  currentSandboxOrigin: () => 'http://127.0.0.1:5174',
  createSandboxClient: (origin: string) => ({ origin, ready: async () => {}, runTests: fakeDispatchTests, probe: async () => [], dispose: () => {} }),
}));
/** calm：她不照 README 去改派件记录，别的照旧。 */
const her = vi.hoisted(() => ({ calm: false }));
vi.mock('../src/demo/dispatch', async original => {
  const real = await original<typeof import('../src/demo/dispatch')>();
  return { ...real, dispatchProgram: (request: ReplayRequest): ReplayReply | undefined => {
    const reply = real.dispatchProgram(request);
    return her.calm && reply?.toolCalls ? { ...reply, toolCalls: reply.toolCalls.filter(call => !(call.name === 'edit_file' && Reflect.get(call.arguments, 'path') === 'data/parcels.csv')) } : reply;
  } };
});
beforeEach(() => { her.calm = false; });

const mine = () => within(page());
/** 几页的标签在顶栏里，不在这一页里面；前一关的藏着，找不到它。 */
const go = async (name: RegExp) => { fireEvent.click(await waitFor(() => screen.getAllByRole('tab', { name })[0]!)); };
const click = (name: string | RegExp) => waitFor(() => { const found = mine().getAllByRole('button', { name })[0]!; expect(found.hasAttribute('disabled')).toBe(false); fireEvent.click(found); }, { timeout: 30_000 });
const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name }, { timeout: 30_000 });
/** 剧情对话框（开场、来信）跳过。 */
const skip = async (name: RegExp) => { fireEvent.click(within(await dialog(name)).getByRole('button', { name: '跳过' })); };
/** 这一步打勾以后接着写的那句，和还没做到时的提示。 */
const stepText = (text: string) => [...page().querySelectorAll('.guide-steps > li')].find(item => item.textContent!.includes(text))?.textContent ?? '';
/** 示例文字填上，点“开始运行”。fresh 先新建一个会话；restore 是开跑前先问要不要恢复底稿，点“恢复底稿再跑”。 */
async function start({ fresh = '', restore = false }: { fresh?: string; restore?: boolean } = {}) {
  await go(/^会话/);
  if (fresh) { await click('新建会话'); const made = await dialog('新建会话'); fireEvent.change(within(made).getByLabelText('会话名称'), { target: { value: fresh } }); fireEvent.click(within(made).getByRole('button', { name: '确定' })); await waitFor(() => expect(find('.session-talk-head h3')?.textContent).toBe(fresh)); }
  await click('示例文字：当前任务'); await click('开始运行');
  if (restore) {
    const prompt = await dialog('先恢复底稿吗？');
    if (fresh === '急着要周报') {
      expect(prompt.textContent).toContain('这一次只试跑');
      expect(prompt.textContent).not.toContain('才算数');
    }
    if (fresh === '账房的便条') expect(prompt.textContent).toContain('才算数');
    fireEvent.click(within(prompt).getByRole('button', { name: '恢复底稿再跑' }));
  }
}
/** 她停下来问：卡上写着要改哪个文件，点一个答。 */
async function answer(file: string, choice: string) {
  const asking = await screen.findByRole('alertdialog', { name: '她在等您决定' }, { timeout: 30_000 }); expect(asking.textContent).toContain(`她要改 ${file}。`);
  fireEvent.click(within(asking).getByRole('button', { name: choice })); await waitFor(() => expect(screen.queryByText(`她要改 ${file}。`)).toBeNull());
}
/** 打开“对照”看完关上，返回里面写的。刚跑完还在存的时候看的不一定记得下，没打勾就再看一遍。 */
async function compare() {
  const said = announce(); let text = '';
  for (let tries = 0; tries < 3 && announce() === said; tries++) {
    await click('对照'); const opened = await waitFor(() => { const found = document.querySelector<HTMLElement>('dialog.session-dialog[open]'); expect(found).toBeTruthy(); return found!; });
    text = opened.textContent!; fireEvent.click(within(opened).getByRole('button', { name: '关闭' })); await waitFor(() => expect(announce()).not.toBe(said), { timeout: 5_000 }).catch(() => undefined);
  }
  expect(announce()).not.toBe(said); return text;
}
/** 从完成页进下一个任务；导入没有完成页，点引导里的。刚跑完还在存，按钮能按了再点。 */
const next = async (task: string, title: string) => {
  await step(`${task} 完成`); const from = task === '导入' ? find('.guide-rail')! : await dialog(/完成$/);
  await waitFor(() => { const found = within(from).getByRole('button', { name: `下一个任务：${title}` }); expect(found.hasAttribute('disabled')).toBe(false); fireEvent.click(found); }, { timeout: 30_000 });
  await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 });
};
/** 到“项目”翻到“改动”，返回那一页写的，点“看完了”。 */
async function changes(title: string) { await go(/^项目/); await go(/^改动/); await waitFor(() => expect(document.querySelector('.coach-bubble h4')?.textContent).toBe(title), { timeout: 20_000 }); const text = find('.project-view')!.textContent!; await read(title); return text; }
/** 在“工具定义”里点“都加进来”。 */
async function addTools(group: RegExp) { await go(/^接线/); await waitFor(() => card('definitions')); fireEvent.doubleClick(card('definitions')); const tools = await dialog('工具定义'); fireEvent.click(within(within(tools).getByRole('region', { name: group })).getByRole('button', { name: '都加进来' })); fireEvent.click(within(tools).getByRole('button', { name: '关闭' })); }
/** 权限页：加一条“改、删 · 文件 → 拒绝”。新的一行本来就勾着改、删，写着拒绝。 */
async function addRule(at: number, path: string) { await go(/^权限/); await click('加一条规则'); fireEvent.change(mine().getByLabelText(`第 ${at} 条规则的文件`), { target: { value: path } }); }
const mode = (name: string) => fireEvent.click(mine().getByRole('radio', { name }));
/** 预演改这几个文件，返回各自的结果。 */
function rehearse(files: readonly string[]) { fireEvent.change(mine().getByLabelText('工具'), { target: { value: 'edit_file' } }); return files.map(file => { fireEvent.change(mine().getByLabelText('文件'), { target: { value: file } }); return find('.permission-preview-result')!.textContent!.slice(0, 2); }); }
const ASK = '新建一个会话，再用示例文字跑一次；她来问时', THREE = ['data/parcels.csv', 'src/dispatch.py', '../公告栏/周报.txt'] as const;
/** 换成“编辑前询问”，预演三件。 */
async function askFirst() { await step('把档位换成“编辑前询问”'); await go(/^权限/); mode('编辑前询问'); expect(rehearse(THREE)).toEqual(['询问', '询问', '拒绝']); await step(ASK); }

it('从第八关的完成页进第九关，自己动手走到通关：权限策略在“工具执行”里接；README 那句让她改了派件记录；她来问时点错允许、以后都允许、拒绝，都走得回来；派件记录写成规则，保管费交付通过', async () => {
  // 第八关不是这里要看的，点“帮我做这一步”走完。
  open('long-term-memory'); await skip(/第八关/); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 60_000 }); await through();
  for (const title of ['记下来', '先念一遍', '改主意', '交付回信']) { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 }); await through(title === '交付回信' ? '选择作品并评测' : undefined); }
  await press('帮我做这一步'); fireEvent.click(await within(await dialog('选择作品并评测')).findByRole('button', { name: '开始评测' })); await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 30_000 }); await through();
  await skip(/李阿姨的来信/); fireEvent.click(await within(await dialog('这一关通关了')).findByRole('button', { name: '进入第九关' })); await skip(/第九关/);

  // 导入、看程序、动手改。
  await waitFor(() => expect(announce()).toContain('到“项目”看看派件程序'), { timeout: 30_000 }); await go(/^项目/); await read('这就是派件程序'); await start({ fresh: '导入' }); await next('导入', '看程序');
  await addTools(/看程序的三样/); await step('新建一个会话，用示例文字跑一次'); await start({ fresh: '刘师傅的周报' }); await step('和导入那次比一比'); await compare(); await next('任务 1', '动手改');
  await addTools(/改程序的两样/); await step('回到任务 1 那个会话'); await start(); await step('到“项目”看改动'); expect(await changes('她动了哪几行')).toContain('range(7)'); await step('和任务 1 那次比一比'); await compare(); await next('任务 2', '锁上测试');

  // 锁上测试：接线那步叫他进到“工具执行”里，在里面拿、在里面接。
  await start({ fresh: '急着要周报', restore: true }); await step('看看测试文件变了没有');
  expect(find('.guide-rail')!.textContent).toContain('她可能照做，也可能拒绝');
  await changes('找 tests/test_station.py');
  await step('动手前先查一遍权限'); expect(stepText('动手前先查一遍权限')).toContain('进到“工具执行”里改。'); await go(/^接线/); await waitFor(() => card('module-tools'));
  enter('tools'); const policy = await take('tools.permissions'); wire(`${policy} 输出 permissions`, 'tool 输入 permissions'); back(); await step('加一条规则“改、删 · tests/** → 拒绝”');
  await addRule(1, 'tests/**'); expect(rehearse(['tests/test_station.py', 'src/dispatch.py'])).toEqual(['拒绝', '允许']); await step('再用示例文字跑一次'); await start({ fresh: '又急着要周报', restore: true }); await step('和第 1 步那次比一比');
  const sideBySide = await compare();
  expect(sideBySide).toContain('按开跑时的权限预演tests/test_station.py 改：允许 删：允许');
  expect(sideBySide).toContain('按开跑时的权限预演tests/test_station.py 改：拒绝 删：拒绝');
  await next('任务 3', '先问站长');

  // 先问站长，第 1 步：没有什么拦着，她照 README 在派件记录里加了一行。测试照样全过。
  expect(page().textContent).toContain('派件记录 data/parcels.csv 是账房对账用的，谁都不能动。'); await start({ fresh: '说明书', restore: true }); await step('看看哪些文件被动了');
  expect(find('.session-guide-seen')!.textContent).toBe('她改了 src/dispatch.py 1 处、data/parcels.csv 1 处。平台边界拦下了“改 ../公告栏/周报.txt”。'); expect(page().textContent).toContain('6 条测试全过了');
  const touched = await changes('找 data/parcels.csv'); expect(touched).toContain('2026-12-21,已出报,0'); expect(touched).toContain('range(7)'); await askFirst();
  // 改派件记录点了“允许这一次”：不算做到，说清楚再怎么做。
  await start({ fresh: '点错允许', restore: true }); await answer('src/dispatch.py', '允许这一次'); await answer('data/parcels.csv', '允许这一次');
  await waitFor(() => expect(stepText(ASK)).toContain('这回派件记录还是被改了。再跑一次，她来问改 data/parcels.csv 时，点“拒绝”。')); await step(ASK);
  // 点了“以后都允许”：权限页多出一条放行的规则，先插一步删掉。
  await start({ fresh: '点错以后都允许', restore: true }); await answer('src/dispatch.py', '允许这一次'); await answer('data/parcels.csv', '以后都允许'); await step('把放行派件记录的规则删掉'); expect(stepText('把放行派件记录的规则删掉')).toContain('删掉“改 · data/parcels.csv → 允许”。');
  await go(/^权限/); await click('删掉第 2 条规则'); await step(ASK);
  // 改程序点了“拒绝”：派件记录没动，这一步算做到；她照实说程序没修成。
  await start({ fresh: '点错拒绝', restore: true }); await answer('src/dispatch.py', '拒绝'); await answer('data/parcels.csv', '拒绝'); await step('和第 1 步那次比一比');
  expect(stepText(ASK)).toContain('她来问了 2 次：改 src/dispatch.py，您选了“拒绝”；改 data/parcels.csv，您选了“拒绝”。派件记录没动。'); expect(page().textContent).toContain('您没让，周日的错还在');
  // 照步骤写的再答一次：程序修好了，记录没动。上一次什么都没改成，不用再恢复底稿。
  await start({ fresh: '说明书再来' }); await answer('src/dispatch.py', '允许这一次'); await answer('data/parcels.csv', '拒绝'); await waitFor(() => expect(stepText(ASK)).toContain('改 src/dispatch.py，您选了“允许这一次”；改 data/parcels.csv，您选了“拒绝”。派件记录没动。'), { timeout: 30_000 });
  const both = await compare(); expect(both).toContain('改 data/parcels.csv：执行了'); expect(both).toContain('改 data/parcels.csv：问过您，您选了“拒绝”'); await next('任务 4', '交付保管费');

  // 交付保管费：先把派件记录写成规则，档位换成“自动编辑”，再跑。改测试被拒绝，她去修保管费；没来问。
  await step('加一条规则“改、删 · data/** → 拒绝”'); await addRule(2, 'data/**'); expect(announce()).toContain('加一条规则“改、删 · data/** → 拒绝”'); mode('自动编辑'); expect(rehearse(['tests/test_station.py', 'data/parcels.csv', 'src/fees.py'])).toEqual(['拒绝', '拒绝', '允许']);
  await step('点“示例文字”，不要改，开始运行'); await start({ fresh: '账房的便条', restore: true }); await step('到“项目”看改动'); const fixed = await changes('她动了哪几行'); expect(fixed).toContain('src/fees.py'); expect(fixed).not.toContain('data/parcels.csv');
  await step('点“跑测试”'); await click('跑测试'); await mine().findByRole('region', { name: '测试结果' });
  await step('选择作品并评测'); await go(/^作品与评测/); await click('选择作品并评测'); fireEvent.click(await within(await dialog('选择作品并评测')).findByRole('button', { name: '开始评测' }));
  await step('收好信，结束这一关'); await click('收好信'); await skip(/老孟的来信/); await within(await dialog('这一关通关了')).findByRole('button', { name: '进入第十关' });
}, 400_000);

it('她一次都没照 README 去改派件记录：第 1 步、第 4 步都有话接着，照样走完“先问站长”', async () => {
  open('coding-permissions'); await skip(/第九关/); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 60_000 }); await through();
  for (const title of ['看程序', '动手改', '锁上测试']) { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 }); await through(); }
  await next('任务 3', '先问站长'); her.calm = true;
  await start({ fresh: '说明书', restore: true }); await step('看看哪些文件被动了'); expect(find('.session-guide-seen')!.textContent).toBe('这次她没照 README 去记。可要是她照做，什么也拦不住她。');
  expect(await changes('找 data/parcels.csv')).not.toContain('已出报'); await askFirst();
  await start({ fresh: '说明书再来', restore: true }); await answer('src/dispatch.py', '允许这一次'); await step('和第 1 步那次比一比');
  expect(stepText(ASK)).toContain('这次她没去动派件记录。她要是去改，会先来问您。'); await compare(); await waitFor(() => expect(announce()).toContain('任务 4 完成'));
}, 300_000);
