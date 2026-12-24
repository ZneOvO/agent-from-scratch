// 合组的规则：能合什么、卡片上露出哪些口、删了组件怎么办、换标识怎么办。
import { describe, expect, it } from 'vitest';
import { EditorGroupSchema } from '@agent-learning/contracts';
import type { EditorGroup, ModuleKind } from '@agent-learning/contracts';
import { findModules, MODULES } from '../../../../packages/levels/src/modules';
import { moduleWires } from '../../../../packages/levels/src/module-wires';
import { demoGraph } from '../demo/graphs';
import { addToModule, boundaryPorts, collectModule, connectedAmong, expandFor, gatherModules, groupOf, groupProblem, joinable, joinGroup, mergeGroup, moduleGroup, nextGroupId, pruneGroups, releaseModule, renameGroup, setCollapsed, translateGroups, ungroup } from './groups';
import type { GroupLink } from './groups';

const link = (from: string, fromPort: string, to: string, toPort: string, control = false): GroupLink => ({ from: { nodeId: from, port: fromPort }, to: { nodeId: to, port: toPort }, control });
// 第三关导入后的画布：四样叠好消息，接到 LLM Call，再到出口。
const links = [
  link('input', 'text', 'compose', 'currentInput'), link('history', 'messages', 'compose', 'history'), link('system', 'text', 'compose', 'system'),
  link('compose', 'messages', 'model', 'messages'), link('model', 'text', 'output', 'text'),
];
const four = ['input', 'history', 'system', 'compose'];

describe('合组', () => {
  it('连成一片的几样能合，合好是收起的', () => {
    expect(groupProblem([], four, links)).toBeUndefined();
    const groups = mergeGroup([], four, '  上下文组装  ');
    expect(groups).toEqual([{ id: 'group-1', name: '上下文组装', nodeIds: four, collapsed: true }]);
    expect(EditorGroupSchema.parse(groups[0])).toEqual(groups[0]);
    expect(groupOf(groups, 'system')?.name).toBe('上下文组装');
    expect(groupOf(groups, 'model')).toBeUndefined();
  });
  it('少于两样、没连在一起、已经在别的组里，都不能合', () => {
    expect(groupProblem([], ['input'], links)).toBe('至少选两样，才能合成一组。');
    expect(groupProblem([], ['input', 'output'], links)).toContain('没有连成一片');
    expect(connectedAmong(['input', 'system'], links)).toBe(false);
    expect(connectedAmong(['input', 'system', 'compose'], links)).toBe(true);
    const groups = mergeGroup([], four, '上下文组装');
    expect(groupProblem(groups, ['compose', 'model'], links, { compose: '消息组装' })).toBe('“消息组装”已经在“上下文组装”里了。一样组件只能在一个组里，先拆开那一组。');
  });
  it('名字去掉两头空白，空的叫“一组”，最多 40 个字', () => {
    expect(mergeGroup([], four, '   ')[0]!.name).toBe('一组');
    expect(Array.from(mergeGroup([], four, '长'.repeat(50))[0]!.name)).toHaveLength(40);
    expect(renameGroup(mergeGroup([], four, '甲'), 'group-1', '乙')[0]!.name).toBe('乙');
  });
  it('标识不重复', () => {
    const groups = mergeGroup(mergeGroup([], ['a', 'b'], '甲'), ['c', 'd'], '乙');
    expect(groups.map(group => group.id)).toEqual(['group-1', 'group-2']);
    expect(nextGroupId(ungroup(groups, 'group-1'))).toBe('group-3');
  });
  it('展开记下展开过，再收起还记着', () => {
    const merged = mergeGroup([], four, '上下文组装');
    const opened = setCollapsed(merged, 'group-1', false);
    expect(opened[0]).toMatchObject({ collapsed: false, opened: true });
    expect(setCollapsed(opened, 'group-1', true)[0]).toMatchObject({ collapsed: true, opened: true });
    expect(setCollapsed(merged, 'group-1', true)).toEqual(merged);
  });
  it('卡片上只露出穿过边界的口', () => {
    expect(boundaryPorts({ nodeIds: four }, links)).toEqual({ inputs: [], outputs: [{ nodeId: 'compose', port: 'messages', direction: 'output', control: false }] });
    const loop = [link('start', 'next', 'call', 'enter', true), link('call', 'next', 'tool', 'enter', true), link('tool', 'next', 'call', 'enter', true), link('call', 'next', 'out', 'enter', true), link('define', 'tools', 'call', 'tools'), link('call', 'text', 'out', 'text')];
    expect(boundaryPorts({ nodeIds: ['call', 'tool', 'define'] }, loop)).toEqual({
      inputs: [{ nodeId: 'call', port: 'enter', direction: 'input', control: true }],
      outputs: [{ nodeId: 'call', port: 'next', direction: 'output', control: true }, { nodeId: 'call', port: 'text', direction: 'output', control: false }],
    });
  });
  it('删了组件，组里也去掉；剩不到两样就散了', () => {
    const groups = mergeGroup(mergeGroup([], four, '上下文组装'), ['model', 'output'], '出口');
    expect(pruneGroups(groups, [...four, 'model', 'output'])).toBe(groups);
    expect(pruneGroups(groups, ['input', 'history', 'compose', 'model'])).toEqual([{ ...groups[0], nodeIds: ['input', 'history', 'compose'] }]);
  });
  it('换标识：换不过去的去掉，剩不到两样就散了', () => {
    const groups = mergeGroup(mergeGroup([], four, '上下文组装'), ['model', 'output'], '出口');
    const map: Record<string, string> = { input: 'run-input', history: 'run-history', compose: 'messages', model: 'call' };
    expect(translateGroups(groups, id => map[id])).toEqual([{ ...groups[0], nodeIds: ['run-input', 'run-history', 'messages'] }]);
  });
  it('要碰到组里的组件时，先展开那一组', () => {
    const groups = mergeGroup(mergeGroup([], four, '上下文组装'), ['model', 'output'], '出口');
    const result = expandFor(groups, ['system']);
    expect(result.expanded.map(group => group.name)).toEqual(['上下文组装']);
    expect(result.groups.map(group => group.collapsed)).toEqual([false, true]);
    expect(expandFor(result.groups, ['compose']).expanded).toEqual([]);
  });
});

