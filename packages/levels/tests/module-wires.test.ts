// 里外两段线：方案怎么读成画面上的线，画面上接线、删线、删卡怎么写回方案。
import { describe, expect, it } from 'vitest';
import { EditorGroupSchema, MODULE_KINDS } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasGraph, EditorGroup, ModuleKind, ModuleSegment } from '@agent-learning/contracts';
import { demoGraph } from '../../../apps/web/src/demo/graphs';
import { foldSession } from '../../../apps/web/src/editor/session-canvas/fold';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { codingReference, contextReference, getSessionLevel, memoryReference, sessionRoundReference, skillsReference, subagentsReference } from '../src';
import { findModules, MODULES, moduleCardId, moduleHome, moduleOfCard } from '../src/modules';
import { connectModuleWire, cutModuleWires, dropModuleCards, houseCards, moduleHolding, moduleWireError, moduleWires, openModulePorts, regroup, replaceGraph } from '../src/module-wires';
import type { ModuleBoard, ModuleWire } from '../src/module-wires';

const solved = solvedBuildLoop(), five = sessionRoundReference(solved, 5), six = contextReference(five, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4);
const nine = codingReference(getSessionLevel('coding-permissions')!.inherits.start(eight), 5), ten = subagentsReference(getSessionLevel('subagents')!.inherits.start(nine), 5);
const group = (module: ModuleKind, nodeIds: readonly string[]): EditorGroup => ({ id: moduleCardId(module), name: MODULES[module].name, nodeIds: [...nodeIds], collapsed: true, module });
/** 收好的一张画布。不写 only，凑得齐的都收。 */
const collected = (graph: CanvasGraph, only: readonly ModuleKind[] = MODULE_KINDS): ModuleBoard => ({ graph, groups: findModules(graph).filter(item => only.includes(item.module)).map(item => group(item.module, item.nodeIds)) });
const seg = (from: string, to: string, kind?: 'data' | 'control'): ModuleSegment => {
  const [a, out] = from.split('.') as [string, string], [b, into] = to.split('.') as [string, string];
  return { kind: kind ?? (['enter', 'repeat', 'again', 'done', 'under'].includes(into) || ['next', 'enter', 'again', 'done', 'under'].includes(out) ? 'control' : 'data'), from: { nodeId: a, port: out }, to: { nodeId: b, port: into } };
};
const line = ({ from, to }: Pick<ModuleSegment, 'from' | 'to'>) => `${from.nodeId}.${from.port} → ${to.nodeId}.${to.port}`;
const lines = (items: readonly Pick<ModuleSegment, 'from' | 'to'>[]) => items.map(line).sort();
const inside = (board: ModuleBoard, module: ModuleKind | null) => lines(moduleWires(board).wires.filter(wire => wire.inside === module));
/** 模块卡的口上接着的，外面那一段。 */
const outside = (board: ModuleBoard, module: ModuleKind) => lines(moduleWires(board).wires.filter(wire => wire.inside !== module && [wire.from.nodeId, wire.to.nodeId].includes(moduleCardId(module))));
let counter = 0;
const newId = () => `new-${++counter}`, fan = { fanIn: true, newId };
const idOf = (board: ModuleBoard, text: string) => { const wire = moduleWires(board).wires.find(item => line(item) === text); if (!wire) throw new Error(`没有这根：${text}\n${lines(moduleWires(board).wires).join('\n')}`); return wire.id; };
const cut = (board: ModuleBoard, ...texts: string[]) => cutModuleWires(board, texts.map(text => idOf(board, text)));
/** 存一遍再读出来：刷新页面以后就是这一份。 */
const reopened = (board: ModuleBoard): ModuleBoard => JSON.parse(JSON.stringify({ graph: board.graph, groups: board.groups.map(item => EditorGroupSchema.parse(item)) })) as ModuleBoard;
const segments = (board: ModuleBoard, module: ModuleKind) => lines(board.groups.find(item => item.module === module)?.segments ?? []);

