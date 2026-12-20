// 合组的规则：能合什么、卡片上露出哪些口、删了组件怎么办、换标识怎么办。
import { describe, expect, it } from 'vitest';
import { EditorGroupSchema } from '@agent-learning/contracts';
import { boundaryPorts, connectedAmong, expandFor, groupOf, groupProblem, mergeGroup, nextGroupId, pruneGroups, renameGroup, setCollapsed, translateGroups, ungroup } from './groups';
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
    const groups = mergeGroup([], four, '  叠好的消息  ');
    expect(groups).toEqual([{ id: 'group-1', name: '叠好的消息', nodeIds: four, collapsed: true }]);
    expect(EditorGroupSchema.parse(groups[0])).toEqual(groups[0]);
    expect(groupOf(groups, 'system')?.name).toBe('叠好的消息');
    expect(groupOf(groups, 'model')).toBeUndefined();
  });
  it('少于两样、没连在一起、已经在别的组里，都不能合', () => {
    expect(groupProblem([], ['input'], links)).toBe('至少选两样，才能合成一组。');
    expect(groupProblem([], ['input', 'output'], links)).toContain('没有连成一片');
    expect(connectedAmong(['input', 'system'], links)).toBe(false);
    expect(connectedAmong(['input', 'system', 'compose'], links)).toBe(true);
    const groups = mergeGroup([], four, '叠好的消息');
    expect(groupProblem(groups, ['compose', 'model'], links, { compose: '消息组装' })).toBe('“消息组装”已经在“叠好的消息”里了。一样组件只能在一个组里，先拆开那一组。');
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
    const merged = mergeGroup([], four, '叠好的消息');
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
    const groups = mergeGroup(mergeGroup([], four, '叠好的消息'), ['model', 'output'], '出口');
    expect(pruneGroups(groups, [...four, 'model', 'output'])).toBe(groups);
    expect(pruneGroups(groups, ['input', 'history', 'compose', 'model'])).toEqual([{ ...groups[0], nodeIds: ['input', 'history', 'compose'] }]);
  });
  it('换标识：换不过去的去掉，剩不到两样就散了', () => {
    const groups = mergeGroup(mergeGroup([], four, '叠好的消息'), ['model', 'output'], '出口');
    const map: Record<string, string> = { input: 'run-input', history: 'run-history', compose: 'messages', model: 'call' };
    expect(translateGroups(groups, id => map[id])).toEqual([{ ...groups[0], nodeIds: ['run-input', 'run-history', 'messages'] }]);
  });
  it('要碰到组里的组件时，先展开那一组', () => {
    const groups = mergeGroup(mergeGroup([], four, '叠好的消息'), ['model', 'output'], '出口');
    const result = expandFor(groups, ['system']);
    expect(result.expanded.map(group => group.name)).toEqual(['叠好的消息']);
    expect(result.groups.map(group => group.collapsed)).toEqual([false, true]);
    expect(expandFor(result.groups, ['compose']).expanded).toEqual([]);
  });
});
