// 第四关的引导：照着每一步的“帮我做”从第三关的方案一路做到通关，每个任务结束时的图都要编得过；再看插步、问题清单和每个任务对着哪道题。
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { CanvasGraph, ExecutionEvidence } from '@agent-learning/contracts';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../../../packages/authoring/src';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../../../../packages/capabilities/src';
import { FORWARDING, LOOP_LETTERS, RENEWAL_LETTER, canvasFixedInput, getCanvasTaskSet, publishedPackages } from '../../../../../packages/levels/src';
import { demoGraph } from '../../demo/graphs';
import { gatherModules } from '../../editor/modules';
import { defaultConfig } from '../../editor/sharedcanvas';
import { CONTROLS_TAUGHT, portTaught } from '../../editor/sharedcanvas/visual-model';
import { GUIDE_START, STRIP_HINT, flows, guideView, nextWire, pickNode, portLevel, stepWire, taskCount, taskName, wired } from './guide';
import type { GuideProgress, GuideSituation, GuideWire } from './guide';
import { guidedLevel, taskTarget } from './index';
import { LOOP_CHAIN } from './level-04';
import { followNote, noReference, referenceNote, referencePassage, secondRequestPassage } from './level-04-notes';
import { stepSpot } from './spotlight';
import { runTrouble } from './trouble';

const four = guidedLevel('build-loop')!, set = getCanvasTaskSet('build-loop')!;
const CONTROL = new Set(['enter', 'next', 'true', 'false', 'repeat']);
const at = (task: number, change: Partial<GuideProgress> = {}): GuideProgress => ({ ...GUIDE_START, task, ...change });
const now = (graph: CanvasGraph, change: Partial<GuideSituation> = {}): GuideSituation => ({ graph, connected: true, hired: true, inspected: null, passed: false, finished: false, system: '', staff: '小满', history: 0, tried: [], tool: true, groups: [], ...change });
const urls = (text: string) => text.match(/https:\/\/yizhan\.example\/[a-zA-Z0-9/_-]+/g) ?? [];
const kindOf = (graph: CanvasGraph, nodeId: string) => graph.nodes.find(node => node.id === nodeId)?.kind;

/** 接一根线：输入端口上原来的线换掉；执行线的出口也只留一根。和画布上接线一样。 */
function connect(graph: CanvasGraph, { from, to }: GuideWire): CanvasGraph {
  const source = pickNode(graph, from)!, target = pickNode(graph, to)!, kind = CONTROL.has(to.port) ? 'control' as const : 'data' as const;
  const edges = graph.edges.filter(edge => !(edge.to.nodeId === target && edge.to.port === to.port) && !(kind === 'control' && edge.kind === 'control' && edge.from.nodeId === source && edge.from.port === from.port));
  return { ...graph, edges: [...edges, { id: `${source}.${from.port}-${target}.${to.port}`, kind, from: { nodeId: source, port: from.port }, to: { nodeId: target, port: to.port } }] };
}
/** 按这一步的“帮我做”改图；要运行、要看的步骤改situation。 */
function help(situation: GuideSituation, progress: GuideProgress): [GuideSituation, string] {
  const view = guideView(four, progress, situation), entry = view.steps[view.at];
  if (!entry) return [situation, 'done'];
  const { step } = entry, graph = situation.graph, h = step.help;
  if (h.does === 'add') {
    const missing = [...h.kinds]; for (const node of graph.nodes) { const at = missing.indexOf(node.kind); if (at >= 0) missing.splice(at, 1); }
    return [{ ...situation, graph: { ...graph, nodes: [...graph.nodes, ...missing.map((kind, index) => ({ id: `${kind}-${graph.nodes.length + index}`, kind, version: '2.0.0' as const, config: defaultConfig(kind) }))] } }, step.id];
  }
  if (h.does === 'wire' || h.does === 'chain') return [{ ...situation, graph: connect(graph, stepWire(step, graph)!) }, step.id];
  if (h.does === 'unwire') return [{ ...situation, graph: { ...graph, edges: graph.edges.filter(edge => !(edge.kind === 'data' && edge.to.port === h.port.port && graph.nodes.find(node => node.id === edge.to.nodeId)?.kind === h.port.kind)) } }, step.id];
  if (h.does === 'run') return [step.trial ? { ...situation, tried: [...situation.tried, step.trial.key] } : { ...situation, passed: true }, step.id];
  // 要亲眼看一处的步骤：记下看过哪一处；别的“看一看”照旧。
  if (h.does === 'open' || h.does === 'results') return [{ ...situation, seen: [...(situation.seen ?? []), step.look!.id] }, step.id];
  if (h.does === 'finish') return [{ ...situation, finished: true }, step.id];
  // 收成模块只改画面，图不动。
  if (h.does === 'collect') return [{ ...situation, groups: gatherModules(graph, situation.groups) }, step.id];
  throw Error(`第四关不该有这种帮忙：${h.does}`);
}
/** 一个任务从头做到底，记下走过的步骤。 */
function walk(task: number, situation: GuideSituation): [GuideSituation, string[]] {
  const seen: string[] = [];
  for (let i = 0; i < 40; i++) { const [next, stepId] = help(situation, at(task)); if (stepId === 'done') return [next, seen]; seen.push(stepId); situation = next; }
  throw Error(`任务 ${task} 走不完：${seen.join(', ')}`);
}
const registry = createCapabilityRegistry(), rules = publishedPackages.find(item => item.level.id === 'build-loop')!.level;
function compiles(graph: CanvasGraph) {
  const result = compileCanvasForExecution(graph, { ...rules.authoring.rules, availableCapabilities: teachingComponentsForLevel(4).map(c => ({ id: c.kind, version: c.version })), limits: canvasExplorationLimits(rules.challenge.limits, 4) }, registry,
    { fixedInput: canvasFixedInput('hello', []), bindingDescriptions: graph.bindings.filter(b => b.kind === 'model').map(b => ({ bindingId: b.bindingId, capabilities: { streaming: 'known' as const, toolCalls: 'known' as const, jsonOutput: 'known' as const }, diagnostics: [] })) });
  return result.ok ? [] : result.diagnostics.filter(d => d.severity === 'error').map(d => d.code);
}

