// 点了运行，错的那根线在模块外面：标在模块卡的那个口上，不把人带到里面去（docs/plans/learner-experience/modules-tasks.md 第四节“里外各接各的”）。
// 把外面的线一根一根断开、一处一处接错，看标在哪、怎么说；里面断开的照旧标在里面。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { rewire, roundRegistry, roundSessionSolution } from '../../../../../tests/fixtures/round/loop';
import type { Rewire } from '../../../../../tests/fixtures/round/loop';
import { compile, withoutSpares } from '../../../../../packages/authoring/src';
import { CANVAS_COMPONENTS } from '../../../../../packages/capabilities/src';
import { codingDefinition, contextManagementDefinition, contextReference, memoryReference, skillsReference } from '../../../../../packages/levels/src';
import { connectModuleWire, cutModuleWires, moduleHolding, moduleWireError, moduleWires } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../../packages/levels/src/module-wires';
import { MODULES, moduleCardId, moduleOfCard } from '../../../../../packages/levels/src/modules';
import { gatherModules } from '../../editor/modules';
import { foldSession, unfoldSession } from '../../editor/session-canvas/fold';
import { wiringProblems } from './wiring-problems';

const six = contextReference(roundSessionSolution(5), 5), nine = codingDefinition.reference(codingDefinition.advance(memoryReference(skillsReference(six, 3), 4), 1), codingDefinition.rounds.length);
const LEVELS = [['第五关', roundSessionSolution(5), contextManagementDefinition, 5], ['第六关', six, contextManagementDefinition, 5], ['第九关', nine, codingDefinition, codingDefinition.rounds.length]] as const;
const boardOf = (solution: SolutionSpec): ModuleBoard => { const graph = foldSession(solution); return { graph, groups: gatherModules(graph, []) }; };
/** 照画布上的样子点运行：编译查出来的，加上标在哪、怎么说。 */
function run(solution: SolutionSpec, board: ModuleBoard, definition = contextManagementDefinition, round = 5) {
  const now = unfoldSession(solution, board.graph) as SolutionSpec, calls = definition.modelCalls.default;
  return wiringProblems(now, compile(withoutSpares(now, definition.spares ?? []), definition.rules(round, calls, now), roundRegistry, { fixedInput: definition.fixedInput(definition.topics[0]!.id, '写', calls) }).diagnostics, false, board.groups);
}
const said = (solution: SolutionSpec, board: ModuleBoard) => run(solution, board).map(item => `${item.nodeId}${item.port ? `.${item.port}` : ''}：${item.message}`);
const end = (text: string) => { const cut = text.lastIndexOf('.'); return { nodeId: text.slice(0, cut), port: text.slice(cut + 1) }; };
const connect = (board: ModuleBoard, from: string, to: string, kind: 'control' | 'data' = 'control') => { let n = 0; return connectModuleWire(board, { kind, from: end(from), to: end(to) }, { fanIn: true, newId: () => `new-${n++}` }); };
const cut = (board: ModuleBoard, from: string, to: string) => cutModuleWires(board, moduleWires(board).wires.filter(wire => `${wire.from.nodeId}.${wire.from.port}` === from && `${wire.to.nodeId}.${wire.to.port}` === to).map(wire => wire.id));