describe('没有口可走的线：挪哪张卡就通', () => {
  const two = demoGraph('compose-messages'), id = (kind: string, graph: CanvasGraph) => graph.nodes.find(node => node.kind === kind)!.id;
  const card = (kind: string, name = 'mine'): CanvasGraph['nodes'][number] => ({ id: name, kind, version: '2.0.0', config: {} }), add = (board: ModuleBoard, ...edges: string[]): ModuleBoard => ({ ...board, graph: { ...board.graph, edges: [...board.graph.edges, ...edges.map(edge => ({ id: edge, ...seg(...edge.split(' → ') as [string, string]) }))] } });
  /** “上下文组装”收着，里面的消息组装删掉，又在外面拿了一张。 */
  const outsideCompose = (): ModuleBoard => { const board = dropModuleCards(collected(two), [id('messages.build', two)]); return { ...board, graph: { ...board.graph, nodes: [...board.graph.nodes, card('messages.build')] } }; };
  it('在外面拿的消息组装，里面的系统提示要接给它：没有口可走，收进“上下文组装”就通了；外面那根“消息列表”照旧', () => {
    const board = outsideCompose(), wired = add(board, `${id('system.prompt', two)}.text → mine.system`);
    expect(moduleWires(wired).strays).toHaveLength(1); const groups = houseCards(wired, board.graph);
    expect(moduleHolding(groups, 'mine')).toBe('context'); expect(moduleWires({ graph: wired.graph, groups }).strays).toEqual([]); expect(outside({ graph: wired.graph, groups }, 'context')).toEqual(['module-context.messages → call.messages']);
  });
  it('在外面已经接给 LLM Call 了，照样收得进去', () => {
    const board = add(outsideCompose(), 'mine.messages → call.messages'), wired = add(board, `${id('system.prompt', two)}.text → mine.system`), groups = houseCards(wired, board.graph);
    expect(moduleHolding(groups, 'mine')).toBe('context'); expect(moduleWires({ graph: wired.graph, groups }).strays).toEqual([]);
  });
  it('在里面拿的工具定义要接给外面的 LLM Call：拿到外面；LLM Call 不跟着收进去', () => {
    const start = collected(two), board = { graph: { ...start.graph, nodes: [...start.graph.nodes, card('tools.define')] }, groups: start.groups.map(item => ({ ...item, nodeIds: [...item.nodeIds, 'mine'] })) }, wired = add(board, 'mine.tools → call.tools');
    expect(moduleWires(wired).strays).toHaveLength(1); const groups = houseCards(wired, board.graph);
    expect(moduleHolding(groups, 'mine')).toBeNull(); expect(moduleHolding(groups, 'call')).toBeNull(); expect(moduleWires({ graph: wired.graph, groups }).strays).toEqual([]);
  });
  it('工具结果要接给外面的保存会话：还没接好、说不准归谁，看它接在谁的路上，收进“工具执行”', () => {
    const graph = foldSession(five), start = collected(graph, ['tools']), board = { ...start, graph: { ...start.graph, nodes: [...start.graph.nodes, card('session.save')] } }; expect(moduleHome(board.graph, 'mine')).toBeUndefined();
    expect(moduleHolding(houseCards(add(board, `${id('tools.execute', graph)}.results → mine.results`), board.graph), 'mine')).toBe('tools');
  });
  it('都有口走、原来就没有口的、挪了也不通的，谁也不挪，还是同一份', () => {
    const board = outsideCompose(); expect(houseCards(board, board.graph)).toBe(board.groups);
    const old = add(board, `${id('system.prompt', two)}.text → mine.system`); expect(houseCards(old, old.graph)).toBe(old.groups);
    const odd = add(collected(two), `${id('system.prompt', two)}.text → output.text`); expect(moduleWires(odd).strays).toHaveLength(1); expect(houseCards(odd, two)).toBe(odd.groups);
  });
});