/** 画布上有哪几根执行线。 */
const controls = (graph: CanvasGraph) => graph.edges.filter(edge => edge.kind === 'control').map(edge => `${kindOf(graph, edge.from.nodeId)}.${edge.from.port}>${kindOf(graph, edge.to.nodeId)}.${edge.to.port}`).sort();
const CARRIED = ['llm.call.next>tools.execute.enter', 'tools.execute.next>output.enter'];

it('第四关“帮我做”：从第三关的方案出发，一步步做到通关；任务 1 从直线到判断再到循环，最后正好 7 根', () => {
  let situation = now(demoGraph('call-tools')), steps: string[];
  expect(controls(situation.graph)).toEqual(CARRIED); expect(compiles(situation.graph)).toEqual([]);
  [situation, steps] = walk(1, situation); expect(steps).toEqual(['try-moving', 'find-reference', 'look']);
  [situation, steps] = walk(2, { ...situation, passed: false, seen: [] });
  expect(steps).toEqual([
    'add-first', 'wire-response', 'chain-said', 'chain-use',
    'add-result', 'wire-result', 'chain-got', 'chain-out', 'try-log', 'see-log',
    'add-branch', 'wire-requests', 'chain-decide', 'chain-yes', 'unwire-results', 'wire-answer', 'chain-no',
    'add-history', 'wire-initial', 'wire-loop-model', 'chain-loop', 'wire-update', 'chain-repeat', 'run', 'see-seen',
  ]);
  expect(four.tasks[1]!.steps.flatMap(step => step.section ? [step.section.title] : [])).toEqual(['先记下她要查什么', '再记下取回的资料', '什么时候还要去查？', '带着资料再叫她一次']);
  expect(compiles(situation.graph)).toEqual([]); expect(flows(situation.graph)).toBe(true);
  // 只有做事的组件接执行线：7 根，没有一根碰到只给数据的组件。她说完更新一次，资料取回来再更新一次。
  expect(controls(situation.graph)).toEqual(['branch.tools.false>output.enter', 'branch.tools.true>tools.execute.enter', 'history.loop.next>llm.call.enter', 'llm.call.next>round.append.enter', 'round.append.next>branch.tools.enter', 'round.append.next>history.loop.repeat', 'tools.execute.next>round.append.enter']);
  const built = situation.graph;
  [situation, steps] = walk(3, { ...situation, passed: false, seen: [] }); expect(steps).toEqual(['run', 'see-second']);
  [situation, steps] = walk(4, { ...situation, passed: false, seen: [] }); expect(steps).toEqual(['collect', 'run', 'finish']);
  // 任务 1 搭好以后，后面两个任务一根线都不动。
  expect(situation.graph).toEqual(built);
  expect(situation.graph.nodes.map(node => node.kind).sort()).toEqual(['branch.tools', 'history.loop', 'input.current', 'input.history', 'llm.call', 'messages.build', 'output', 'round.append', 'round.append', 'round.context', 'system.prompt', 'tools.define', 'tools.execute'].sort());
});

