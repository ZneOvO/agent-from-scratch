import { expect, it } from 'vitest';
import type { CanvasGraph } from '@agent-learning/contracts';
import { guidedLevel } from './index';
import { groupSpots, stepSpot } from './spotlight';
import type { GuideHelp, GuideStep } from './guide';

const step = (help: GuideHelp): GuideStep => ({ id: 'x', text: '', hint: '', help, done: () => false });
it('要打开组件详情的步骤说出是哪种组件、哪一页；别的步骤不圈', () => {
  expect(stepSpot(step({ does: 'open', kind: 'llm.call', tab: 'latest' }))).toEqual({ kind: 'llm.call', tab: 'latest', label: '双击这里，看本轮详情' });
  expect(stepSpot(step({ does: 'open', kind: 'llm.call', tab: 'configuration' }))?.label).toBe('双击这里，打开设置');
  expect(stepSpot(step({ does: 'write', kind: 'system.prompt', text: '' }))).toMatchObject({ kind: 'system.prompt', tab: 'configuration' });
  expect(stepSpot(step({ does: 'connect' }))).toMatchObject({ kind: 'llm.call', tab: 'configuration' });
  expect(stepSpot(step({ does: 'capability', capability: 'tools' }))).toMatchObject({ kind: 'llm.call', tab: 'configuration' });
  for (const help of [{ does: 'run' }, { does: 'add', kinds: ['output'] }, { does: 'tool' }, { does: 'peek', kinds: ['output'] }] as GuideHelp[]) expect(stepSpot(step(help))).toBeNull();
  expect(stepSpot(undefined)).toBeNull();
});
it('第三关合组那一步，要点的四样都说出来，点中一个少一个；收起来的提示里也有这四个名字', () => {
  const graph = { version: '2.0.0', edges: [], entryNodeId: null, bindings: [], nodes: ['llm.call', 'system.prompt', 'input.current', 'output', 'messages.build', 'input.history'].map(kind => ({ id: `n-${kind}`, kind, version: '2.0.0', config: {} })) } as unknown as CanvasGraph;
  const step = guidedLevel('call-tools')!.tasks[0]!.steps.find(item => item.help.does === 'group')!, left = (...selected: string[]) => groupSpots(step, graph, selected).map(item => item.nodeId);
  expect(left()).toEqual(['n-input.current', 'n-input.history', 'n-system.prompt', 'n-messages.build']);
  // 按什么顺序点都行；点了别的组件，要点的一个也不少。
  expect(left('n-system.prompt')).toEqual(['n-input.current', 'n-input.history', 'n-messages.build']); expect(left('n-llm.call')).toHaveLength(4); expect(left(...left())).toEqual([]);
  expect(groupSpots(step, graph, []).every(item => item.label === '按住 Shift 点它')).toBe(true);
  for (const name of ['本轮用户消息', '历史消息', '系统提示', '消息组装']) expect(step.brief ?? step.hint).toContain(name);
  for (const other of [undefined, ...guidedLevel('call-tools')!.tasks.flatMap(task => task.steps).filter(item => item.help.does !== 'group')]) expect(groupSpots(other, graph, [])).toEqual([]);
});
