// 画布上的四个模块：收成模块、往里添卡、删了卡怎么办、进下一关替他收好、以前随便合的组丢掉。
import { describe, expect, it } from 'vitest';
import { CanvasEditorStateSchema } from '@agent-learning/contracts';
import type { CanvasEditorState, CanvasModule, ModuleKind } from '@agent-learning/contracts';
import { findModules, MODULES } from '../../../../packages/levels/src/modules';
import { demoGraph } from '../demo/graphs';
import { addToModule, collectModule, dropOldGroups, gatherModules, keptModule, pruneModules } from './modules';
import { emptyCanvas } from './sharedcanvas/state';

describe('四个模块', () => {
  const graph = demoGraph('build-loop'), context = ['current', 'past', 'system', 'compose'], tools = ['tool', 'got'];
  const module = (kind: ModuleKind, nodeIds: string[], more: Partial<CanvasModule> = {}): CanvasModule => ({ id: `module-${kind}`, name: MODULES[kind].name, nodeIds, collapsed: true, module: kind, ...more });
  const half = { kind: 'data' as const, from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } };
  it('收成模块：认得出就收好，方案不动；认不出，模块不变，有一句话', () => {
    const { groups, result } = collectModule({ graph, groups: [] }, context); expect(result.ok).toBe(true); expect(groups).toEqual([module('context', context)]); expect(keptModule(groups, 'context')).toBe(groups[0]);
    const no = collectModule({ graph, groups }, [...tools, 'call']); expect(no.groups).toBe(groups); expect(no.result).toMatchObject({ ok: false, module: 'tools', extra: ['call'] });
  });
  it('收着的再添一张：选那一张就行，进去看过没有照旧', () => {
    const held = module('tools', ['tool'], { collapsed: false, opened: true });
    expect(collectModule({ graph, groups: [held] }, ['got']).groups).toEqual([{ ...held, nodeIds: tools }]);
  });
  it('进到模块里拿的卡直接算它的；再加一次不重复', () => {
    const groups = addToModule([module('context', context), module('tools', tools)], 'tools', 'new'); expect(groups[1]!.nodeIds).toEqual([...tools, 'new']); expect(groups[0]!.nodeIds).toEqual(context); expect(addToModule(groups, 'tools', 'new')).toEqual(groups);
  });
  it('进下一关：没收的收好；收着的留着，漏的补进去；只接了一头的不带', () => {
    expect(gatherModules(graph, [])).toEqual([module('context', context), module('tools', tools)]);
    expect(gatherModules(graph, [module('tools', ['tool', 'gone'], { collapsed: false, opened: true, segments: [half] })])).toEqual([module('tools', tools, { collapsed: false, opened: true }), module('context', context)]);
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
    expect(pruneModules(groups, ['tool', 'got', 'call'])).toBe(groups); expect(pruneModules(groups, ['tool', 'call'])).toEqual([{ ...groups[0], nodeIds: ['tool'] }]);
    expect(pruneModules(groups, tools)).toEqual([module('tools', tools)]); expect(pruneModules(groups, ['call'])).toEqual([]);
  });
  it('以前随便合的组：读进来就丢掉，收着的模块留着；没有旧组的，原样返回', () => {
    const old = [{ id: 'group-1', name: '叠好的消息', nodeIds: context, collapsed: true }, { id: 'group-2', name: '我的一组', nodeIds: ['call', 'said'], collapsed: false, opened: true }], { editorState } = emptyCanvas(), saved = (groups: unknown[]) => ({ ...editorState, positions: { call: { x: 7, y: 8 } }, groups }) as CanvasEditorState;
    for (const read of [dropOldGroups, (state: CanvasEditorState) => CanvasEditorStateSchema.parse(JSON.parse(JSON.stringify(state)))]) {
      expect(read(saved(old))).toEqual(saved([])); expect(read(saved([old[0], module('tools', tools, { segments: [half] })]))).toEqual(saved([module('tools', tools, { segments: [half] })])); expect(read(editorState)).toEqual(editorState);
    }
    const now = saved([module('tools', tools)]); expect(dropOldGroups(now)).toBe(now);
  });
});