describe('方案读成画面上的线', () => {
  it('没有模块：就是方案里那些线，编号也不变', () => {
    const graph = demoGraph('build-loop'), { wires, strays } = moduleWires({ graph, groups: [] });
    expect(wires.map(({ id, kind, from, to }) => ({ id, kind, from, to }))).toEqual(graph.edges); expect(strays).toEqual([]); expect(wires.every(wire => wire.inside === null && wire.edges[0] === wire.id)).toBe(true);
  });
  it('第四关：里外分两段，跨界的线自动走对口', () => {
    const board = collected(demoGraph('build-loop'));
    expect(outside(board, 'context')).toEqual(['module-context.messages → history.initial']);
    expect(inside(board, 'context')).toEqual(['compose.messages → module-context.messages', 'current.text → compose.currentInput', 'past.messages → compose.history', 'system.text → compose.system']);
    expect(outside(board, 'tools')).toEqual(['call.toolRequests → module-tools.toolRequests', 'module-tools.again → history.repeat', 'predicate.true → module-tools.enter']);
    expect(inside(board, 'tools')).toEqual(['got.next → module-tools.again', 'module-tools.enter → tool.enter', 'module-tools.toolRequests → tool.toolRequests', 'tool.next → got.enter', 'tool.results → got.content']);
    expect(openModulePorts(board)).toEqual([]);
  });
  it('第五关做完：答复处理有“再转一圈”和“办完”两个出口；几张卡可以接到同一个输出上', () => {
    const board = collected(foldSession(five));
    expect(outside(board, 'answer')).toEqual(['call.response → module-answer.response', 'module-answer.again → history.repeat', 'module-answer.done → output.enter', 'predicate.false → module-answer.enter']);
    expect(outside(board, 'tools')).toEqual(['call.response → module-tools.response', 'call.toolRequests → module-tools.toolRequests', 'module-tools.again → history.repeat', 'predicate.true → module-tools.enter']);
    expect(inside(board, 'tools').filter(text => text.endsWith('module-tools.again'))).toEqual(['round-append-tool.next → module-tools.again', 'session-read-tool.empty → module-tools.again']);
    const wire = moduleWires(board).wires.find(item => line(item) === 'module-tools.again → history.repeat')!;
    expect(wire.edges).toHaveLength(2); // 一根外面的线，方案里是两根
  });
  it('第六关做完：压缩在循环里，没超过去叫模型，压缩完再转一圈', () => {
    const graph = foldSession(six), board = collected(graph), to = (from: string) => outside(board, 'compaction').find(text => text.startsWith(`module-compaction.${from} `));
    expect(outside(board, 'compaction')).toHaveLength(3); expect(outside(board, 'compaction')).toContain('history.next → module-compaction.enter');
    expect(to('under')).toBe('module-compaction.under → call.enter'); expect(to('done')).toBe('module-compaction.done → history.repeat');
  });
  it.each([['第五关', five], ['第六关', six], ['第七关', seven], ['第八关', eight], ['第九关', nine], ['第十关', ten]] as const)('%s的参考收好以后，每根线都有口走，没有只接一头的', (_name, solution) => {
    const board = collected(foldSession(solution)), { wires, strays } = moduleWires(board);
    expect(board.groups).toHaveLength(solution === five ? 3 : 4); expect(strays).toEqual([]); expect(openModulePorts(board)).toEqual([]);
    expect(wires.every(wire => wire.edges.length > 0)).toBe(true); expect(new Set(wires.map(wire => wire.id)).size).toBe(wires.length);
    expect(new Set(wires.flatMap(wire => wire.edges))).toEqual(new Set(board.graph.edges.map(edge => edge.id)));
  });
  it('第六关任务 2：压缩里面接好了、外面一根都没有，不算接错', () => {
    const board = collected(foldSession(contextReference(five, 2)));
    expect(outside(board, 'compaction')).toEqual([]); expect(inside(board, 'compaction')).toHaveLength(5); expect(openModulePorts(board).filter(item => item.module === 'compaction')).toEqual([]);
  });
  it('没有口给它走的线：方案里照旧，单独列出来，删得掉', () => {
    const graph = foldSession(five), odd: CanvasEdge = { id: 'odd', ...seg('tool.results', 'output.toolResults') }, board = collected({ ...graph, edges: [...graph.edges, odd] });
    expect(moduleWires(board).strays).toEqual([odd]);
    expect(cutModuleWires(board, ['odd']).graph.edges).toEqual(graph.edges);
  });
});

