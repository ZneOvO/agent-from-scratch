// 第四关点了运行，错的那根线在模块外面：标在外面那张模块卡的那个口上，不标里面的卡（第七轮走查第 8 条，和“顺带试一下”）。
// 照画布上的样子断一根、接错一根，用真的编译查，看标在哪、怎么说。规矩本身在 ../session/module-faults.test.ts。
import { describe, expect, it } from 'vitest';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../../../packages/authoring/src';
import { CANVAS_COMPONENTS, createCapabilityRegistry, teachingComponentsForLevel } from '../../../../../packages/capabilities/src';
import { canvasFixedInput, publishedPackages } from '../../../../../packages/levels/src';
import { connectModuleWire, cutModuleWires, moduleHolding, moduleWireError, moduleWires } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../../packages/levels/src/module-wires';
import { MODULES, moduleCardId, moduleOfCard } from '../../../../../packages/levels/src/modules';
import { demoGraph } from '../../demo/graphs';
import { gatherModules } from '../../editor/modules';
import { placeProblems, portFaults, strayModuleWires } from './module-problems';

const registry = createCapabilityRegistry(), rulesOf = (id: string) => publishedPackages.find(item => item.level.id === id)!.level;
const compile = ({ graph }: ModuleBoard, level: 3 | 4 = 4) => compileCanvasForExecution(graph, { ...rulesOf(level === 3 ? 'call-tools' : 'build-loop').authoring.rules, availableCapabilities: teachingComponentsForLevel(level).map(c => ({ id: c.kind, version: c.version })), limits: canvasExplorationLimits(rulesOf(level === 3 ? 'call-tools' : 'build-loop').challenge.limits, level) }, registry,
  { fixedInput: canvasFixedInput('hello', []), bindingDescriptions: graph.bindings.filter(b => b.kind === 'model').map(b => ({ bindingId: b.bindingId, capabilities: { streaming: 'known' as const, toolCalls: 'known' as const, jsonOutput: 'known' as const }, diagnostics: [] })) }).diagnostics;
const graph = demoGraph('build-loop'), board: ModuleBoard = { graph, groups: gatherModules(graph, []) }, { groups } = board;
/** 点一次运行，画布上标出来的几处。 */
const run = (at: ModuleBoard) => { const found = compile(at); return placeProblems(at.graph, at.groups, found.length ? found : strayModuleWires(at.graph, at.groups)); };
const said = (at: ModuleBoard) => run(at).map(item => `${item.nodeId}${item.code === 'MODULE_PORT' ? `.${item.path.join('.')}：${item.message}` : `：${item.code}`}`);
const end = (text: string) => { const [nodeId, port] = text.split('.') as [string, string]; return { nodeId, port }; };
const cut = (from: string, to: string, at = board) => { const ids = moduleWires(at).wires.filter(wire => `${wire.from.nodeId}.${wire.from.port}` === from && `${wire.to.nodeId}.${wire.to.port}` === to).map(wire => wire.id); expect(ids).toHaveLength(1); return cutModuleWires(at, ids); };
/** 第二到第四关一个入口只收一根：新接的会把原来那根顶掉，和画布上一样。 */
const connect = (from: string, to: string, at = board) => connectModuleWire(at, { kind: 'control', from: end(from), to: end(to) }, { newId: () => `new-${from}-${to}` });

