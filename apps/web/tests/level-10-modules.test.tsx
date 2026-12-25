// @vitest-environment jsdom
// 第十关，从第九关的完成页不刷新进来（docs/plans/learner-experience/modules-tasks.md 第五、六节）：不动画布，外面十一样，四个模块逐个进去看，几样都在，线都接着。
// 一屏放不放得下、字有多大，在 src/editor/sharedcanvas/module-layout.test.tsx 里量。
import { expect, it, vi } from 'vitest';
import { fakeDispatchTests } from './fake-sandbox';
import { all, back, bar, enter, find, open, shown } from './modules-walk';
import { passInto, wiring } from './level-onward';

vi.mock('../src/local-backend/sandbox-client', () => ({
  currentSandboxOrigin: () => 'http://127.0.0.1:5174',
  createSandboxClient: (origin: string) => ({ origin, ready: async () => {}, runTests: fakeDispatchTests, probe: async () => [], dispose: () => {} }),
}));

it('从第九关进来，四个模块都收着，里面几样都在，没有只接了一头的', async () => {
  open('coding-permissions'); await passInto('第十关'); await wiring(); expect(find('[data-add]')).toBeNull(); expect(all('.react-flow__node')).toHaveLength(11);
  const inside = { context: ['系统提示', '历史消息', '本轮用户消息', '消息组装', '载入会话', 'Skill 清单', '长期记忆'], tools: ['Tool Use', '更新本轮上下文', '保存会话', '读取补充', '更新本轮上下文', '权限策略'], answer: ['保存会话', '读取补充', '更新本轮上下文', '检查下一任务'], compaction: ['检查用量', '划分历史', 'LLM Call', '应用摘要'] };
  for (const [module, names] of Object.entries(inside)) {
    enter(module); expect(bar()).toContain('第十关›'); expect(bar()).not.toMatch(/还没接|没用上/);
    const cards = shown().filter(id => !id.startsWith('module-')).map(id => find(`.react-flow__node[data-id="${id}"] header strong`)!.textContent!); expect(cards).toHaveLength(names.length); for (const name of names) expect(cards.filter(text => text === name), `${module} ${name}`).toHaveLength(names.filter(item => item === name).length);
    back(); expect(all('.react-flow__node')).toHaveLength(11);
  }
  expect(find('.canvas-join')).toBeNull();
}, 300_000);