it('第四关插步：任务 1 里断了线，变回那一步没做到；任务 2 起少了组件、断了线、又直通了出口，都插对的那一步', () => {
  let situation = now(demoGraph('call-tools'));
  for (const task of [1, 2]) [situation] = walk(task, { ...situation, passed: false, seen: [] });
  const built = situation.graph, current = (task: number, graph: CanvasGraph) => { const view = guideView(four, at(task), now(graph)); return view.steps[view.at]?.step.id ?? 'done'; };
  const without = (...kinds: string[]): CanvasGraph => { const gone = new Set(built.nodes.filter(node => kinds.includes(node.kind)).map(node => node.id)); return { ...built, nodes: built.nodes.filter(node => !gone.has(node.id)), edges: built.edges.filter(edge => !gone.has(edge.from.nodeId) && !gone.has(edge.to.nodeId)) }; };
  const cut = (kind: string, name: string): CanvasGraph => ({ ...built, edges: built.edges.filter(edge => !(edge.to.port === name && kindOf(built, edge.to.nodeId) === kind)) });
  expect(four.repairs.some(step => step.id === 'repair-entry')).toBe(false);
  expect(current(3, built)).toBe('run');
  // 少哪一张就回到介绍它的步骤。只剩下记工具结果的那张，单独补第一张。
  const spare = built.nodes.find(node => node.kind === 'round.append')!.id, single = { ...built, nodes: built.nodes.filter(node => node.id !== spare), edges: built.edges.filter(edge => edge.from.nodeId !== spare && edge.to.nodeId !== spare) };
  expect([current(2, single), current(3, single)]).toEqual(['repair-first', 'repair-loop-parts']);
  for (const [kind, id] of [['round.context', 'add-first'], ['round.append', 'add-first'], ['branch.tools', 'add-branch'], ['history.loop', 'add-history']] as const) {
    expect(current(2, without(kind))).toBe(id); expect(current(3, without(kind))).toBe('repair-loop-parts'); expect(current(4, without(kind))).toBe('repair-loop-parts');
  }
  // 七根数据线，断一根插一步；任务 1 里就是那一步变回没做到。
  const wires: [kind: string, name: string, repair: string, step: string][] = [
    ['history.loop', 'initial', 'repair-loop-0', 'wire-initial'], ['llm.call', 'messages', 'repair-loop-1', 'wire-loop-model'], ['history.loop', 'update', 'repair-loop-2', 'wire-update'],
    ['output', 'text', 'repair-loop-5', 'wire-answer'], ['branch.tools', 'toolRequests', 'repair-loop-6', 'wire-requests'],
  ];
  for (const [kind, name, repair, step] of wires) { expect(current(3, cut(kind, name)), `${kind}.${name}`).toBe(repair); expect(current(2, cut(kind, name)), `${kind}.${name}`).toBe(step); }
  // 两张“更新”各断一根：她的话那张、工具结果那张，说得清是哪一张。
  const unfed = (from: string): CanvasGraph => ({ ...built, edges: built.edges.filter(edge => !(edge.to.port === 'content' && kindOf(built, edge.from.nodeId) === from)) });
  expect([current(3, unfed('llm.call')), current(3, unfed('tools.execute'))]).toEqual(['repair-loop-3', 'repair-loop-4']); expect([current(2, unfed('llm.call')), current(2, unfed('tools.execute'))]).toEqual(['wire-response', 'wire-result']);
  // Tool Use 又直通了出口。
  const straight = connect(built, { from: { kind: 'tools.execute', port: 'results' }, to: { kind: 'output', port: 'toolResults' } });
  expect(current(3, straight)).toBe('repair-unwire-results'); expect(current(2, straight)).toBe('unwire-results');
  // 任务 1 里数据线接好了、执行线还没接：直接接，不用先运行一次。
  const unchained = { ...built, edges: built.edges.filter(edge => edge.kind !== 'control') };
  expect(current(2, unchained)).toBe('chain-said');
  expect(current(3, unchained)).toBe('repair-chain');
  expect(current(3, cut('output', 'enter'))).toBe('repair-chain');
  expect(current(3, cut('history.loop', 'repeat'))).toBe('repair-chain'); expect(current(2, cut('history.loop', 'repeat'))).toBe('chain-repeat');
  // 旧的“历史回传连到出口”没有了，也就没有拆它的那一步。
  expect(four.repairs.some(step => step.id === 'repair-unwire-messages')).toBe(false);
});

it('导入带着第三关的两根执行线：断了一根，先接回去再跑；一根都没有的照旧能跑，不插步；进了任务 1 就不再管它们', () => {
  const carried = demoGraph('call-tools'), current = (task: number, graph: CanvasGraph) => { const view = guideView(four, at(task), now(graph)); return view.steps[view.at]?.step.id ?? 'done'; };
  const without = (...ids: string[]): CanvasGraph => ({ ...carried, edges: carried.edges.filter(edge => !ids.includes(edge.id)) }), broken = [without('c-call-tool'), without('c-tool-output')], none = without('c-call-tool', 'c-tool-output');
  expect(current(1, carried)).toBe('try-moving'); expect([none, carried].map(compiles)).toEqual([[], []]);
  for (const graph of broken) {
    expect(compiles(graph)).toContain('CANVAS_ENTRY_MULTIPLE'); expect(current(1, graph)).toBe('repair-carried-chain');
    const [fixed, stepId] = help(now(graph), at(1)); expect(stepId).toBe('repair-carried-chain'); expect(controls(fixed.graph)).toEqual(CARRIED); expect(current(1, fixed.graph)).toBe('try-moving');
    expect(current(2, graph)).toBe('add-first');
  }
  expect(current(1, none)).toBe('try-moving');
  // 讲过的那张卡，没看过的人在接执行线那一步补弹一次；这一步说清第三关那两根不用删。
  const chain = four.tasks[1]!.steps.find(step => step.id === 'chain-said')!; expect(chain.card).toBe('wires'); expect(chain.lead).toContain('直达 Tool Use 的执行线会自动换掉');
  expect(four.tasks.flatMap(task => task.steps).filter(step => step.card)).toHaveLength(1);
});