describe('一段一段接，两头都接上才进方案', () => {
  const full = collected(foldSession(sessionRoundReference(solved, 2))), response = 'call.response → module-tools.response', use = 'module-tools.response → session-save-tool.response';
  const bare = cut(full, response, use);
  it('先接外面：方案不变，提示“里面还没用上”；再接里面：方案里多一根卡接卡的线', () => {
    expect(bare.graph.edges).toHaveLength(full.graph.edges.length - 1); expect(openModulePorts(bare)).toEqual([]);
    const out = connectModuleWire(bare, seg('call.response', 'module-tools.response'), fan);
    expect(out.graph.edges).toEqual(bare.graph.edges); expect(segments(out, 'tools')).toEqual([response]);
    expect(openModulePorts(out)).toMatchObject([{ module: 'tools', port: { id: 'response' }, missing: 'inside', text: '“工具执行”的“原始响应”，里面还没用上。' }]);
    const both = connectModuleWire(reopened(out), seg('module-tools.response', 'session-save-tool.response'), { fanIn: true, newId: () => 'joined' });
    expect(both.graph.edges).toEqual([...bare.graph.edges, { id: 'joined', ...seg('call.response', 'session-save-tool.response') }]);
    expect(both.groups).toEqual(full.groups); expect(openModulePorts(both)).toEqual([]);
  });
  it('先接里面：提示“外面还没接”；接的先后不影响结果', () => {
    const half = connectModuleWire(bare, seg('module-tools.response', 'session-save-tool.response'), fan);
    expect(half.graph.edges).toEqual(bare.graph.edges); expect(segments(half, 'tools')).toEqual([use]);
    expect(openModulePorts(half).map(item => item.text)).toEqual(['“工具执行”的“原始响应”，外面还没接。']);
    expect(lines(connectModuleWire(reopened(half), seg('call.response', 'module-tools.response'), fan).graph.edges)).toEqual(lines(full.graph.edges));
  });
  it('输出口：先接里面，说外面还没接；先接外面，说里面还没接', () => {
    const open = cut(full, 'module-tools.again → history.repeat', 'session-save-tool.next → module-tools.again');
    const texts = (from: string, to: string) => openModulePorts(connectModuleWire(open, seg(from, to), fan)).map(item => item.text);
    expect(texts('session-save-tool.next', 'module-tools.again')).toEqual(['“工具执行”的“再转一圈”，外面还没接。']);
    expect(texts('module-tools.again', 'history.repeat')).toEqual(['“工具执行”的“再转一圈”，里面还没接。']);
  });
  it('一个输入块接到里面好几张卡：外面一接，方案里一次多出好几根', () => {
    const cutOut = cut(full, response), extra = connectModuleWire(cutOut, seg('module-tools.response', 'got.content'), fan); // 换掉“更新本轮上下文”原来收的工具结果
    expect(inside(extra, 'tools')).toContain('module-tools.response → got.content'); expect(inside(extra, 'tools')).not.toContain('tool.results → got.content');
    const both = connectModuleWire(extra, seg('call.response', 'module-tools.response'), fan);
    expect(lines(both.graph.edges)).toEqual(expect.arrayContaining(['call.response → got.content', 'call.response → session-save-tool.response']));
    expect(moduleWires(both).wires.find(wire => line(wire) === response)!.edges).toHaveLength(2);
  });
  it('删外面那一段，里面那段还在；反过来也一样。接回来，和原来一样', () => {
    const a = cut(full, response), b = cut(full, use);
    expect(segments(a, 'tools')).toEqual([use]); expect(segments(b, 'tools')).toEqual([response]); expect(lines(a.graph.edges)).toEqual(lines(b.graph.edges));
    expect(lines(connectModuleWire(a, seg('call.response', 'module-tools.response'), fan).graph.edges)).toEqual(lines(full.graph.edges));
  });
  it('一根外面的线顶着方案里两根：删它，两根一起没；里面两段都留着', () => {
    const board = collected(foldSession(five)), after = cut(board, 'module-tools.again → history.repeat');
    expect(after.graph.edges).toHaveLength(board.graph.edges.length - 2); expect(segments(after, 'tools')).toEqual(['round-append-tool.next → module-tools.again', 'session-read-tool.empty → module-tools.again']);
  });
  it('两个模块之间：三段接齐才进方案', () => {
    let board = collected(foldSession(six)); const total = board.graph.edges.length;
    // 压缩完，直接去答复处理：里外三段。
    board = connectModuleWire(board, seg('module-compaction.done', 'module-answer.enter'), fan);
    expect(lines(board.graph.edges)).toContain('compact-update.next → session-save-answer.enter'); expect(board.graph.edges).toHaveLength(total);
    const open = cut(board, 'compact-update.next → module-compaction.done');
    expect(lines(open.graph.edges)).not.toContain('compact-update.next → session-save-answer.enter'); expect(segments(open, 'compaction')).toEqual(['module-compaction.done → module-answer.enter']);
    expect(lines(connectModuleWire(reopened(open), seg('compact-update.next', 'module-compaction.done'), fan).graph.edges)).toEqual(lines(board.graph.edges));
  });
});

