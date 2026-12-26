import { describe, expect, it, vi } from 'vitest';
import { MODULE_KINDS } from '@agent-learning/contracts';
import type { CanvasGraph, CanvasModule, ModuleKind, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, memoryReference, skillsReference } from '../../../../../packages/levels/src';
import { moduleParts } from '../../../../../packages/levels/src/modules';
import { foldSession } from '../../editor/session-canvas/fold';
import { wiredTo } from '../../editor/session-canvas/harness/fixture';
import { demoGraph } from '../../demo/graphs';
import { collectModule, keptModule } from '../../editor/modules';
import { adoptCards, collectHint, collectSpots, goToLayer, helpModule, isModuleMark, layerSpot, moduleDone, moduleGone, moduleHelp, moduleLayer, newMarks } from './module-steps';
import type { ModuleCanvas, ModuleHelp } from './module-steps';

const graph = demoGraph('compose-messages');
const id = (kind: string, from: CanvasGraph = graph) => from.nodes.find(node => node.kind === kind)!.id;
const FOUR = ['system.prompt', 'input.history', 'input.current', 'messages.build'].map(kind => id(kind));
const collect: ModuleHelp = { does: 'collect', module: 'context' }, enter: ModuleHelp = { does: 'enter', module: 'context' }, visit: ModuleHelp = { ...enter, back: true };
const collected = collectModule({ graph, groups: [] }, FOUR).groups;
const sight = (groups: readonly CanvasModule[] = [], marks: readonly string[] = []) => ({ groups, marks });
/** 只记叫了什么的画布。进出照真的来，收成模块照真的认。 */
function canvas(groups: readonly CanvasModule[], from: CanvasGraph = graph) {
  let inside: ModuleKind | null = null, now = groups;
  const calls: string[] = [];
  const handle: ModuleCanvas = {
    enterModule: vi.fn((module: ModuleKind, nodeId?: string) => { if (!keptModule(now, module)) return false; inside = module; calls.push(`进 ${module}${nodeId ? ` ${nodeId}` : ''}`); return true; }),
    leaveModule: vi.fn(() => { inside = null; calls.push('出'); }), currentModule: () => inside,
    collectModule: vi.fn(ids => { const { groups: next, result } = collectModule({ graph: from, groups: now }, ids); now = next; calls.push('收'); return result; }),
  };
  return { handle, calls, groups: () => now };
}