it('记下请求、记下结果两段都能单独跑，看到记录以后才引入判断，接好出口才引入循环', () => {
  let situation = now(demoGraph('call-tools'));
  const view = () => guideView(four, at(2), situation);
  const next = (id: string) => {
    const current = view(), step = current.steps[current.at]!.step;
    expect(step.id).toBe(id);
    expect((step.brief ?? step.hint).length, step.id).toBeLessThanOrEqual(STRIP_HINT);
    [situation] = help(situation, at(2));
  };
  const start = view().task.opens;
  expect(start).toContain('round.context'); expect(start).toContain('round.append');
  expect(start).not.toContain('history.loop'); expect(start).not.toContain('branch.tools');
  for (const id of ['add-first', 'wire-response', 'chain-said', 'chain-use']) next(id);
  expect(view().section).toMatchObject({ number: 2, start: 4, end: 10 });
  expect(compiles(situation.graph)).toEqual([]); expect(flows(situation.graph)).toBe(true);
  expect(controls(situation.graph)).toEqual(['llm.call.next>round.append.enter', 'round.append.next>tools.execute.enter', 'tools.execute.next>output.enter']);
  for (const id of ['add-result', 'wire-result', 'chain-got', 'chain-out']) next(id);
  expect(compiles(situation.graph)).toEqual([]); expect(flows(situation.graph)).toBe(true);
  expect(controls(situation.graph)).toEqual(['llm.call.next>round.append.enter', 'round.append.next>output.enter', 'round.append.next>tools.execute.enter', 'tools.execute.next>round.append.enter']);
  const straight = situation.graph;
  expect(view().steps[view().at]!.step.trial?.key).toBe('round-log');
  next('try-log'); expect(view().task.opens).not.toContain('branch.tools');
  next('see-log'); expect(view().task.opens).toContain('branch.tools'); expect(view().task.opens).not.toContain('history.loop');
  for (const id of ['add-branch', 'wire-requests', 'chain-decide', 'chain-yes', 'unwire-results', 'wire-answer', 'chain-no']) next(id);
  expect(view().task.opens).toContain('history.loop');
  for (const id of ['add-history', 'wire-initial', 'wire-loop-model', 'chain-loop', 'wire-update', 'chain-repeat']) next(id);
  expect(LOOP_CHAIN.every(line => wired(situation.graph, line))).toBe(true);
  expect(controls(straight).filter(item => controls(situation.graph).includes(item))).toHaveLength(2);
  // 旧草稿没有新试跑的记录，已经搭好的循环无需拆掉。
  situation = now(situation.graph);
  expect(view().steps[view().at]!.step.id).toBe('run');
  next('run'); next('see-seen'); expect(view().at).toBe(-1);
});

it('两张“更新本轮上下文”分得清：接串了不打勾，只亮说的那一张', () => {
  let situation = now(demoGraph('call-tools')); for (const task of [1, 2]) [situation] = walk(task, { ...situation, passed: false, seen: [] });
  const built = situation.graph, chain = four.tasks[1]!.steps.find(step => step.id === 'chain-said')!, repeat = four.tasks[1]!.steps.find(step => step.id === 'chain-repeat')!;
  const fedBy = (kind: string) => built.nodes.find(node => node.kind === 'round.append' && built.edges.some(edge => edge.to.nodeId === node.id && edge.to.port === 'content' && kindOf(built, edge.from.nodeId) === kind))!.id;
  const said = fedBy('llm.call'), got = fedBy('tools.execute'); expect(said).not.toBe(got);
  // 数据线都对，执行线接反：她说完去了收工具结果的那张，资料取回来去了收她的话的那张。
  const swap = (nodeId: string) => nodeId === said ? got : nodeId === got ? said : nodeId;
  const crossed: CanvasGraph = { ...built, edges: built.edges.map(edge => edge.kind === 'control' ? { ...edge, from: { ...edge.from, nodeId: swap(edge.from.nodeId) }, to: { ...edge.to, nodeId: swap(edge.to.nodeId) } } : edge) };
  expect(flows(crossed)).toBe(true); expect(compiles(crossed)).toContain('INPUT_NOT_AVAILABLE');
  const at2 = guideView(four, at(2), now(crossed)); expect(at2.steps[at2.at]!.step.id).toBe('chain-said'); expect(wired(crossed, repeat.wire!)).toBe(false);
  // 该亮的是收着她的话的那一张，不是两张都亮。
  expect(stepWire(chain, crossed)).toMatchObject({ from: { kind: 'llm.call', port: 'next' }, to: { kind: 'round.append', port: 'enter', nodeId: said } });
  // 还没有哪张收着：先亮第一张空着的；她的话接上以后，工具结果亮另一张。
  const added = four.tasks[1]!.steps.find(step => step.id === 'wire-response')!, result = four.tasks[1]!.steps.find(step => step.id === 'wire-result')!;
  const bare: CanvasGraph = { ...built, edges: built.edges.filter(edge => edge.to.port !== 'content') }, first = stepWire(added, bare)!;
  expect(first.from.kind).toBe('llm.call'); const half = connect(bare, first), second = stepWire(result, half)!; expect(second.from.kind).toBe('tools.execute'); expect(second.to.nodeId).not.toBe(first.to.nodeId);
  expect(added.hint).toContain('原始响应');
  expect(result.hint).toContain('工具结果');
});