describe('哪个输出口，听学习者的', () => {
  const board = collected(foldSession(sessionRoundReference(solved, 4)));
  it('没有补充的那根本来去“办完”，改接到“再转一圈”：方案跟着改，读回来还是他接的那样', () => {
    const next = connectModuleWire(board, seg('session-read-answer.empty', 'module-answer.again'), fan);
    expect(lines(next.graph.edges)).toContain('session-read-answer.empty → history.repeat'); expect(lines(next.graph.edges)).not.toContain('session-read-answer.empty → output.enter');
    expect(inside(reopened(next), 'answer')).toEqual(expect.arrayContaining(['round-append-answer.next → module-answer.again', 'session-read-answer.empty → module-answer.again']));
    expect(segments(next, 'answer')).toEqual(['module-answer.done → output.enter']); // 外面那段没人用了，还接着
  });
  it('“办完”接回循环历史、“再转一圈”接去别处：看线看不出来的，记下来', () => {
    let next = cut(board, 'module-answer.again → history.repeat', 'module-answer.done → output.enter');
    next = connectModuleWire(connectModuleWire(next, seg('module-answer.done', 'history.repeat'), fan), seg('module-answer.again', 'output.enter'), fan);
    const saved = reopened(next);
    expect(lines(saved.graph.edges)).toEqual(expect.arrayContaining(['session-read-answer.empty → history.repeat', 'round-append-answer.next → output.enter']));
    expect(outside(saved, 'answer')).toEqual(expect.arrayContaining(['module-answer.again → output.enter', 'module-answer.done → history.repeat']));
  });
});

describe('接不上的，说得出为什么，画布不变', () => {
  const board = collected(foldSession(five));
  it.each([
    ['一头在里、一头在外，要分两段', seg('call.response', 'session-save-tool.response'), 'MODULE_SIDE'],
    ['拿输入当输出接', seg('tool.toolRequests', 'module-tools.toolRequests'), 'PORT_DIRECTION'],
    ['里面的卡接到自己模块的输入口', seg('session-read-tool.supplements', 'module-tools.response'), 'PORT_TYPE'],
    ['外面的卡接到模块的输出口', seg('call.next', 'module-tools.again'), 'MODULE_SIDE'],
    ['种类不对', seg('call.toolRequests', 'module-tools.response'), 'PORT_TYPE'],
    ['数据线接到执行线的口', seg('call.response', 'module-tools.enter', 'data'), 'PORT_TYPE'],
    ['没收着的模块', seg('history.next', 'module-compaction.enter'), 'UNKNOWN_PORT'],
    ['没有这个口', seg('call.text', 'module-tools.text'), 'UNKNOWN_PORT'],
    ['模块接自己', seg('module-tools.again', 'module-tools.enter'), 'MODULE_SIDE'],
  ])('%s', (_name, wire, code) => {
    expect(moduleWireError(board, wire)).toBe(code); expect(() => connectModuleWire(board, wire, fan)).toThrow(code);
  });
  it('能接的是 null：外面、里面、模块接模块', () => {
    for (const wire of [seg('call.response', 'module-tools.response'), seg('module-tools.response', 'session-save-tool.response'), seg('module-context.messages', 'history.initial'), seg('module-tools.again', 'module-answer.enter')]) expect(moduleWireError(board, wire)).toBeNull();
  });
  it('一个收数据的口只有一个来处，一个出口只去一个地方：新接的换掉旧的；第一到第四关，执行线的入口也只收一根', () => {
    const next = connectModuleWire(board, seg('module-tools.again', 'output.enter'), fan);
    expect(outside(next, 'tools')).toContain('module-tools.again → output.enter'); expect(outside(next, 'tools')).not.toContain('module-tools.again → history.repeat');
    expect(outside(next, 'answer')).toContain('module-answer.done → output.enter'); // 会话关，入口能收好几根
    const four = collected(demoGraph('build-loop')), moved = connectModuleWire(four, seg('module-tools.again', 'output.enter'), { newId });
    expect(lines(moved.graph.edges)).toContain('got.next → output.enter'); expect(lines(moved.graph.edges)).not.toContain('predicate.false → output.enter');
  });
  it('拖着一根线的一头改接：原来那根让出来', () => {
    const from = idOf(board, 'call.response → module-tools.response'), next = connectModuleWire(board, seg('call.response', 'module-answer.response'), { ...fan, replacing: from });
    expect(outside(next, 'tools')).not.toContain('call.response → module-tools.response'); expect(outside(next, 'answer')).toContain('call.response → module-answer.response');
  });
});