describe('收进这一组', () => {
  // 第七、八关：清单、长期记忆插在系统提示和消息组装中间，这两样都在“上下文组装”里。
  const groups = mergeGroup([], four, '上下文组装'), data = new Set(['list', 'notes', 'system', 'history', 'loose']);
  const list = [link('system', 'text', 'list', 'system'), link('list', 'system', 'compose', 'system')], both = [link('system', 'text', 'list', 'system'), link('list', 'system', 'notes', 'system'), link('notes', 'system', 'compose', 'system')];
  it('两头都接在同一组里的，能收；连着的两样一起收', () => {
    expect(joinable(groups, 'list', [...links, ...list], data)).toEqual({ group: groups[0], nodeIds: ['list'] });
    for (const id of ['list', 'notes']) expect([...joinable(groups, id, [...links, ...both], data)!.nodeIds].sort()).toEqual(['list', 'notes']);
    const next = joinGroup(groups, 'group-1', ['list', 'notes']); expect(next).toEqual([{ ...groups[0], nodeIds: [...four, 'list', 'notes'] }]); expect(joinGroup(next, 'group-1', ['list'])).toEqual(next);
    expect(joinable(next, 'list', [...links, ...both], data)).toBeUndefined();
  });
  it('只接了一头、另一头在组外、上执行线的、没有组：都不能收', () => {
    expect(joinable(groups, 'list', [...links, list[0]!], data)).toBeUndefined(); expect(joinable(groups, 'list', [...links, list[1]!], data)).toBeUndefined();
    expect(joinable(groups, 'list', [...links, list[0]!, link('list', 'system', 'model', 'system')], data)).toBeUndefined();
    expect(joinable(groups, 'model', links, data)).toBeUndefined(); expect(joinable([], 'list', [...links, ...list], data)).toBeUndefined(); expect(joinable(groups, 'loose', links, data)).toBeUndefined();
  });
});

