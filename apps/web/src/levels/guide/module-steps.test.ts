import { describe, expect, it, vi } from 'vitest';
import type { CanvasGraph, EditorGroup, ModuleKind } from '@agent-learning/contracts';
import { demoGraph } from '../../demo/graphs';
import { collectModule, moduleGroup, releaseModule } from '../../editor/groups';
import { adoptCards, collectHint, collectSpots, goToLayer, helpModule, isModuleMark, layerSpot, moduleDone, moduleGone, moduleHelp, moduleLayer, newMarks } from './module-steps';
import type { ModuleCanvas, ModuleHelp } from './module-steps';

const graph = demoGraph('compose-messages');
const id = (kind: string, from: CanvasGraph = graph) => from.nodes.find(node => node.kind === kind)!.id;
const FOUR = ['system.prompt', 'input.history', 'input.current', 'messages.build'].map(kind => id(kind));
const collect: ModuleHelp = { does: 'collect', module: 'context' }, enter: ModuleHelp = { does: 'enter', module: 'context' }, visit: ModuleHelp = { ...enter, back: true };
const collected = collectModule({ graph, groups: [] }, FOUR).groups;
const sight = (groups: readonly EditorGroup[] = [], marks: readonly string[] = []) => ({ groups, marks });
/** 只记叫了什么的画布。进出照真的来，收成模块照真的认。 */
function canvas(groups: readonly EditorGroup[], from: CanvasGraph = graph) {
  let inside: ModuleKind | null = null, now = groups;
  const calls: string[] = [];
  const handle: ModuleCanvas = {
    enterModule: vi.fn((module: ModuleKind, nodeId?: string) => { if (!moduleGroup(now, module)) return false; inside = module; calls.push(`进 ${module}${nodeId ? ` ${nodeId}` : ''}`); return true; }),
    leaveModule: vi.fn(() => { inside = null; calls.push('出'); }), currentModule: () => inside,
    collectModule: vi.fn(ids => { const { groups: next, result } = collectModule({ graph: from, groups: now }, ids); now = next; calls.push('收'); return result; }),
  };
  return { handle, calls, groups: () => now };
}

describe('“收成模块”“进到模块里”怎样算做到', () => {
  it('收成模块看画布上有没有；拆开了、撤销了，收过的还算，不催他再收', () => {
    expect(moduleDone(collect, sight())).toBe(false);
    expect(moduleDone(collect, sight(collected))).toBe(true);
    const released = releaseModule({ graph, groups: collected }, 'context');
    expect(moduleDone(collect, sight(released))).toBe(false);
    expect(moduleDone(collect, sight(released, ['collected:context']))).toBe(true);
  });
  it('进到模块里，进去就算；要他看过再回来的，出来了才算', () => {
    expect(moduleDone(enter, sight(collected))).toBe(false);
    expect(moduleDone(enter, sight(collected, ['entered:context']))).toBe(true);
    expect(moduleDone(visit, sight(collected, ['entered:context']))).toBe(false);
    expect(moduleDone(visit, sight(collected, ['entered:context', 'left:context']))).toBe(true);
    expect(moduleDone(enter, sight(collected, ['entered:tools']))).toBe(false);
  });
  it('要进的模块不在画布上：前面还有没做的“收成模块”，就等着；没有就不拦他', () => {
    expect(moduleGone(visit, [collect, visit], sight())).toBe(false);
    expect(moduleGone(visit, [collect, visit], sight(collected))).toBe(false);
    expect(moduleGone(visit, [collect, visit], sight([], ['collected:context']))).toBe(true);
    expect(moduleGone(enter, [undefined, enter], sight())).toBe(true);
    expect(moduleGone(collect, [collect], sight())).toBe(false);
  });
  it('收成过、进去过、出来过：发生的时候记下来，只记这个任务用得上的，记过的不再记', () => {
    const task = [collect, visit, undefined];
    expect(newMarks(task, sight(), null, null)).toEqual([]);
    expect(newMarks(task, sight(collected), null, null)).toEqual(['collected:context']);
    expect(newMarks(task, sight(collected, ['collected:context']), 'context', null)).toEqual(['entered:context']);
    expect(newMarks(task, sight(collected, ['collected:context', 'entered:context']), null, 'context')).toEqual(['left:context']);
    expect(newMarks([enter], sight(collected), null, 'context')).toEqual([]);
    expect(newMarks([undefined], sight(collected), 'context', null)).toEqual([]);
    expect(newMarks(task, sight(collected, ['collected:context']), 'tools', null)).toEqual([]);
  });
  it('进去过、人又在外面，就是出来了，不用看见他出来；没进去过的不算，进去就算的那种不记', () => {
    const inside = ['collected:context', 'entered:context'];
    expect(newMarks([collect, visit], sight(collected, inside), null, null)).toEqual(['left:context']);
    expect(newMarks([collect, visit], sight(collected, inside), 'tools', null)).toEqual(['left:context']);
    expect(newMarks([collect, visit], sight(collected, inside), 'context', null)).toEqual([]);
    expect(newMarks([collect, visit], sight(collected, ['collected:context']), null, null)).toEqual([]);
    expect(newMarks([visit], sight(collected, ['entered:tools']), null, null)).toEqual([]);
    expect(newMarks([collect, enter], sight(collected, inside), null, null)).toEqual([]);
  });
  it('只认自己记的那几样；从一步的 help 里挑得出模块的动作', () => {
    expect(['collected:context', 'entered:tools', 'left:compaction'].every(isModuleMark)).toBe(true);
    expect(['collected', 'entered:kitchen', 'seen:context', 'card-wires'].some(isModuleMark)).toBe(false);
    expect(moduleHelp(collect)).toBe(collect); expect(moduleHelp({ does: 'run' })).toBeUndefined(); expect(moduleHelp(undefined)).toBeUndefined();
  });
});