describe('删卡、收、拆', () => {
  const board = collected(foldSession(five));
  it('删掉里面一张：连着它的线没了，外面那一段还接在模块卡上', () => {
    const next = dropModuleCards(board, ['session-save-answer']);
    expect(next.graph.nodes.map(node => node.id)).not.toContain('session-save-answer'); expect(next.groups.find(item => item.module === 'answer')!.nodeIds).not.toContain('session-save-answer');
    expect(outside(next, 'answer')).toEqual(outside(board, 'answer')); expect(openModulePorts(next).map(item => item.text)).toEqual(['“答复处理”的“进入”，里面还没用上。']); // “原始响应”还喂着“检查下一任务”
  });
  it('删到一张都不剩，模块也没了', () => {
    const next = dropModuleCards(board, board.groups.find(item => item.module === 'answer')!.nodeIds);
    expect(next.groups.map(item => item.module)).toEqual(['context', 'tools']); expect(moduleWires(next).wires.some(wire => [wire.from.nodeId, wire.to.nodeId].includes('module-answer'))).toBe(false);
  });
  it('收了，后来又没了，都不动方案：只换组，两头接齐的线一根不少', () => {
    const graph = foldSession(six); let groups: EditorGroup[] = [];
    for (const { module, nodeIds } of findModules(graph)) groups = regroup({ graph, groups }, [...groups, group(module, nodeIds)]);
    expect(groups).toEqual(collected(graph).groups);
    for (const module of MODULE_KINDS) groups = regroup({ graph, groups }, groups.filter(item => item.module !== module));
    expect(groups).toEqual([]); expect(moduleWires({ graph, groups }).wires.map(wire => wire.id)).toEqual(graph.edges.map(edge => edge.id));
  });
  it('模块没了，只接了一头的那段没地方接了，一起去掉；别的模块的还在', () => {
    const half = cut(board, 'call.response → module-tools.response', 'module-answer.again → history.repeat');
    const groups = regroup(half, half.groups.filter(item => item.module !== 'tools'));
    expect(groups.find(item => item.module === 'answer')!.segments).toEqual(half.groups.find(item => item.module === 'answer')!.segments); expect(moduleWires({ graph: half.graph, groups }).wires.some(wire => wire.to.nodeId === 'module-tools')).toBe(false);
  });
  it('外面半段接着的那张卡收进了别的模块：半段跟着改成从那个模块的口出来', () => {
    // 压缩还没收。压缩完去答复处理，可答复处理里面的“进入”还没接。
    let open: ModuleBoard = collected(foldSession(six), ['context', 'tools', 'answer']);
    open = connectModuleWire(cut(open, 'module-answer.enter → session-save-answer.enter'), seg('compact-update.next', 'module-answer.enter'), fan);
    expect(segments(open, 'answer')).toContain('compact-update.next → module-answer.enter');
    const compaction = findModules(open.graph).find(item => item.module === 'compaction')!, next = { graph: open.graph, groups: regroup(open, [...open.groups, group('compaction', compaction.nodeIds)]) };
    expect(inside(next, 'compaction')).toContain('compact-update.next → module-compaction.done'); expect(outside(next, 'compaction')).toContain('module-compaction.done → module-answer.enter');
    const back = { graph: next.graph, groups: regroup(next, next.groups.filter(item => item.module !== 'compaction')) };
    expect(lines(moduleWires(back).wires)).toEqual(lines(moduleWires(open).wires));
  });
});