it('执行线的小工具：只有一个起点、沿执行线走得到每个做事的组件才算通；只给数据的组件不用接；下一根要接的线按顺序给', () => {
  const nodes = ['input.current', 'llm.call', 'output', 'messages.build'].map(kind => ({ id: kind, kind, version: '2.0.0' as const, config: {} }));
  const control = (from: string, to: string) => ({ id: `${from}-${to}`, kind: 'control' as const, from: { nodeId: from, port: 'next' }, to: { nodeId: to, port: 'enter' } });
  const base: CanvasGraph = { version: '2.0.0', nodes, edges: [], entryNodeId: null, bindings: [] };
  expect(flows(base)).toBe(false);
  expect(flows({ ...base, edges: [control('llm.call', 'output')] })).toBe(true);
  // 多一个没接的做事组件，就有两个起点。
  expect(flows({ ...base, nodes: [...nodes, { id: 'tools.execute', kind: 'tools.execute', version: '2.0.0', config: {} }], edges: [control('llm.call', 'output')] })).toBe(false);
  const chain: GuideWire[] = [{ from: { kind: 'llm.call', port: 'next' }, to: { kind: 'output', port: 'enter' } }];
  expect(nextWire(base, chain)).toBe(chain[0]); expect(nextWire({ ...base, edges: [control('llm.call', 'output')] }, chain)).toBeUndefined();
});

it('第四关的任务对着哪道题：导入借第 1 轮跑搬家的信，两个练习各用自己的信，通关检验还是搬家那封信', () => {
  expect(set.teachingRounds).toBe(2); expect(set.teachingFirst).toBe(false); expect(set.cases.map(item => item.caseId)).toEqual(['loop-chain-three']);
  expect(taskCount(four)).toBe(3); expect(taskName(four, 2)).toBe('任务 1'); expect(four.tasks[0]!.intro).toBe(true);
  expect(four.tasks.map(task => task.title)).toEqual(['先听听她怎么答', '看完再回', '查完再查', '顺着查到底']);
  expect(four.tasks.map(task => task.run)).toEqual([undefined, 1, 2, 'final']);
  expect([1, 2, 3, 4].map(task => taskTarget(four, task, set))).toEqual([
    { caseId: null, round: 1, currentInput: LOOP_LETTERS.moving.text },
    { caseId: null, round: 1, currentInput: LOOP_LETTERS.mailing.text },
    { caseId: null, round: 2, currentInput: LOOP_LETTERS.renewal.text },
    { caseId: 'loop-chain-three', round: 2, currentInput: LOOP_LETTERS.moving.text },
  ]);
  expect(set.cases[0]!.input.task.currentInput).toBe(LOOP_LETTERS.moving.text);
  // 两封信都只给一份资料的网址：搬家的给第一份，续办的给第二份。
  expect(urls(LOOP_LETTERS.moving.text)).toEqual([FORWARDING.move.url]); expect(urls(LOOP_LETTERS.renewal.text)).toEqual([FORWARDING.form.url]);
  expect(four.tasks.at(-1)!.compare).toEqual({ letter: 'moving', before: '导入那次', after: '这一次' });
  expect(four.tasks[2]!.compare).toBeUndefined();
});

it('任务 1 和第三关没查资料那次并排比，摘录的每一句都能在须知里找到', () => {
  const three = guidedLevel('call-tools')!, compare = four.tasks[1]!.compare!;
  expect(compare).toMatchObject({ letter: 'mailing', from: 'call-tools', before: '第三关没查那次', after: '这一次', missing: '第三关那次没有留下记录', source: { title: '寄信须知' } });
  // 第三关导入记的就是这一封。
  expect(three.tasks[0]!.steps.flatMap(step => step.trial ? [step.trial.key] : [])).toEqual([compare.letter]); expect(three.tasks[0]!.letter!.text).toBe(four.tasks[1]!.letter!.text);
  // 抄的话真的写在资料里。
  const material = readFileSync(new URL('../../../../../packages/levels/materials/cabinet/mailing-rules.md', import.meta.url), 'utf8');
  expect(material).toContain(compare.source!.title);
  expect(compare.source!.quote).toMatch(/一封平信最重 20 克。.*多付钱.*超过 60 克.*按包裹寄/);
  for (const excerpt of compare.source!.quote.split('……')) expect(material).toContain(excerpt);
});