describe('外面断了线', () => {
  it('标外面那张模块卡和那个口，里面的卡不标', () => {
    expect(groups.map(item => item.module)).toEqual(['context', 'tools']); expect(run(board)).toEqual([]);
    expect(said(cut('call.toolRequests', 'module-tools.toolRequests'))).toEqual(['module-tools.toolRequests：“工具执行”的“工具请求”，外面还没接。']);
    expect(said(cut('predicate.true', 'module-tools.enter'))).toEqual(['module-tools.enter：“工具执行”的“进入”，外面还没接。']);
    expect(said(cut('module-tools.again', 'history.repeat'))).toEqual(['module-tools.again：“工具执行”的“再转一圈”，外面还没接。']);
    expect(portFaults(run(cut('call.toolRequests', 'module-tools.toolRequests')))).toEqual([{ nodeId: 'module-tools', port: 'toolRequests', message: '“工具执行”的“工具请求”，外面还没接。', inside: false }]);
  });
  it('收线的那张本来就在外面：照旧标它', () => {
    expect(said(cut('module-context.messages', 'history.initial'))).toEqual(['history：MISSING_INPUT']); expect(said(cut('call.text', 'output.text'))).toEqual(['output：OUTPUT_INPUT_EXCLUSIVE']);
  });
  it('外面每一根都断开一次、模块的执行线每一处都接错一次：没有一处标在模块里面，也没有一处放过去', () => {
    const inside: string[] = [], missed: string[] = []; let tried = 0;
    const outer = graph.nodes.filter(node => moduleHolding(groups, node.id) === null).flatMap(node => (CANVAS_COMPONENTS.find(item => item.kind === node.kind)?.ports ?? []).map(port => ({ nodeId: node.id, port: port.name, direction: port.direction })));
    const inputs = [...outer, ...groups.flatMap(group => MODULES[group.module!].ports.map(port => ({ nodeId: moduleCardId(group.module!), port: port.id, direction: port.direction })))].filter(item => item.direction === 'input');
    const check = (name: string, next: ModuleBoard) => { tried++; const found = run(next); if (!found.length) missed.push(name); for (const item of found) if (item.nodeId && moduleHolding(groups, item.nodeId)) inside.push(`${name} → ${item.nodeId}：${item.code}`); };
    for (const wire of moduleWires(board).wires.filter(item => item.inside === null)) {
      if (wire.to.nodeId !== 'call' || wire.to.port !== 'tools') check(`断开 ${wire.id}`, cutModuleWires(board, [wire.id])); // 工具定义不接也跑得起来
      if (wire.kind !== 'control' || !moduleOfCard(wire.from.nodeId) && !moduleOfCard(wire.to.nodeId)) continue;
      for (const { nodeId, port } of inputs) if (`${nodeId}.${port}` !== `${wire.to.nodeId}.${wire.to.port}` && !moduleWireError(board, { kind: wire.kind, from: wire.from, to: { nodeId, port } })) check(`${wire.from.nodeId}.${wire.from.port} 接到 ${nodeId}.${port}`, connect(`${wire.from.nodeId}.${wire.from.port}`, `${nodeId}.${port}`));
    }
    expect(tried).toBeGreaterThan(20); expect(inside).toEqual([]); expect(missed).toEqual([]);
  });
});
describe('“再转一圈”接错了地方', () => {
  const fix = '新添的几条没人收走。到外面，把它接到循环历史的“再次执行”。';
  it('接到 LLM Call、实际输出、“是否有工具请求”、循环历史的“进入”：标的是这根，说该接到哪', () => {
    expect(said(connect('module-tools.again', 'call.enter'))).toEqual([`module-tools.again：“再转一圈”接到了 LLM Call 的“进入”，${fix}`]);
    expect(said(connect('module-tools.again', 'output.enter'))).toEqual([`module-tools.again：“再转一圈”接到了实际输出的“进入”，${fix}`]);
    expect(said(connect('module-tools.again', 'predicate.enter'))).toEqual([`module-tools.again：“再转一圈”接到了“是否有工具请求”的“进入”，${fix}`]);
    expect(said(connect('module-tools.again', 'history.enter'))).toEqual([`module-tools.again：“再转一圈”接到了循环历史的“进入”，${fix}`]);
  });
  it('两根对调，编译查得过：点运行照样标出来', () => {
    const swapped = connect('predicate.false', 'history.repeat', connect('module-tools.again', 'output.enter'));
    expect(compile(swapped)).toEqual([]); expect(said(swapped)).toEqual([`module-tools.again：“再转一圈”接到了实际输出的“进入”，${fix}`]);
  });
});
describe('两张卡之间的执行线断了', () => {
  /** 标在哪张卡上、怎么说。 */
  const gaps = (at: ModuleBoard, level: 3 | 4 = 4) => placeProblems(at.graph, at.groups, compile(at, level)).map(item => `${item.nodeId}.${item.path.at(-1)}：${item.message}`);
  it('断在模块里面：标里面空着“继续”的那张，说在哪个模块里、该接到哪；不标外面的循环历史', () => {
    const at = cut('tool.next', 'got.enter'); expect(compile(at).map(item => item.nodeId)).toEqual(['history']); // 编译报的是循环历史
    expect(gaps(at)).toEqual(['tool.next：“工具执行”里的“Tool Use”的“继续”还没接到下一个组件。把它接到“更新本轮上下文”的“进入”，那个口空着。']);
    expect(portFaults(placeProblems(at.graph, at.groups, compile(at)))).toEqual([]);
  });
  it('里面跳过了一张：说的是被跳过的那张，前后都没接', () => {
    expect(gaps(connect('tool.next', 'module-tools.again'))).toEqual(['got.next：“工具执行”里的更新本轮上下文的“继续”没接执行线，“进入”也没接，走不到它。']);
  });
  it('断在外面：标前一张；“再转一圈”接错了、照提示改回去以后，剩下的就差“循环历史 → LLM Call”这一根', () => {
    const fixed = connect('module-tools.again', 'history.repeat', connect('module-tools.again', 'call.enter')), told = ['history.next：“循环历史”的“继续”还没接到下一个组件。把它接到“LLM Call”的“进入”，那个口空着。'];
    expect(gaps(fixed)).toEqual(told); expect(gaps(cut('history.next', 'call.enter'))).toEqual(told); expect(compile(connect('history.next', 'call.enter', fixed))).toEqual([]);
    expect(gaps(cut('predicate.false', 'output.enter'))).toEqual(['predicate.false：“是否有工具请求”的“无请求”还没接到下一个组件。把它接到“实际输出”的“进入”，那个口空着。']);
  });
  it('断了好几根：一处一条，不猜该接到哪；一头空着的都没有，照编译的说', () => {
    expect(gaps(cut('tool.next', 'got.enter', cut('history.next', 'call.enter')))).toEqual(['tool.next：“工具执行”里的“Tool Use”的“继续”还没接到下一个组件。', 'history.next：“循环历史”的“继续”还没接到下一个组件。']);
    const at = connect('predicate.false', 'call.enter', connect('history.next', 'output.enter')), found = compile(at); expect(found.length).toBeGreaterThan(0); expect(placeProblems(at.graph, at.groups, found)).toEqual(found);
  });
  it('第三关收着的只有“上下文组装”，里面没有执行线；外面只接了一半的，也说清差哪一根', () => {
    const third = demoGraph('call-tools'), whole: ModuleBoard = { graph: third, groups: gatherModules(third, []) }; expect(whole.groups.map(item => item.module)).toEqual(['context']); expect(compile(whole, 3)).toEqual([]);
    expect(gaps(cut('tool.next', 'output.enter', whole), 3)).toEqual(['tool.next：“Tool Use”的“继续”还没接到下一个组件。把它接到“实际输出”的“进入”，那个口空着。']);
    expect(gaps(cut('call.next', 'tool.enter', whole), 3)).toEqual(['call.next：“LLM Call”的“继续”还没接到下一个组件。把它接到“Tool Use”的“进入”，那个口空着。']);
  });
  it('一个模块都没收：也标空着“继续”的那张；两张“更新本轮上下文”，说清是接在谁后面的那张；起过名字的用起的名字', () => {
    const loose: ModuleBoard = { graph, groups: [] }, third: ModuleBoard = { graph: demoGraph('call-tools'), groups: [] };
    expect(gaps(cut('tool.next', 'got.enter', loose))).toEqual(['tool.next：“Tool Use”的“继续”还没接到下一个组件。把它接到“更新本轮上下文”的“进入”，那个口空着。']);
    expect(gaps(cut('said.next', 'predicate.enter', loose))).toEqual(['said.next：更新本轮上下文（接在“LLM Call”后面）的“继续”还没接到下一个组件。把它接到“是否有工具请求”的“进入”，那个口空着。']);
    expect(gaps(cut('got.next', 'history.repeat', loose))).toEqual(['got.next：更新本轮上下文（接在“Tool Use”后面）的“继续”还没接到下一个组件。把它接到“循环历史”的“再次执行”，那个口空着。']);
    expect(gaps(cut('tool.next', 'output.enter', third), 3)).toEqual(['tool.next：“Tool Use”的“继续”还没接到下一个组件。把它接到“实际输出”的“进入”，那个口空着。']);
    expect(gaps(cut('said.next', 'predicate.enter'))[0]).toMatch(/^said\.next：外面的更新本轮上下文的“继续”/);
    const at = cut('tool.next', 'got.enter'); expect(placeProblems(at.graph, at.groups, compile(at), { tool: '跑腿', got: '记结果' }).map(item => item.message)).toEqual(['“工具执行”里的“跑腿”的“继续”还没接到下一个组件。把它接到“记结果”的“进入”，那个口空着。']);
  });
});
describe('错在里面的', () => {
  it('漏在里面：标在模块卡的口上，写明是里面，点它就进去；卡接卡的照旧标里面那张', () => {
    expect(said(cut('module-tools.enter', 'tool.enter'))).toEqual(['module-tools.enter.inside：“工具执行”的“进入”，里面还没用上。']);
    expect(said(cut('compose.messages', 'module-context.messages'))).toEqual(['module-context.messages.inside：“上下文组装”的“消息列表”，里面还没接。']);
    expect(said(cut('got.next', 'module-tools.again'))).toEqual(['module-tools.again.inside：“工具执行”的“再转一圈”，里面还没接。']);
    expect(portFaults(run(cut('got.next', 'module-tools.again')))[0]!.inside).toBe(true);
    expect(said(cut('tool.results', 'got.content'))).toEqual(['got：MISSING_INPUT']); expect(said(cut('module-tools.toolRequests', 'tool.toolRequests'))).toEqual(['tool：MISSING_INPUT']); expect(said(cut('current.text', 'compose.currentInput'))).toEqual(['compose：MISSING_INPUT']);
  });
  it('没收成模块的，漏了数据线，编译怎么报就怎么标；刚才标在模块卡上的，模块撤销了就不留着', () => {
    const loose = { ...cut('call.toolRequests', 'module-tools.toolRequests'), groups: [] }, found = compile(loose); expect(found.map(item => item.nodeId)).toEqual(['tool']); expect(placeProblems(loose.graph, [], found)).toEqual(found);
    const swapped = connect('predicate.false', 'history.repeat', connect('module-tools.again', 'output.enter')); expect(placeProblems(swapped.graph, [], strayModuleWires(swapped.graph, groups))).toEqual([]);
  });
});