describe('存着的对不上了，也不出错', () => {
  const board = collected(foldSession(five)), stale = (extra: ModuleSegment[]): ModuleBoard => ({ graph: board.graph, groups: board.groups.map(item => item.module === 'tools' ? { ...item, segments: extra } : item) });
  it('卡没了、口没了、一头在里一头在外、那张卡的口上已经有别的线：都不算数', () => {
    const extra = [seg('gone.next', 'module-tools.enter'), seg('call.response', 'module-tools.nothing', 'data'), seg('call.response', 'session-save-tool.response'), seg('session-load.history', 'module-tools.response'), seg('got.next', 'module-tools.again')];
    expect(moduleWires(stale(extra))).toEqual(moduleWires(board));
  });
  it('方案在别处改过，接上就会通的那一段不算数', () => {
    const graph = { ...board.graph, edges: board.graph.edges.filter(edge => line(edge) !== 'call.response → session-save-tool.response') };
    const both = { graph, groups: board.groups.map(item => item.module === 'tools' ? { ...item, segments: [seg('call.response', 'module-tools.response'), seg('module-tools.response', 'session-save-tool.response')] } : item) };
    expect(outside(both, 'tools')).toContain('call.response → module-tools.response'); expect(inside(both, 'tools')).not.toContain('module-tools.response → session-save-tool.response');
  });
  it('替他接好一步：方案里的线先占口，抢口的半段让出来，别的半段留着', () => {
    const open = cut(board, 'module-tools.again → history.repeat', 'session-read-tool.empty → module-tools.again', 'round-append-tool.next → module-tools.again', 'call.response → module-answer.response');
    const half = connectModuleWire(open, seg('module-tools.again', 'output.enter'), fan), solution = { ...half.graph, edges: [...half.graph.edges, { id: 'helped', ...seg('session-read-tool.empty', 'history.repeat') }] };
    expect(moduleWires({ graph: solution, groups: half.groups }).strays.map(edge => edge.id)).toEqual(['helped']); // 只看存着的：半段占着口
    const next = replaceGraph(solution, half.groups);
    expect(next.graph).toBe(solution); expect(moduleWires(next).strays).toEqual([]); expect(outside(next, 'tools')).toContain('module-tools.again → history.repeat'); expect(outside(next, 'tools')).not.toContain('module-tools.again → output.enter');
    expect(segments(next, 'answer')).toEqual(segments(half, 'answer')); expect(segments(half, 'answer').length).toBeGreaterThan(0);
  });
  it('那张卡的口上，方案里已经有别的线了：存着的半段不算数', () => {
    const open = cut(board, 'module-tools.again → history.repeat'), graph = { ...open.graph, edges: [...open.graph.edges, { id: 'other', ...seg('session-read-tool.empty', 'got.enter') }] };
    const wiring = moduleWires({ graph, groups: open.groups }); expect(wiring.strays).toEqual([]); expect(lines(wiring.wires)).toContain('session-read-tool.empty → got.enter'); expect(lines(wiring.wires)).not.toContain('session-read-tool.empty → module-tools.again');
  });
  it('以前随便合的组不算模块：线照原样', () => {
    const groups: EditorGroup[] = [{ id: 'group-1', name: '叠好的消息', nodeIds: ['call', 'history'], collapsed: true }];
    expect(moduleHolding(groups, 'call')).toBeNull(); expect(moduleWires({ graph: board.graph, groups }).wires.map(wire => wire.id)).toEqual(board.graph.edges.map(edge => edge.id));
    expect(moduleWires({ graph: board.graph, groups: [...groups, ...board.groups] })).toEqual(moduleWires(board));
  });
});

