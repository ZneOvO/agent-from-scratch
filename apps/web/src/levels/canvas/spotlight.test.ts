import { expect, it } from 'vitest';
import type { CanvasGraph } from '@agent-learning/contracts';
import { guidedLevel } from './index';
import { groupHint, groupSpots, stepSpot } from './spotlight';
import type { GuideHelp, GuideStep } from './guide';

/** 合组那一步各关都不用了，规则归任务 10 一起删；这里自备一步看着它。 */
const FOUR = ['input.current', 'input.history', 'system.prompt', 'messages.build'], NAME = '上下文组装', GROUP: GuideHelp = { does: 'group', kinds: FOUR, name: NAME };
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
it('合组那一步，要点的四样都说出来，点中一个少一个', () => {
  const graph = { version: '2.0.0', edges: [], entryNodeId: null, bindings: [], nodes: ['llm.call', 'system.prompt', 'input.current', 'output', 'messages.build', 'input.history'].map(kind => ({ id: `n-${kind}`, kind, version: '2.0.0', config: {} })) } as unknown as CanvasGraph;
  const group = step(GROUP), left = (...selected: string[]) => groupSpots(group, graph, selected).map(item => item.nodeId);
  expect(left()).toEqual(['n-input.current', 'n-input.history', 'n-system.prompt', 'n-messages.build']);
  // 按什么顺序点都行；点了别的组件，要点的一个也不少。
  expect(left('n-system.prompt')).toEqual(['n-input.current', 'n-input.history', 'n-messages.build']); expect(left('n-llm.call')).toHaveLength(4); expect(left(...left())).toEqual([]);
  expect(groupSpots(group, graph, []).every(item => item.label === '按住 Shift 点它')).toBe(true);
  for (const other of [undefined, ...guidedLevel('call-tools')!.tasks.flatMap(task => task.steps)]) expect(groupSpots(other, graph, [])).toEqual([]);
});
it('四样都选齐了，才说“合成一组”该点了，名字一起给出来；没选齐、少放了一样、不在这一步都不说', () => {
  const kinds = ['llm.call', 'system.prompt', 'input.current', 'output', 'messages.build', 'input.history'], graphOf = (list: readonly string[]) => ({ version: '2.0.0', edges: [], entryNodeId: null, bindings: [], nodes: list.map(kind => ({ id: `n-${kind}`, kind, version: '2.0.0', config: {} })) }) as unknown as CanvasGraph;
  const steps = guidedLevel('call-tools')!.tasks.flatMap(task => task.steps), group = step(GROUP), graph = graphOf(kinds), four = FOUR.map(kind => `n-${kind}`);
  for (let count = 0; count < four.length; count++) expect(groupHint(group, graph, four.slice(0, count))).toBeNull();
  expect(groupHint(group, graph, four)).toEqual({ label: '点这里', name: NAME }); expect(groupHint(group, graph, [...four].reverse())).toEqual({ label: '点这里', name: NAME });
  // 少放了一样：剩下三样选齐也不算。
  expect(groupHint(group, graphOf(kinds.filter(kind => kind !== 'input.history')), four)).toBeNull();
  for (const other of [undefined, ...steps]) expect(groupHint(other, graph, four)).toBeNull();
});
