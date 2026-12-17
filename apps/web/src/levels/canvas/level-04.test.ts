// 第四关的引导：照着每一步的“帮我做”从第三关的方案一路做到通关，每个任务结束时的图都要编得过；再看插步、问题清单和每个任务对着哪道题。
import { expect, it } from 'vitest';
import type { CanvasGraph } from '@agent-learning/contracts';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../../../packages/authoring/src';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../../../../packages/capabilities/src';
import { LOOP_LETTERS, canvasFixedInput, getCanvasTaskSet, publishedPackages } from '../../../../../packages/levels/src';
import { demoGraph } from '../../demo/graphs';
import { defaultConfig } from '../../editor/sharedcanvas';
import { GUIDE_START, entered, flows, guideView, nextWire, stepWire, taskCount, taskName } from './guide';
import type { GuideProgress, GuideSituation, GuideWire } from './guide';
import { guidedLevel, taskTarget } from './index';
import { LOOP_CHAIN, RETURN_CHAIN } from './level-04';

const four = guidedLevel('build-loop')!, set = getCanvasTaskSet('build-loop')!;
const CONTROL = new Set(['enter', 'next', 'true', 'false', 'repeat']);
const at = (task: number, change: Partial<GuideProgress> = {}): GuideProgress => ({ ...GUIDE_START, task, ...change });
const now = (graph: CanvasGraph, change: Partial<GuideSituation> = {}): GuideSituation => ({ graph, connected: true, hired: true, inspected: null, passed: false, looked: false, finished: false, system: '', staff: '小满', history: 0, tried: [], tool: true, ...change });
const id = (graph: CanvasGraph, kind: string) => graph.nodes.find(node => node.kind === kind)!.id;