it('第四关问题清单：导入以后三条都出现，任务 1 划掉两条，任务 2 划掉第三条；第三条在任务 1 之后多一句', () => {
  const graph = demoGraph('call-tools'), list = (task: number, done = false) => guideView(four, at(task, { finished: done }), now(graph, { tried: ['moving'], seen: done ? ['output', 'look'] : [] })).problems.map(item => `${item.problem.id}:${item.state}`);
  expect(guideView(four, at(1), now(graph)).problems).toEqual([]);
  expect(list(1, true)).toEqual(['unseen:open', 'silent:open', 'once:open']);
  expect(list(2)).toEqual(['unseen:open', 'silent:open', 'once:open']);
  expect(list(3)).toEqual(['unseen:solved', 'silent:solved', 'once:open']);
  expect(list(4)).toEqual(['unseen:solved', 'silent:solved', 'once:solved']);
  expect(four.problems?.find(item => item.id === 'once')?.notes?.[0]?.after).toBe(2);
});

it('执行端口一进关就在；“原始响应”要等看完“本轮新增上下文，和更新它的组件”那页', () => {
  const level = (task: number, met: string[], controls = { card: false, wired: false }) => portLevel(four, 4, task, kind => met.includes(kind), controls);
  const response = { direction: 'output' as const, name: 'response' }, append = 'round.append';
  for (const controls of [{ card: false, wired: false }, { card: true, wired: true }]) {
    expect([level(1, [], controls), level(1, [append], controls), level(2, [], controls)]).toEqual([CONTROLS_TAUGHT, CONTROLS_TAUGHT, CONTROLS_TAUGHT]);
    expect(portTaught('llm.call', response, level(2, [], controls))).toBe(false);
    expect([level(2, [append], controls), level(3, [], controls), level(4, [], controls)]).toEqual([4, 4, 4]); expect(portTaught('llm.call', response, level(2, [append], controls))).toBe(true);
  }
});

it('任务 1 的小图只展示当前这段，做完回顾整圈；最后一步要切到“第 2 次”，看后面多了哪两条', () => {
  let situation = now(demoGraph('call-tools')); [situation] = walk(1, situation);
  const drawn = (graph: CanvasGraph) => guideView(four, at(2), now(graph)).figure;
  expect(drawn(situation.graph).map(part => 'box' in part ? part.box : part.arrow)).toEqual(['LLM Call', '→', '记请求', '→', 'Tool Use']);
  expect(drawn(situation.graph).filter(part => part.on).map(part => 'box' in part ? part.box : part.arrow)).toEqual(['LLM Call', 'Tool Use']);
  const [built] = walk(2, { ...situation, passed: false, seen: [] }); expect(drawn(built.graph).every(part => part.on)).toBe(true);
  const last = four.tasks[1]!.steps.at(-1)!;
  expect(last).toMatchObject({ look: { id: 'second-seen', turn: 2 }, help: { does: 'open', kind: 'llm.call', tab: 'latest', turn: 2 } });
  const unseen = guideView(four, at(2), now(built.graph, { passed: true })), seen = guideView(four, at(2, { seen: ['second-seen'] }), now(built.graph, { passed: true, seen: ['second-seen'] }));
  expect(seen.figure.map(part => 'box' in part ? part.box : part.arrow)).toEqual(['循环历史', '→', 'LLM Call', '→', '有请求？', '→', 'Tool Use', '→', '本轮新增上下文', '↩', '循环历史']);
  expect(unseen.steps[unseen.at]!.step.id).toBe('see-seen'); expect(seen.steps.every(item => item.done)).toBe(true);
});

// ---------- 从运行记录里摘出来的话、要亲眼看的那两处、次数用完的卡片 ----------
const request = (id: string, url: string) => ({ id, type: 'function' as const, function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } });
const page = (id: string, url: string, textContent: string | null) => ({ activationId: `tool-${id}`, invocation: { request: request(id, url) }, result: textContent === null ? { status: 'error', tool_call_id: id, error: { code: 'WEBPAGE_HTTP_ERROR', message: '404' } } : { status: 'success', tool_call_id: id, callId: id, value: { requestedUrl: url, finalUrl: url, title: '', textContent } } });
/** 一份运行记录：replies 是她每次回复里要的网址，pages 是取回来的正文（null 是没读成）。 */
const record = (replies: string[][], pages: Record<string, string | null>) => {
  let next = 0; const calls = replies.map(wanted => wanted.map(url => request(`call-${++next}`, url)));
  return { version: '1', runId: 'run-1', activations: [], controlEdges: [],
    modelCalls: calls.map((tool_calls, index) => ({ activationId: `model-${index}`, request: {}, response: { message: { role: 'assistant', content: tool_calls.length ? null : '{"cards":[]}', ...(tool_calls.length ? { tool_calls } : {}) } } })),
    toolCalls: calls.flat().map(item => page(item.id, (JSON.parse(item.function.arguments) as { url: string }).url, pages[(JSON.parse(item.function.arguments) as { url: string }).url] ?? null)),
  } as unknown as ExecutionEvidence;
};
const body = (material: { reference: string | null }) => `第一段，讲规矩。\n\n${material.reference ?? '最后一份，没有下一份。'}\n\n第三段。`;

