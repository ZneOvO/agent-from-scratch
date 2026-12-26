// 收好模块以后断了线：补线的提示说的是画布上看得见的（第七轮走查，第二到第四关的小毛病）。
import { expect, it } from 'vitest';
import { demoGraph } from '../../demo/graphs';
import { gatherModules } from '../../editor/modules';
import { cutModuleWires, moduleWires } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../../packages/levels/src/module-wires';
import { GUIDE_START, guideView, introsDue } from './guide';
import type { GuideSituation } from './guide';
import { guidedLevel } from './index';

type Level = 'compose-messages' | 'call-tools' | 'build-loop';
const boardOf = (level: Level, collected = true): ModuleBoard => { const graph = demoGraph(level); return { graph, groups: collected ? gatherModules(graph, []) : [] }; };
const cut = (board: ModuleBoard, from: string, to: string) => { const ids = moduleWires(board).wires.filter(wire => `${wire.from.nodeId}.${wire.from.port}` === from && `${wire.to.nodeId}.${wire.to.port}` === to).map(wire => wire.id); expect(ids, `${from} → ${to}`).toHaveLength(1); return cutModuleWires(board, ids); };
const now = ({ graph, groups }: ModuleBoard, change: Partial<GuideSituation> = {}): GuideSituation => ({ graph, groups, connected: true, hired: true, inspected: null, passed: false, finished: false, system: '不写 JSON', staff: '', history: 9, tried: [], tool: true, maxModelCalls: 4, seen: [], ...change });
const said = (level: Level, task: number, board: ModuleBoard) => { const view = guideView(guidedLevel(level)!, { ...GUIDE_START, task }, now(board)), { id, text, hint } = view.steps[view.at]!.step; return [id, text, hint]; };

it('第二关：收成“上下文组装”以前说“消息组装”，收好以后说模块卡；断在里面的，叫人进去接到输出块', () => {
  const loose = boardOf('compose-messages', false), kept = boardOf('compose-messages'), name = ['repair-stack', '把叠好的消息接回电话线'];
  expect(said('compose-messages', 4, cut(loose, 'compose.messages', 'call.messages'))).toEqual([...name, '消息组装的“消息列表”→ LLM Call 的“消息列表”。']);
  expect(said('compose-messages', 5, cut(kept, 'module-context.messages', 'call.messages'))).toEqual([...name, '“上下文组装”的“消息列表”→ LLM Call 的“消息列表”。']);
  expect(said('compose-messages', 5, cut(kept, 'compose.messages', 'module-context.messages'))).toEqual([...name, '双击“上下文组装”进去，消息组装的“消息列表”→ 输出块的“消息列表”。']);
});
it('第三关：模块没了（里面删光了又放回来），不再说“上下文组装”', () => {
  const name = ['repair-stack', '把备好的消息接回电话线'];
  expect(said('call-tools', 4, cut(boardOf('call-tools'), 'module-context.messages', 'call.messages'))).toEqual([...name, '“上下文组装”的“消息列表”→ LLM Call 的“消息列表”。']);
  expect(said('call-tools', 4, cut(boardOf('call-tools', false), 'compose.messages', 'call.messages'))).toEqual([...name, '消息组装的“消息列表”→ LLM Call 的“消息列表”。']);
});
it('第四关：工具请求那根，收成“工具执行”以前说 Tool Use，收好以后说模块卡；断在里面的，从输入块接', () => {
  const loose = boardOf('build-loop', false), kept = boardOf('build-loop'), name = ['repair-request', '把工具请求那根线接回去'];
  expect(said('build-loop', 3, cut(loose, 'call.toolRequests', 'tool.toolRequests'))).toEqual([...name, 'LLM Call 的“工具请求”→ Tool Use 的“工具请求”。']);
  expect(said('build-loop', 4, cut(kept, 'call.toolRequests', 'module-tools.toolRequests'))).toEqual([...name, 'LLM Call 的“工具请求”→ “工具执行”的“工具请求”。']);
  expect(said('build-loop', 4, cut(kept, 'module-tools.toolRequests', 'tool.toolRequests'))).toEqual([...name, '双击“工具执行”进去，输入块的“工具请求”→ Tool Use 的“工具请求”。']);
});
it('第四关导入：断了“上下文组装”那根线，先叫他接回去；带着搭好的圈进来的，消息由循环历史递，不插这一步', () => {
  expect(said('build-loop', 1, boardOf('call-tools'))[0]).toBe('try-moving');
  expect(said('build-loop', 1, cut(boardOf('call-tools'), 'module-context.messages', 'call.messages'))).toEqual(['repair-stack', '把备好的消息接回电话线', '“上下文组装”的“消息列表”→ LLM Call 的“消息列表”。']);
  expect(said('build-loop', 1, boardOf('build-loop'))[0]).not.toBe('repair-stack');
});
it('第四关导入：断了“工具结果”到实际输出那根，先叫他接回去；带着搭好的圈进来的、任务 1 起，都不催', () => {
  const carried = boardOf('call-tools'), broken = cut(carried, 'tool.results', 'output.toolResults');
  expect(said('build-loop', 1, broken)).toEqual(['repair-result', '把取回的资料接回出口', 'Tool Use 的“工具结果”→ 实际输出的“工具结果”。']);
  // 两根都断了，一根一根接。
  expect(said('build-loop', 1, cut(broken, 'module-context.messages', 'call.messages'))[0]).toBe('repair-stack');
  expect(said('build-loop', 1, boardOf('build-loop'))[0]).toBe('try-moving'); expect(said('build-loop', 2, broken)[0]).toBe('add-parts'); expect(said('build-loop', 3, boardOf('build-loop'))[0]).not.toMatch(/^repair/);
});
it('第四关任务 1：一开头不介绍；轮到哪一步，才介绍那一步用到的；先接了后面的，接上就补上；做完了不再介绍', () => {
  const level = guidedLevel('build-loop')!, due = (board: ModuleBoard, passed = false, seen: string[] = []) => introsDue(guideView(level, { ...GUIDE_START, task: 2 }, now(board, { passed, seen })));
  const full = boardOf('build-loop'), without = (...ids: string[]): ModuleBoard => ({ ...full, graph: { ...full.graph, edges: full.graph.edges.filter(edge => !ids.includes(edge.id)) } });
  expect(due(boardOf('call-tools'))).toEqual([]);
  const placed = without('initial', 'history-call', 'append-history', 'results-append', 'response-append', 'call-predicate'); expect(due(placed)).toEqual(['history.loop']);
  expect(due(without('append-history', 'results-append', 'response-append', 'call-predicate'))).toEqual(['history.loop', 'round.append']); expect(due(without('call-predicate'))).toEqual(['history.loop', 'round.append', 'branch.tools']);
  expect(due(without('initial', 'history-call', 'append-history', 'results-append', 'response-append'))).toEqual(['history.loop', 'branch.tools']);
  expect(due(full, true, ['second-seen'])).toEqual([]);
  // 别的任务、别的关照旧：一进任务就介绍新来的。
  expect(introsDue(guideView(guidedLevel('compose-messages')!, { ...GUIDE_START, task: 2 }, now({ graph: demoGraph('connect-model'), groups: [] })))).toEqual(['system.prompt', 'messages.build']);
});