/** 接一根线：输入端口上原来的线换掉；执行线的出口也只留一根。和画布上接线一样。 */
function connect(graph: CanvasGraph, { from, to }: GuideWire): CanvasGraph {
  const source = id(graph, from.kind), target = id(graph, to.kind), kind = CONTROL.has(to.port) ? 'control' as const : 'data' as const;
  const edges = graph.edges.filter(edge => !(edge.to.nodeId === target && edge.to.port === to.port) && !(kind === 'control' && edge.kind === 'control' && edge.from.nodeId === source && edge.from.port === from.port));
  return { ...graph, edges: [...edges, { id: `${source}.${from.port}-${target}.${to.port}`, kind, from: { nodeId: source, port: from.port }, to: { nodeId: target, port: to.port } }] };
}
/** 按这一步的“帮我做”改图；要运行、要看的步骤改situation。 */
function help(situation: GuideSituation, progress: GuideProgress): [GuideSituation, string] {
  const view = guideView(four, progress, situation), entry = view.steps[view.at];
  if (!entry) return [situation, 'done'];
  const { step } = entry, graph = situation.graph, h = step.help;
  if (h.does === 'add') return [{ ...situation, graph: { ...graph, nodes: [...graph.nodes, ...h.kinds.filter(kind => !graph.nodes.some(node => node.kind === kind)).map(kind => ({ id: `${kind}-4`, kind, version: '2.0.0' as const, config: defaultConfig(kind) }))] } }, step.id];
  if (h.does === 'wire' || h.does === 'chain') return [{ ...situation, graph: connect(graph, stepWire(step, graph)!) }, step.id];
  if (h.does === 'unwire') return [{ ...situation, graph: { ...graph, edges: graph.edges.filter(edge => !(edge.kind === 'data' && edge.to.port === h.port.port && graph.nodes.find(node => node.id === edge.to.nodeId)?.kind === h.port.kind)) } }, step.id];
  if (h.does === 'entry') return [{ ...situation, graph: { ...graph, entryNodeId: id(graph, h.kind) } }, step.id];
  if (h.does === 'run') return [step.trial ? { ...situation, tried: [...situation.tried, step.trial.key] } : { ...situation, passed: true }, step.id];
  if (h.does === 'open') return [{ ...situation, looked: true }, step.id];
  if (h.does === 'finish') return [{ ...situation, finished: true }, step.id];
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

it('第四关“帮我做”：从第三关的方案出发，一步步做到通关；递回她手上、看完再回两个任务做完时图都编得过', () => {
  let situation = now(demoGraph('call-tools')), steps: string[];
  [situation, steps] = walk(1, situation); expect(steps).toEqual(['try-three', 'look']);
  [situation, steps] = walk(2, { ...situation, passed: false, looked: false });
  expect(steps).toEqual(['add-append', 'wire-stack', 'wire-response', 'wire-results', 'unwire-results', 'wire-out', 'entry', ...RETURN_CHAIN.map(() => 'chain'), 'run']);
  expect(compiles(situation.graph)).toEqual([]); expect(flows(situation.graph)).toBe(true); expect(entered(situation.graph, 'input.current')).toBe(true);
  [situation, steps] = walk(3, { ...situation, passed: false, looked: false });
  expect(steps).toEqual(['add-branch', 'add-loop', 'wire-initial', 'wire-loop-model', 'wire-loop-append', 'wire-update', 'wire-requests', 'unwire-messages', 'wire-answer', ...LOOP_CHAIN.map(() => 'chain-loop'), 'chain-repeat', 'run']);
  expect(compiles(situation.graph)).toEqual([]); expect(flows(situation.graph)).toBe(true);
  [situation, steps] = walk(4, { ...situation, passed: false, looked: false }); expect(steps).toEqual(['run', 'look']);
  [situation, steps] = walk(5, { ...situation, passed: false, looked: false }); expect(steps).toEqual(['run', 'finish']);
  expect(situation.graph.nodes.map(node => node.kind).sort()).toEqual(['branch.tools', 'history.loop', 'input.current', 'input.history', 'llm.call', 'messages.appendToolResults', 'messages.build', 'output', 'system.prompt', 'tools.define', 'tools.execute'].sort());
});

it('第四关插步：任务 3 起历史回传、起点丢了要补；任务 4 起执行线断了、循环那根线没了要接回去', () => {
  let situation = now(demoGraph('call-tools'));
  for (const task of [1, 2, 3]) [situation] = walk(task, { ...situation, passed: false, looked: false });
  const built = situation.graph, current = (task: number, graph: CanvasGraph) => { const view = guideView(four, at(task), now(graph)); return view.steps[view.at]?.step.id ?? 'done'; };
  expect(current(3, { ...built, nodes: built.nodes.filter(node => node.kind !== 'messages.appendToolResults'), edges: built.edges.filter(edge => !edge.from.nodeId.startsWith('messages.append') && !edge.to.nodeId.startsWith('messages.append')) })).toBe('repair-append');
  expect(current(3, { ...built, entryNodeId: null })).toBe('repair-entry');
  expect(current(2, { ...built, entryNodeId: null })).not.toBe('repair-entry');
  const repeat = built.edges.find(edge => edge.to.port === 'repeat')!;
  expect(current(4, { ...built, edges: built.edges.filter(edge => edge !== repeat) })).toBe('repair-chain');
  expect(current(3, { ...built, edges: built.edges.filter(edge => edge !== repeat) })).toBe('chain-repeat');
  expect(current(4, { ...built, edges: built.edges.filter(edge => !(edge.to.port === 'messages' && edge.kind === 'data' && built.nodes.find(node => node.id === edge.to.nodeId)?.kind === 'llm.call')) })).toBe('repair-loop-1');
  expect(current(4, built)).toBe('run');
});

it('执行线的小工具：沿执行线走得到每个组件才算通；下一根要接的线按顺序给', () => {
  const nodes = ['input.current', 'llm.call', 'output'].map(kind => ({ id: kind, kind, version: '2.0.0' as const, config: {} }));
  const control = (from: string, to: string) => ({ id: `${from}-${to}`, kind: 'control' as const, from: { nodeId: from, port: 'next' }, to: { nodeId: to, port: 'enter' } });
  const base: CanvasGraph = { version: '2.0.0', nodes, edges: [control('input.current', 'llm.call')], entryNodeId: 'input.current', bindings: [] };
  expect(flows(base)).toBe(false); expect(flows({ ...base, edges: [...base.edges, control('llm.call', 'output')] })).toBe(true);
  expect(flows({ ...base, edges: [...base.edges, control('llm.call', 'output')], entryNodeId: null })).toBe(false);
  const chain: GuideWire[] = [{ from: { kind: 'input.current', port: 'next' }, to: { kind: 'llm.call', port: 'enter' } }, { from: { kind: 'llm.call', port: 'next' }, to: { kind: 'output', port: 'enter' } }];
  expect(nextWire(base, chain)).toBe(chain[1]); expect(nextWire({ ...base, edges: [...base.edges, control('llm.call', 'output')] }, chain)).toBeUndefined();
  expect(entered(base, 'input.current')).toBe(true); expect(entered(base, 'llm.call')).toBe(false);
});

it('第四关的任务对着哪道题：导入借第 1 轮跑三件事的信，三个练习各用自己的信，通关检验是三件事的资料卡', () => {
  expect(set.teachingRounds).toBe(3); expect(set.teachingFirst).toBe(false); expect(set.cases.map(item => item.caseId)).toEqual(['loop-three-pages']);
  expect(taskCount(four)).toBe(4); expect(taskName(four, 2)).toBe('任务 1'); expect(four.tasks[0]!.intro?.skip).toBe('跳过导入');
  expect(four.tasks.map(task => task.run)).toEqual([undefined, 1, 2, 3, 'final']);
  expect([1, 2, 3, 4, 5].map(task => taskTarget(four, task, set))).toEqual([
    { caseId: null, round: 1, currentInput: LOOP_LETTERS.three.text },
    { caseId: null, round: 1, currentInput: LOOP_LETTERS.return.text },
    { caseId: null, round: 2, currentInput: LOOP_LETTERS.reply.text },
    { caseId: null, round: 3, currentInput: LOOP_LETTERS.two.text },
    { caseId: 'loop-three-pages', round: 3, currentInput: LOOP_LETTERS.three.text },
  ]);
  expect(set.cases[0]!.input.task.currentInput).toBe(LOOP_LETTERS.three.text);
  expect(four.tasks.at(-1)!.compare).toEqual({ letter: 'three', before: '导入那次', after: '这一次' });
});

it('第四关问题清单：导入以后三条都出现，三个练习依次划掉；第三条在任务 3 之后多一句', () => {
  const graph = demoGraph('call-tools'), list = (task: number, done = false) => guideView(four, at(task, { looked: done, finished: done }), now(graph, { tried: ['three'], looked: done })).problems.map(item => `${item.problem.id}:${item.state}`);
  expect(guideView(four, at(1), now(graph)).problems).toEqual([]);
  expect(list(1, true)).toEqual(['unseen:open', 'silent:open', 'once:open']);
  expect(list(3)).toEqual(['unseen:solved', 'silent:open', 'once:open']);
  expect(list(5)).toEqual(['unseen:solved', 'silent:solved', 'once:solved']);
  expect(four.problems?.find(item => item.id === 'once')?.notes?.[0]?.after).toBe(3);
});