it('导入第 2 步摘的是这次取回的原文里写着下一份网址的那一段；没取回来换一句；记录没读到就不写', () => {
  const got = referenceNote(record([[FORWARDING.move.url]], { [FORWARDING.move.url]: body(FORWARDING.move) }));
  expect(got).toEqual({ quote: FORWARDING.move.reference, lines: ['下一步该查什么，写在这儿。可是没有人去取。'] });
  expect(got!.quote).toContain(FORWARDING.form.url);
  expect(referenceNote(record([[FORWARDING.move.url]], {}))).toEqual({ lines: ['这次她连第一份都没取回来；就算取回来，里面写着另一份资料在哪的那句，也没有人看。'] });
  expect(referenceNote(null)).toBeNull();
  // “看全文”里标亮的就是这一段，得原样在正文里找得到。
  const passage = referencePassage(record([[FORWARDING.move.url]], { [FORWARDING.move.url]: body(FORWARDING.move) })); expect(passage).toBe(got!.quote); expect(body(FORWARDING.move)).toContain(passage!);
  expect([referencePassage(record([[FORWARDING.move.url]], {})), referencePassage(null)]).toEqual([null, null]);
  // 摘录挂在做完的那一步底下：在运行结果里点了“看完了”才算做到。
  const graph = demoGraph('call-tools'), run = record([[FORWARDING.move.url]], { [FORWARDING.move.url]: body(FORWARDING.move) });
  const before = guideView(four, at(1), now(graph, { tried: ['moving'], record: run })), after = guideView(four, at(1, { seen: ['output'] }), now(graph, { tried: ['moving'], seen: ['output'], record: run }));
  expect(before.steps[before.at]!.step.id).toBe('find-reference'); expect(before.steps[1]!.note ?? null).toBeNull();
  expect(after.steps[after.at]!.step.id).toBe('look'); expect(after.steps[1]!.note?.quote).toBe(FORWARDING.move.reference);
  // 要看的就在开着的运行结果里：画布上不挂“双击这里”的牌子；自己去打开实际输出看也算。结果关掉了，提示里说怎么回来。
  const step = four.tasks[0]!.steps[1]!; expect(step).toMatchObject({ look: { id: 'output', also: 'output' }, help: { does: 'results' } }); expect(stepSpot(step)).toBeNull();
  expect(step.hint).toContain('结果关掉了，就点画布底下的“结果”'); for (const words of [step.hint, step.brief]) { expect(words).toContain('在“运行结果”里点“看全文”'); expect(words).not.toContain('双击'); }
  // 没取回来，或者取回的是别的资料：气泡不叫人找，说一声往下走。记录还没读到时照常说。
  expect(noReference(run)).toBeNull(); expect(noReference(null)).toBeNull();
  for (const pages of [{}, { [FORWARDING.move.url]: '别的资料，没有网址。' }]) expect(step.look!.nothing!(record([[FORWARDING.move.url]], pages))).toEqual({ title: '这次没取回那份资料', lines: ['这里没有写着另一份资料的那句，先往下走。'] });
});

it('最后一个任务说清现在最多叫她几次、够不够：数从运行设置里取；别的任务不提', () => {
  const said = (task: number, maxModelCalls?: number) => guideView(four, at(task), now(demoGraph('build-loop'), { maxModelCalls })).teach, last = (maxModelCalls: number) => said(4, maxModelCalls).split('\n').at(-1);
  expect([2, 3].map(last)).toEqual([2, 3].map(calls => `圈数不够会停。现在最多叫她 ${calls} 次，不够，先在“运行设置”里加到 4 次。`));
  expect(last(4)).toBe('圈数不够会停。现在最多叫她 4 次，正好够。想多留一圈，在“运行设置”里能加。');
  expect([5, 6].map(last)).toEqual([5, 6].map(calls => `圈数不够会停。现在最多叫她 ${calls} 次，够了。`));
  expect(said(4)).toBe(four.tasks[3]!.teach); for (const task of [1, 2, 3]) expect(said(task, 4)).toBe(said(task));
});

it('第 2 次请求只定位第一轮原文里完全相同的网址，重试、地址不全或第一次没取到都不指', () => {
  const first = FORWARDING.form.url, second = FORWARDING.renewal.url, pages = { [first]: body(FORWARDING.form) };
  expect(secondRequestPassage(record([[first], [second], []], pages))).toBe(FORWARDING.form.reference);
  expect(secondRequestPassage(record([[first], [second.slice(0, -1)]], pages))).toBeNull();
  expect(secondRequestPassage(record([[first], [first], [second]], pages))).toBeNull();
  expect(secondRequestPassage(record([[first], [second]], { [second]: body(FORWARDING.form) }))).toBeNull();
  expect(secondRequestPassage(null)).toBeNull();
});