describe('随便接、随便删、随便收拆', () => {
  // 每一步都核对两件事：画面上的线正好是他接的那些（存一遍再读也一样）；方案里的线正好是两头接齐的那些。
  const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const key = ({ kind, from, to }: ModuleSegment) => `${kind}/${from.nodeId}:${from.port}/${to.nodeId}:${to.port}`, card = (point: { nodeId: string }) => !moduleOfCard(point.nodeId);
  /** 不用被测的代码，自己把线串一遍。 */
  const complete = (wires: readonly ModuleSegment[]) => {
    const reach = (from: ModuleSegment['from']): ModuleSegment['to'][] => wires.filter(wire => wire.from.nodeId === from.nodeId && wire.from.port === from.port).flatMap(wire => card(wire.to) ? [wire.to] : reach(wire.to));
    return [...new Set(wires.filter(wire => card(wire.from)).flatMap(wire => (card(wire.to) ? [wire.to] : reach(wire.to)).map(to => key({ kind: wire.kind, from: wire.from, to }))))].sort();
  };
  const ports = (graph: CanvasGraph) => { const all = new Map<string, { nodeId: string; port: string }>(); for (const edge of graph.edges) for (const point of [edge.from, edge.to]) all.set(`${point.nodeId}.${point.port}`, point); for (const kind of MODULE_KINDS) for (const port of MODULES[kind].ports) all.set(`${kind}.${port.id}`, { nodeId: moduleCardId(kind), port: port.id }); return [...all.values()]; };
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('第 %i 组', seed => {
    const random = rng(seed), pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
    const start = foldSession(seed % 2 ? six : ten), ends = ports(start), modules = findModules(start);
    let board: ModuleBoard = collected(start), done = 0;
    for (let step = 0; step < 220; step++) {
      const before = moduleWires(board), move = random(); let expected: string[] | undefined;
      if (move < .5) {
        const pairs = ends.flatMap(from => ends.flatMap(to => (['data', 'control'] as const).map(kind => ({ kind, from, to })))).filter(() => random() < .06).filter(wire => moduleWireError(board, wire) === null);
        if (!pairs.length) continue;
        const wire = pick(pairs), clash = (item: ModuleWire) => item.kind === wire.kind && (wire.kind === 'data' ? item.to.nodeId === wire.to.nodeId && item.to.port === wire.to.port : item.from.nodeId === wire.from.nodeId && item.from.port === wire.from.port);
        board = connectModuleWire(board, wire, fan);
        expected = [...new Set([...before.wires.filter(item => !clash(item)).map(key), key(wire)])];
      } else if (move < .8) {
        if (!before.wires.length) continue;
        const gone = pick(before.wires); board = cutModuleWires(board, [gone.id]); expected = before.wires.filter(item => item.id !== gone.id).map(key);
      } else if (move < .84) {
        const node = pick(board.graph.nodes); if (board.graph.nodes.length < 14) continue;
        board = dropModuleCards(board, [node.id]);
      } else if (move < .88) {
        const loose = board.graph.nodes.filter(node => !board.groups.some(item => item.nodeIds.includes(node.id))), into = board.groups.length ? pick(board.groups) : undefined;
        if (!loose.length || !into) continue;
        const { id } = pick(loose), graph = board.graph; board = { graph, groups: regroup(board, board.groups.map(item => item === into ? { ...item, nodeIds: [...item.nodeIds, id] } : item)) };
      } else {
        const { module, nodeIds } = pick(modules), held = board.groups.some(item => item.module === module), graph = board.graph, live = nodeIds.filter(id => graph.nodes.some(node => node.id === id) && !board.groups.some(item => item.nodeIds.includes(id)));
        if (!held && !live.length) continue;
        board = { graph, groups: regroup(board, held ? board.groups.filter(item => item.module !== module) : [...board.groups, group(module, live)]) };
        expect(board.graph).toBe(graph);
      }
      const now = moduleWires(board), saved = moduleWires(reopened(board)); done++;
      if (expected) { // 他接的一根不少。口空出来以后，原来没口走的线可以走进来，除了它们一根不多。
        const shown = new Map(now.wires.map(wire => [key(wire), wire])), loose = new Set(before.strays.map(edge => edge.id));
        expect(expected.filter(item => !shown.has(item))).toEqual([]);
        for (const item of expected) shown.delete(item);
        expect([...shown.values()].filter(wire => !wire.edges.length || wire.edges.some(id => !loose.has(id))).map(key)).toEqual([]);
      }
      // 存着的每一段都画得出来，没有占地方的死数据。
      const drawn = new Set(now.wires.map(key)); expect(board.groups.flatMap(item => item.segments ?? []).map(key).filter(item => !drawn.has(item))).toEqual([]);
      expect(saved).toEqual(now); expect(new Set(now.wires.map(wire => wire.id)).size).toBe(now.wires.length);
      expect(board.graph.edges.map(key).sort()).toEqual([...new Set([...complete(now.wires), ...now.strays.map(key)])].sort());
      expect(new Set(now.wires.flatMap(wire => wire.edges))).toEqual(new Set(board.graph.edges.filter(edge => !now.strays.includes(edge)).map(edge => edge.id)));
    }
    expect(done).toBeGreaterThan(150);
  });
});
