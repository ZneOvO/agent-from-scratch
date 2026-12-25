// @vitest-environment jsdom
// 第七、八、九关，模块里的那几步在整张页面上自己动手（docs/plans/learner-experience/modules-tasks.md 第四节）：进关的时候几样已经收在模块里，
// 新组件要双击进去、从组件箱拿、在里面接。接线一步也不点“帮我做这一步”；和模块没关系的步骤才点。
// 测试沙箱换成假的（见 fake-sandbox），回复是演示里预设好的，别的和学习者看到的一样。
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { press } from './demo-walk';
import { fakeDispatchTests } from './fake-sandbox';
import { all, announce, back, bar, card, enter, find, notice, open, shown, step, take, through, wire } from './modules-walk';

vi.mock('../src/local-backend/sandbox-client', () => ({
  currentSandboxOrigin: () => 'http://127.0.0.1:5174',
  createSandboxClient: (origin: string) => ({ origin, ready: async () => {}, runTests: fakeDispatchTests, probe: async () => [], dispose: () => {} }),
}));

/** 从这一关的导入走起，一个任务一个任务做完，走到写着 stop 的那一步，再打开接线页。 */
async function reach(levelId: string, tasks: readonly string[], stop: string) {
  open(levelId); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 60_000 }); await through();
  for (const [i, title] of tasks.entries()) { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 }); await through(i === tasks.length - 1 ? stop : undefined); }
  await wiring();
}
const wiring = async () => { fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };
/** 模块卡右上角写的“几样”。 */
const size = (kind: string) => card(`module-${kind}`).querySelector('.canvas-module-title span')!.textContent;
/** 外面看得到的：十一样以内，四个模块各一张，里面的卡一张也不露。 */
const collected = () => { for (const kind of ['context', 'tools', 'answer', 'compaction']) expect(shown()).toContain(`module-${kind}`); expect(all('.react-flow__node')).toHaveLength(11); };

it('第七关：双击进“上下文组装”，拿“Skill 清单”，插进系统提示和消息组装中间；拿的算模块里的，出来跑一次，步骤打勾', async () => {
  await reach('skills-resources', ['只念目录'], '把目录递给她'); collected(); const before = size('context');
  enter('context'); expect(bar()).toContain('第七关›上下文组装'); expect(shown()).toEqual(expect.arrayContaining(['system', 'compose', 'module-context:messages'])); expect(shown()).not.toContain('call');
  const list = await take('skills.list'); wire('system 输出 text', `${list} 输入 system`); wire(`${list} 输出 system`, 'compose 输入 system'); expect(notice()).toContain('这个输入原来的线换成了新线');
  back(); collected(); expect(shown()).not.toContain(list); expect([before, size('context')]).toEqual(['5 样', '6 样']); await step('用示例文字跑一次');
  await through(); expect(announce()).toContain('任务 1 完成');
}, 300_000);

it('第八关：双击进“上下文组装”，拿“长期记忆”，接在“Skill 清单”前面；接到一半也不催他接回去，出来跑一次，步骤打勾', async () => {
  await reach('long-term-memory', ['记下来', '先念一遍'], '把记下的也递给她'); collected();
  enter('context'); expect(shown()).toEqual(expect.arrayContaining(['system', 'skill-list', 'compose', 'module-context:messages']));
  const notes = await take('memory.notes'); wire(`${notes} 输出 system`, 'skill-list 输入 system'); expect(announce()).not.toContain('接回去'); wire('system 输出 text', `${notes} 输入 system`);
  back(); collected(); await step('用示例文字跑一次'); await through(); expect(announce()).toContain('任务 3 完成');
}, 300_000);

it('第九关：双击进“工具执行”，拿“权限策略”接到 Tool Use；它的执行线不用接，在里面双击它打开权限页', async () => {
  await reach('coding-permissions', ['看程序', '动手改', '锁上测试'], '动手前先查一遍权限'); collected();
  enter('tools'); const policy = await take('tools.permissions'); wire(`${policy} 输出 permissions`, 'tool 输入 permissions');
  expect(bar()).not.toContain('没用上'); fireEvent.doubleClick(card(policy)); await waitFor(() => expect(screen.getByRole('tab', { name: /^权限/ }).getAttribute('aria-selected')).toBe('true'));
  await wiring(); collected(); expect(shown()).not.toContain(policy); await step('加一条规则'); await through(); expect(announce()).toContain('任务 3 完成');
}, 300_000);