it('任务 2 第 2 步把三行并排摆出来：信里给的、第 1 次取回的资料里写着的、第 2 次她的工具请求；她没顺着查就不写', () => {
  const pages = { [FORWARDING.form.url]: body(FORWARDING.form), [FORWARDING.renewal.url]: body(FORWARDING.renewal) };
  const note = followNote(record([[FORWARDING.form.url], [FORWARDING.renewal.url], []], pages), RENEWAL_LETTER.first)!;
  expect(note.rows).toEqual([
    { label: '信里给的', text: '《转寄单填写说明》的网址' },
    { label: '第 1 次取回的资料里写着', text: FORWARDING.form.reference },
    { label: '第 2 次她的工具请求', text: `read_webpage ${FORWARDING.renewal.url}` },
  ]);
  expect(note.lines).toHaveLength(2); expect(note.lines[0]).toContain('只能读完一份，再去取下一份'); expect(note.lines[1]).toContain('不能把几个 LLM Call 排成一串');
  // 第一次读失败、第二次重读才读到的：数的是她真的提出请求的那两次。
  const retried = followNote(record([[FORWARDING.form.url], [FORWARDING.form.url], [FORWARDING.renewal.url], []], pages), RENEWAL_LETTER.first)!;
  expect(retried.rows!.map(row => row.label)).toEqual(['信里给的', '第 1 次取回的资料里写着', '第 3 次她的工具请求']);
  // 两份一起要的（第二份是猜的），没有哪次请求的网址是读出来的。
  expect(followNote(record([[FORWARDING.form.url, FORWARDING.renewal.url], []], pages), RENEWAL_LETTER.first)).toBeNull();
  expect(followNote(null, RENEWAL_LETTER.first)).toBeNull();
  // 这一步要切到“第 2 次”才算看过；“帮我做这一步”也翻到那一次。
  const step = four.tasks[2]!.steps[1]!;
  expect(step.look).toMatchObject({ id: 'second-call', turn: 2 }); expect(step.help).toEqual({ does: 'open', kind: 'llm.call', tab: 'latest', turn: 2 });
  const graph = demoGraph('build-loop'), unseen = guideView(four, at(3), now(graph, { passed: true, seen: ['look'] })), seen = guideView(four, at(3, { seen: ['second-call'] }), now(graph, { passed: true, seen: ['second-call'] }));
  expect(unseen.steps[unseen.at]!.step.id).toBe('see-second'); expect(seen.steps.every(item => item.done)).toBe(true);
});

it('次数用完的卡片：三个任务都说清是哪条上限、去哪改；数字跟着运行设置走；导入没有', () => {
  const cards = four.failures!(4, 4);
  expect(cards.MODEL_CALL_LIMIT).toMatchObject({ fix: 'limits', text: '这封信要叫她 4 次：三次取资料，一次回信。这一次她多取了一趟，4 次用完了，信还没回。在“运行设置”里把模型调用次数加到 5 或 6，再点“运行”。' });
  expect(cards.TOOL_REQUEST_LIMIT!.text).toBe('这一趟一共只能取 4 次资料，读失败的也算。这一次她要的超过了剩下的次数，这一批都没去取。再点“运行”试一次。');
  expect(cards.TOOL_CALL_LIMIT).toBe(cards.TOOL_REQUEST_LIMIT); expect(cards.TOOL_REQUEST_LIMIT!.fix).toBeUndefined();
  expect(four.failures!(4, 3).MODEL_CALL_LIMIT!.text).toBe('这封信要叫她 4 次：三次取资料，一次回信。现在最多只叫她 3 次，不够，信还没回。在“运行设置”里把模型调用次数加到 4，再点“运行”。');
  expect(four.failures!(4, 6).MODEL_CALL_LIMIT!.text).toContain('已经是最多的 6 次了');
  expect(four.failures!(3, 4).MODEL_CALL_LIMIT!.text).toContain('这封信要叫她 3 次：两次取资料，一次回信。');
  expect(four.failures!(2, 1).MODEL_CALL_LIMIT!.text).toContain('这封信要叫她 2 次：一次取资料，一次回信。现在最多只叫她 1 次');
  expect(four.failures!(1, 4)).toEqual({});
  // 引导拿到这张卡：不是打不通，是圈数不够；按钮开的是运行设置。她说的是“圈数用完了”。
  const limit = [{ code: 'MODEL_CALL_LIMIT', source: 'limit' as const, severity: 'error' as const, message: 'x', path: [], retryable: false }], trouble = runTrouble(limit, 'DeepSeek', false, () => '', '', cards);
  expect(trouble).toMatchObject({ kind: 'limit', fix: 'limits', title: '圈数用完了，信还没回' });
  expect(runTrouble(limit, 'DeepSeek', false, () => '').kind).not.toBe('limit');
  expect(four.reaction({ task: 4, running: false, trouble: 'limit', again: false, fixed: false, passed: false, finished: false, done: false })).toBe('level-04/limit');
});