describe('在哪一层动手，先圈哪里', () => {
  it('人在外面圈要进的模块，人在里面圈“回到上一层”；在一层、说不准，都不圈', () => {
    expect(layerSpot('context', null, graph, collected)).toEqual({ nodeId: 'module-context', label: '双击进去' });
    const back = layerSpot(null, 'context', graph, collected)!;
    expect(back.label).toBe(''); expect(FOUR).not.toContain(back.nodeId);
    expect(layerSpot('context', 'context', graph, collected)).toBeNull(); expect(layerSpot(null, null, graph, collected)).toBeNull();
    expect(layerSpot(undefined, 'context', graph, collected)).toBeNull();
    expect(layerSpot('context', null, graph, [])).toBeNull();
  });
  it('收成模块在外面点；看过再回来的，进去过就该出来了', () => {
    expect(moduleLayer(collect, sight())).toBeNull(); expect(moduleLayer(enter, sight(collected))).toBe('context');
    expect(moduleLayer(visit, sight(collected))).toBe('context'); expect(moduleLayer(visit, sight(collected, ['entered:context']))).toBeNull();
  });
  it('要选的几样一起圈，点中一个少一个；选齐了轮到按钮', () => {
    expect(collectSpots(collect, graph, []).map(spot => spot.nodeId).sort()).toEqual([...FOUR].sort());
    expect(collectSpots(collect, graph, [])[0]).toMatchObject({ label: '按住 Shift 点它', pick: true });
    expect(collectSpots(collect, graph, FOUR.slice(0, 3)).map(spot => spot.nodeId)).toEqual([FOUR[3]]);
    expect(collectHint(collect, graph, FOUR.slice(0, 3))).toBeNull(); expect(collectHint(collect, graph, FOUR)).toEqual({ label: '点这里' });
    expect(collectHint(collect, demoGraph('connect-model'), [])).toBeNull();
    expect(collectSpots(enter, graph, [])).toEqual([]); expect(collectHint(undefined, graph, FOUR)).toBeNull();
  });
});

describe('替他做', () => {
  it('收成模块：和选中几样、点“收成模块”一样；人在别的模块里，先出来', () => {
    const page = canvas([]); helpModule(collect, page.handle, graph, sight());
    expect(page.calls).toEqual(['收']); expect(moduleGroup(page.groups(), 'context')?.nodeIds.slice().sort()).toEqual([...FOUR].sort());
  });
  it('进去看看再回来：按一下进去，再按一下出来，中间看得见里面', () => {
    const page = canvas(collected);
    helpModule(visit, page.handle, graph, sight(collected)); expect(page.handle.currentModule()).toBe('context');
    helpModule(visit, page.handle, graph, sight(collected, ['entered:context'])); expect(page.handle.currentModule()).toBeNull();
    expect(page.calls).toEqual(['进 context', '出']);
  });
  it('走到要动手的那一层：在外面就不用出来，说不准就不动', () => {
    const page = canvas(collected);
    goToLayer(page.handle, null); goToLayer(page.handle, undefined); goToLayer(null, 'context'); expect(page.calls).toEqual([]);
    goToLayer(page.handle, 'context', FOUR[0]); goToLayer(page.handle, null); expect(page.calls).toEqual([`进 context ${FOUR[0]}`, '出']);
  });
  it('画布还没装好，什么都不做', () => { expect(() => { helpModule(collect, null, graph, sight()); goToLayer(null, null); }).not.toThrow(); });
});

describe('替他接好以后，新放的卡归哪个模块', () => {
  const loop = demoGraph('build-loop'), at = (kind: string) => id(kind, loop);
  const tools = loop.nodes.filter(node => node.kind === 'tools.execute' || node.kind === 'round.append' && loop.edges.some(edge => edge.kind === 'data' && edge.to.nodeId === node.id && edge.from.nodeId === at('tools.execute'))).map(node => node.id);
  it('模块收着，新放的一张属于它，就收进去；别的留在外面', () => {
    const groups = collectModule({ graph: loop, groups: [] }, tools).groups;
    expect(moduleGroup(groups, 'tools')).toBeDefined();
    const after: CanvasGraph = { ...loop, nodes: [...loop.nodes, { id: 'save-new', kind: 'session.save', version: '2.0.0', config: {} }, { id: 'loose', kind: 'output', version: '2.0.0', config: {} }], edges: loop.edges.flatMap(edge => edge.kind === 'control' && edge.from.nodeId === tools.at(-1) ? [{ ...edge, to: { nodeId: 'save-new', port: 'enter' } }, { ...edge, id: `${edge.id}-2`, from: { nodeId: 'save-new', port: 'next' } }] : [edge]) };
    const next = adoptCards(loop, after, groups);
    expect(moduleGroup(next, 'tools')!.nodeIds).toEqual([...moduleGroup(groups, 'tools')!.nodeIds, 'save-new']);
  });
  it('没收着模块、没放新卡，组一动不动', () => {
    expect(adoptCards(loop, loop, [])).toEqual([]);
    const groups = collectModule({ graph: loop, groups: [] }, tools).groups; expect(adoptCards(loop, loop, groups)).toEqual(groups);
  });
});