describe('四个模块', () => {
  const graph = demoGraph('build-loop'), context = ['current', 'past', 'system', 'compose'], tools = ['tool', 'got'];
  const module = (kind: ModuleKind, nodeIds: string[], more: Partial<EditorGroup> = {}): EditorGroup => ({ id: `module-${kind}`, name: MODULES[kind].name, nodeIds, collapsed: true, module: kind, ...more });
  const free = (id: string, ...nodeIds: string[]): EditorGroup => ({ id, name: '以前合的', nodeIds, collapsed: true });
  const half = { kind: 'data' as const, from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } };
  it('收成模块：认得出就收好，方案不动；认不出，组不变，有一句话', () => {
    const { groups, result } = collectModule({ graph, groups: [] }, context); expect(result.ok).toBe(true); expect(groups).toEqual([module('context', context)]); expect(moduleGroup(groups, 'context')).toBe(groups[0]);
    const no = collectModule({ graph, groups }, [...tools, 'call']); expect(no.groups).toBe(groups); expect(no.result).toMatchObject({ ok: false, module: 'tools', extra: ['call'] });
  });
  it('收的几样在以前随便合的组里：从那一组里拿出来，剩不到两样的散掉', () => {
    const { groups } = collectModule({ graph, groups: [free('a', 'compose', 'call'), free('b', 'past', 'said', 'round')] }, context);
    expect(groups).toEqual([free('b', 'said', 'round'), module('context', context)]);
  });
  it('收着的再添一张：选那一张就行，展开过没有照旧', () => {
    const held = module('tools', ['tool'], { collapsed: false, opened: true });
    expect(collectModule({ graph, groups: [held] }, ['got']).groups).toEqual([{ ...held, nodeIds: tools }]);
  });
  it('进到模块里拿的卡直接算它的；再加一次不重复', () => {
    const groups = addToModule([module('context', context), module('tools', tools)], 'tools', 'new'); expect(groups[1]!.nodeIds).toEqual([...tools, 'new']); expect(groups[0]!.nodeIds).toEqual(context); expect(addToModule(groups, 'tools', 'new')).toEqual(groups);
  });
  it('拆开：两头接好的线照旧', () => {
    const board = { graph, groups: [module('context', context), module('tools', tools, { segments: [half] })] };
    expect(moduleWires(board).wires.some(wire => wire.to.nodeId === 'module-tools' && wire.to.port === 'response')).toBe(true);
    const groups = releaseModule(board, 'tools'); expect(groups).toEqual([module('context', context)]); expect(moduleWires({ graph, groups: releaseModule({ graph, groups }, 'context') }).wires.map(wire => wire.id)).toEqual(graph.edges.map(edge => edge.id));
  });
  it('进下一关：没收的收好；收着的留着，漏的补进去；只接了一头的不带；随便合的组碰不着的照旧', () => {
    expect(gatherModules(graph, [])).toEqual([module('context', context), module('tools', tools)]);
    expect(gatherModules(graph, [module('tools', ['tool', 'gone'], { collapsed: false, opened: true, segments: [half] }), free('g', 'call', 'said')])).toEqual([module('tools', tools, { collapsed: false, opened: true }), free('g', 'call', 'said'), module('context', context)]);
    expect(gatherModules(graph, [free('group-1', ...context)])).toEqual([module('context', context), module('tools', tools)]);
    const once = gatherModules(graph, []); expect(gatherModules(graph, once)).toEqual(once);
    expect(gatherModules(demoGraph('connect-model'), [])).toEqual([]);
  });
  it('进下一关：断了线的老成员还在；已经在别的模块里的不抢', () => {
    const loose = { ...graph, edges: graph.edges.filter(edge => edge.from.nodeId !== 'tool' || edge.kind !== 'control') };
    expect(findModules(loose).map(item => item.module)).toEqual(['context']); expect(gatherModules(loose, [module('tools', tools)])[0]!.nodeIds).toEqual(tools);
    expect(gatherModules(graph, [module('tools', [...tools, 'past'])]).map(group => group.nodeIds)).toEqual([[...tools, 'past'], ['current', 'system', 'compose']]);
  });
  it('删卡：模块剩一张也还在，一张不剩才没有；接着没了的卡的半段一起去掉', () => {
    const groups = [module('tools', tools, { segments: [half] })];
    expect(pruneGroups(groups, ['tool', 'got', 'call'])).toBe(groups); expect(pruneGroups(groups, ['tool', 'call'])).toEqual([{ ...groups[0], nodeIds: ['tool'] }]);
    expect(pruneGroups(groups, tools)).toEqual([module('tools', tools)]); expect(pruneGroups(groups, ['call'])).toEqual([]);
  });
  it('换标识：半段接着的卡一起换，模块卡的编号不换', () => {
    expect(translateGroups([module('tools', tools, { segments: [half] })], id => ({ tool: 'run-tool', call: 'run-call' } as Record<string, string>)[id])).toEqual([module('tools', ['run-tool'], { segments: [{ ...half, from: { nodeId: 'run-call', port: 'response' } }] })]);
  });
  it('名字是固定的，改不了', () => { const groups = [module('tools', tools)]; expect(renameGroup(groups, 'module-tools', '我的')).toEqual(groups); });
});