describe('“收成模块”“进到模块里”怎样算做到', () => {
  it('收成模块只看画布上有没有：收完又撤销了，退回没做', () => {
    expect(moduleDone(collect, sight())).toBe(false);
    expect(moduleDone(collect, sight(collected))).toBe(true);
    expect(moduleDone(collect, sight([], ['entered:context', 'left:context']))).toBe(false);
  });
  it('进到模块里，进去就算；要他看过再回来的，出来了才算', () => {
    expect(moduleDone(enter, sight(collected))).toBe(false);
    expect(moduleDone(enter, sight(collected, ['entered:context']))).toBe(true);
    expect(moduleDone(visit, sight(collected, ['entered:context']))).toBe(false);
    expect(moduleDone(visit, sight(collected, ['entered:context', 'left:context']))).toBe(true);
    expect(moduleDone(enter, sight(collected, ['entered:tools']))).toBe(false);
  });
  it('要进的模块不在画布上（里面删光了）：这个任务里有“收成模块”，就再收一次；没有就不拦他', () => {
    expect(moduleGone(visit, [collect, visit], sight())).toBe(false);
    expect(moduleGone(visit, [collect, visit], sight(collected))).toBe(false);
    expect(moduleGone(enter, [undefined, enter], sight())).toBe(true);
    expect(moduleGone(collect, [collect], sight())).toBe(false);
  });
  it('进去过、出来过：发生的时候记下来，只记这个任务用得上的，记过的不再记', () => {
    const task = [collect, visit, undefined];
    expect(newMarks(task, sight(), null, null)).toEqual([]);
    expect(newMarks(task, sight(collected), null, null)).toEqual([]);
    expect(newMarks(task, sight(collected), 'context', null)).toEqual(['entered:context']);
    expect(newMarks(task, sight(collected, ['entered:context']), null, 'context')).toEqual(['left:context']);
    expect(newMarks([enter], sight(collected), null, 'context')).toEqual([]);
    expect(newMarks([undefined], sight(collected), 'context', null)).toEqual([]);
    expect(newMarks(task, sight(collected), 'tools', null)).toEqual([]);
  });
  it('进去过、人又在外面，就是出来了，不用看见他出来；没进去过的不算，进去就算的那种不记', () => {
    const inside = ['entered:context'];
    expect(newMarks([collect, visit], sight(collected, inside), null, null)).toEqual(['left:context']);
    expect(newMarks([collect, visit], sight(collected, inside), 'tools', null)).toEqual(['left:context']);
    expect(newMarks([collect, visit], sight(collected, inside), 'context', null)).toEqual([]);
    expect(newMarks([collect, visit], sight(collected), null, null)).toEqual([]);
    expect(newMarks([visit], sight(collected, ['entered:tools']), null, null)).toEqual([]);
    expect(newMarks([collect, enter], sight(collected, inside), null, null)).toEqual([]);
  });
  it('只认自己记的那几样；从一步的 help 里挑得出模块的动作', () => {
    expect(['entered:tools', 'left:compaction'].every(isModuleMark)).toBe(true);
    expect(['collected:context', 'entered:kitchen', 'seen:context', 'card-wires'].some(isModuleMark)).toBe(false);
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
    // 轮到这一步，按钮就摆出来：没选齐时不挂牌子。
    expect(collectHint(collect, graph, [])).toEqual({ label: '' }); expect(collectHint(collect, graph, FOUR.slice(0, 3))).toEqual({ label: '' }); expect(collectHint(collect, graph, FOUR)).toEqual({ label: '点这里' });
    expect(collectHint(collect, demoGraph('connect-model'), [])).toBeNull();
    expect(collectSpots(enter, graph, [])).toEqual([]); expect(collectHint(undefined, graph, FOUR)).toBeNull();
  });
  it('四个模块都一样：多选了别的，先只圈多选的，叫他放掉，不挂“点这里”；放掉了再接着圈没选的。没接线的备料选不选都行', () => {
    const nine = foldSession(codingReference(memoryReference(skillsReference(contextReference(wiredTo(5) as SolutionSpec, 5), 3), 4), 5));
    for (const module of MODULE_KINDS) {
      const help = { does: 'collect', module } as const, { needed } = moduleParts(nine, module), other = nine.nodes.find(node => node.kind === 'branch.tools')!.id, call = nine.nodes.find(node => node.kind === 'llm.call' && !needed.includes(node.id))!.id;
      expect(needed.length, module).toBeGreaterThan(1); expect(collectHint(help, nine, needed), module).toEqual({ label: '点这里' });
      expect(collectSpots(help, nine, [call, ...needed]), module).toEqual([{ nodeId: call, label: '它也选上了，按住 Shift 再点它一下', pick: true }]); expect(collectHint(help, nine, [call, ...needed]), module).toEqual({ label: '' });
      expect(collectSpots(help, nine, [call, other, needed[0]!]).map(spot => spot.nodeId).sort(), module).toEqual([call, other].sort());
      expect(collectSpots(help, nine, [needed[0]!]).map(spot => spot.nodeId), module).toEqual(needed.slice(1));
      // 一样都还没点：上一步留下的选中先不提，照样圈要点的几样。
      expect(collectSpots(help, nine, [call]).map(spot => spot.nodeId), module).toEqual(needed);
    }
    const spare = { ...graph, nodes: [...graph.nodes, { ...graph.nodes.find(node => node.kind === 'system.prompt')!, id: 'spare' }] };
    expect(collectSpots(collect, spare, [...FOUR, 'spare'])).toEqual([]); expect(collectHint(collect, spare, [...FOUR, 'spare'])).toEqual({ label: '点这里' });
  });
});

describe('替他做', () => {
  it('收成模块：和选中几样、点“收成模块”一样；人在别的模块里，先出来', () => {
    const page = canvas([]); helpModule(collect, page.handle, graph, sight());
    expect(page.calls).toEqual(['收']); expect(keptModule(page.groups(), 'context')?.nodeIds.slice().sort()).toEqual([...FOUR].sort());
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
    expect(keptModule(groups, 'tools')).toBeDefined();
    const after: CanvasGraph = { ...loop, nodes: [...loop.nodes, { id: 'save-new', kind: 'session.save', version: '2.0.0', config: {} }, { id: 'loose', kind: 'output', version: '2.0.0', config: {} }], edges: loop.edges.flatMap(edge => edge.kind === 'control' && edge.from.nodeId === tools.at(-1) ? [{ ...edge, to: { nodeId: 'save-new', port: 'enter' } }, { ...edge, id: `${edge.id}-2`, from: { nodeId: 'save-new', port: 'next' } }] : [edge]) };
    const next = adoptCards(loop, after, groups);
    expect(keptModule(next, 'tools')!.nodeIds).toEqual([...keptModule(groups, 'tools')!.nodeIds, 'save-new']);
  });
  it('没收着模块、没放新卡，组一动不动', () => {
    expect(adoptCards(loop, loop, [])).toEqual([]);
    const groups = collectModule({ graph: loop, groups: [] }, tools).groups; expect(adoptCards(loop, loop, groups)).toEqual(groups);
  });
});