describe('外面接错、漏接：标在外面', () => {
  it.each(LEVELS)('%s：外面每一根都断开一次、每一处都接错一次，标红的没有一张在模块里面', (_name, solution, definition, round) => {
    const board = boardOf(solution), { groups, graph } = board, inside: string[] = []; expect(run(solution, board, definition, round)).toEqual([]); let tried = 0;
    const outer = graph.nodes.filter(node => moduleHolding(groups, node.id) === null).flatMap(node => (CANVAS_COMPONENTS.find(item => item.kind === node.kind)?.ports ?? []).map(port => ({ nodeId: node.id, port: port.name, direction: port.direction })));
    const ends = [...outer, ...groups.flatMap(group => MODULES[group.module!].ports.map(port => ({ nodeId: moduleCardId(group.module!), port: port.id, direction: port.direction })))];
    const check = (name: string, next: ModuleBoard) => { tried++; for (const { nodeId, message } of run(solution, next, definition, round)) if (moduleHolding(groups, nodeId)) inside.push(`${name} → ${nodeId}：${message}`); };
    for (const wire of moduleWires(board).wires.filter(item => item.inside === null && (moduleOfCard(item.from.nodeId) || moduleOfCard(item.to.nodeId)))) {
      check(`断开 ${wire.id}`, cutModuleWires(board, [wire.id]));
      if (wire.kind === 'control') for (const { nodeId, port, direction } of ends) {
        const to = { nodeId, port }; if (direction !== 'input' || `${nodeId}.${port}` === `${wire.to.nodeId}.${wire.to.port}` || moduleWireError(board, { kind: wire.kind, from: wire.from, to })) continue;
        check(`${wire.from.nodeId}.${wire.from.port} 接到 ${nodeId}.${port}`, connect(board, `${wire.from.nodeId}.${wire.from.port}`, `${nodeId}.${port}`));
      }
    }
    expect(tried).toBeGreaterThan(40); expect(inside).toEqual([]);
  });
  it('“压缩完”接错了：标在“上下文压缩”的这个口上，说清为什么、到外面接到哪', () => {
    const board = boardOf(six), wrong = (to: string) => said(six, connect(board, 'module-compaction.done', to)), fix = '到外面，把“压缩完”接到循环历史的“再次执行”。';
    expect(wrong('call.enter')).toEqual([`module-compaction.done：她要从循环历史拿换好的。${fix}`]);
    expect(wrong('history.enter')).toEqual([`module-compaction.done：“进入”是从头开始。${fix}`]);
    expect(wrong('output.enter')).toEqual([`module-compaction.done：她还没回信。${fix}`]);
    expect(wrong('said.enter')).toEqual([`module-compaction.done：换好了要再转一圈。${fix}`]);
    expect(wrong('module-tools.enter')).toEqual([`module-compaction.done：换好了要再转一圈。${fix}`]);
  });
  it('别的模块、别的口，用同一条规则', () => {
    const board = boardOf(six), wrong = (from: string, to: string) => said(six, connect(board, from, to));
    expect(wrong('module-compaction.under', 'history.repeat')).toEqual(['module-compaction.under：“没超过”接到了循环历史的“再次执行”。没超过，照常叫她：到外面，把它接到 LLM Call 的“进入”。']);
    expect(wrong('module-tools.again', 'module-compaction.enter')).toEqual(['module-tools.again：“再转一圈”接到了“上下文压缩”的“进入”，新添的几条没人收走。到外面，把它接到循环历史的“再次执行”。']);
    expect(wrong('module-answer.done', 'call.enter')).toEqual(['module-answer.done：“办完”接到了 LLM Call 的“进入”。办完了，把回信寄出去：到外面，把它接到实际输出的“进入”。']);
    expect(wrong('predicate.true', 'call.enter')).toEqual(['module-tools.enter：现在走不到这里。到外面，把“是否有工具请求”的“有请求”接到“进入”。']);
    expect(wrong('predicate.false', 'output.enter')).toEqual(['module-answer.enter：现在走不到这里。到外面，把“是否有工具请求”的“无请求”接到“进入”。']);
    expect(wrong('history.next', 'call.enter')).toEqual(['module-compaction.enter：现在走不到这里。到外面，把循环历史的“继续”接到“进入”。']);
  });
  it('“检查用量”那一处放错了地方：接进“上下文压缩”的那根不对，标在“进入”上', () => {
    const board = boardOf(six), late = connect(connect(connect(board, 'history.next', 'call.enter'), 'said.next', 'module-compaction.enter'), 'module-compaction.under', 'predicate.enter');
    expect(said(six, late)).toEqual([
      'module-compaction.under：“没超过”接到了“是否有工具请求”的“进入”。没超过，照常叫她：到外面，把它接到 LLM Call 的“进入”。',
      'module-compaction.enter：放在这里，这一圈新添的还没接进循环历史。到外面，把循环历史的“继续”接到“进入”。']);
  });
  it('外面漏了一根：里面几张都要它，也只说一次', () => {
    const board = boardOf(six);
    expect(said(six, cut(board, 'call.response', 'module-answer.response'))).toEqual(['module-answer.response：“答复处理”的“原始响应”，外面还没接。']);
    expect(said(six, cut(board, 'module-tools.again', 'history.repeat'))).toEqual(['module-tools.again：“工具执行”的“再转一圈”，外面还没接。']);
    expect(said(six, cut(board, 'module-compaction.done', 'history.repeat'))).toEqual(['module-compaction.done：“上下文压缩”的“压缩完”，外面还没接。']);
  });
});
describe('里面接错、漏接：照旧标在里面', () => {
  it('漏在里面：外面那根接着，标在模块卡的口上，写明是里面还没用上；里面卡接卡的，标那张卡', () => {
    const board = boardOf(six);
    expect(run(six, cut(board, 'module-tools.enter', 'tool.enter'))).toEqual([{ nodeId: 'module-tools', port: 'enter', missing: 'inside', message: '“工具执行”的“进入”，里面还没用上。' }]);
    expect(said(six, cut(board, 'got.next', 'session-save-tool.enter'))).toEqual([expect.stringMatching(/^got：.*“继续”还没接到下一个组件/)]);
    expect(said(six, cut(board, 'compact-call.text', 'compact-update.summary'))).toEqual(['compact-update：“摘要”还空着。']);
  });
  it('里面每一根都断开一次：标在里面那张卡上，要不就写明是里面漏了', () => {
    // 消息组装往外给的那根是带来的，画布上删不掉。
    const board = boardOf(six), outside: string[] = [];
    for (const wire of moduleWires(board).wires.filter(item => item.inside !== null && item.from.nodeId !== 'compose')) for (const item of run(six, cutModuleWires(board, [wire.id]))) if (item.missing !== 'inside' && !moduleHolding(board.groups, item.nodeId)) outside.push(`${wire.id} → ${item.nodeId}：${item.message}`);
    expect(outside).toEqual([]);
  });
  it('外面多夹了一张卡，照样转得回去：是他自己的接法，里面别处错了不怪它', () => {
    const base = boardOf(six), graph = { ...base.graph, nodes: [...base.graph.nodes, { ...base.graph.nodes.find(node => node.id === 'session-save-tool')!, id: 'mine' }] };
    let board: ModuleBoard = { graph, groups: base.groups }; board = connect(board, 'module-tools.again', 'mine.enter'); board = connect(board, 'mine.next', 'history.repeat'); board = connect(board, 'call.response', 'mine.response', 'data');
    expect(run(six, board)).toEqual([]); expect(said(six, cut(board, 'got.next', 'session-save-tool.enter'))).toEqual([expect.stringMatching(/^got：/)]);
  });
  it('“应用摘要”在里面接错了：标在它上，说的是里面看得见的口', () => {
    const board = boardOf(six), wrong = connect(board, 'compact-update.next', 'context-check.enter');
    expect(said(six, wrong)).toEqual(['compact-update：她要从循环历史拿换好的。“继续”接到“压缩完”。']);
  });
  it('没收成模块的，一个字都没变', () => {
    const wrong = (change: (wires: Rewire) => void) => { const now = rewire(six, change); return said(now, { graph: foldSession(now), groups: [] }); };
    expect(wrong(({ to }) => to('compact-update', 'next', 'call'))).toEqual(['compact-update：她要从循环历史拿换好的。先回“再次执行”。']);
    expect(wrong(({ to }) => to('compact-update', 'next', 'said'))).toEqual(['compact-update：换好了要再转一圈，接“再次执行”。']);
  });
});
