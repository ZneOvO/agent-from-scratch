// 四个模块圈到哪、少了多了怎么说。图都是各关接好的样子：第一到第四关是演示那几张，第五关起由 foldSession 画出来。
import { describe, expect, it } from 'vitest';
import { EditorGroupSchema, MODULE_KINDS } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasGraph, EditorGroup, ModuleKind } from '@agent-learning/contracts';
import { demoGraph } from '../../../apps/web/src/demo/graphs';
import { foldSession } from '../../../apps/web/src/editor/session-canvas/fold';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { codingReference, contextReference, getSessionLevel, memoryReference, sessionRoundReference, skillsReference, subagentsReference } from '../src';
import type { SessionRound } from '../src/session-control';
import { findModules, MODULES, moduleCardId, moduleOfCard, moduleParts, modulePorts, recognise } from '../src/modules';

const solved = solvedBuildLoop(), five = sessionRoundReference(solved, 5), six = contextReference(five, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4);
const nine = codingReference(getSessionLevel('coding-permissions')!.inherits.start(eight), 5), ten = subagentsReference(getSessionLevel('subagents')!.inherits.start(nine), 5);
const L5 = (round: SessionRound) => foldSession(sessionRoundReference(solved, round)), L6 = (round: number) => foldSession(contextReference(five, round));
const found = (graph: CanvasGraph) => Object.fromEntries(findModules(graph).map(({ module, nodeIds }) => [module, [...nodeIds].sort()]));
const sorted = (...ids: string[]) => ids.sort();

const context = ['current', 'past', 'system', 'compose'], tools = ['tool', 'got'], toolsFive = [...tools, 'session-save-tool', 'session-read-tool', 'round-append-tool'];
const answer = ['session-save-answer', 'session-read-answer', 'round-append-answer', 'session-next'], compaction = ['context-check', 'compact-split', 'compact-call', 'compact-update'];

/** 同一张图换一套编号、把卡和线的先后倒过来：认模块不看编号，也不看先后。 */
function disguised(graph: CanvasGraph): { graph: CanvasGraph; id: (from: string) => string } {
  const ids = new Map(graph.nodes.map((node, index) => [node.id, `x${(index * 7) % 101}-${index}`])), id = (from: string) => ids.get(from)!;
  return { id, graph: { ...graph, nodes: graph.nodes.map(node => ({ ...node, id: id(node.id) })).reverse(), edges: graph.edges.map((edge, index) => ({ ...edge, id: `w${index}`, from: { ...edge.from, nodeId: id(edge.from.nodeId) }, to: { ...edge.to, nodeId: id(edge.to.nodeId) } })).reverse() } };
}
const without = (graph: CanvasGraph, ...gone: string[]): CanvasGraph => ({ ...graph, nodes: graph.nodes.filter(node => !gone.includes(node.id)), edges: graph.edges.filter(edge => !gone.includes(edge.from.nodeId) && !gone.includes(edge.to.nodeId)) });
const cut = (graph: CanvasGraph, gone: (edge: CanvasEdge) => boolean): CanvasGraph => ({ ...graph, edges: graph.edges.filter(edge => !gone(edge)) });
const wire = (from: string, to: string): CanvasEdge => { const [a, out] = from.split('.') as [string, string], [b, into] = to.split('.') as [string, string], control = ['enter', 'repeat'].includes(into); return { id: `${from}>${to}`, kind: control ? 'control' : 'data', from: { nodeId: a, port: out }, to: { nodeId: b, port: into } }; };
const text = (graph: CanvasGraph, ids: string[], groups: EditorGroup[] = [], names: Record<string, string> = {}) => { const result = recognise(graph, ids, { groups, names }); return result.ok ? `收成${MODULES[result.module].name}` : result.text; };
const group = (module: ModuleKind, nodeIds: string[]): EditorGroup => ({ id: moduleCardId(module), name: MODULES[module].name, nodeIds, collapsed: true, module });

describe('四个模块的定义', () => {
  it('名字、一句话、颜色、口，和任务书第二节那张表一样', () => {
    expect(MODULE_KINDS.map(kind => { const { name, line, color, ports } = MODULES[kind]; return [name, line, color, ports.map(port => `${port.direction === 'input' ? '入' : '出'}·${port.name}`).join(' ')]; })).toEqual([
      ['上下文组装', '把发给模型的消息备齐', 'blue', '出·消息列表'],
      ['工具执行', '执行工具，把结果带回来', 'orange', '入·进入 入·工具请求 入·原始响应 出·再转一圈'],
      ['答复处理', '存下答复，看补充和排队的', 'green', '入·进入 入·原始响应 出·再转一圈 出·办完'],
      ['上下文压缩', '快放不下时，把旧的写成摘要', 'purple', '入·进入 出·没超过 出·压缩完'],
    ]);
  });
  it('“工具执行”的“原始响应”从第五关任务 2 起才露出来；已经有线接着的，什么时候都露', () => {
    const names = (level: number, round: number, wired: string[] = []) => modulePorts('tools', { level, round }, wired).map(port => port.id);
    expect(names(3, 2)).toEqual(['enter', 'toolRequests', 'again']); expect(names(5, 1)).toEqual(['enter', 'toolRequests', 'again']);
    expect(names(5, 2)).toEqual(['enter', 'toolRequests', 'response', 'again']); expect(names(6, 1)).toContain('response'); expect(names(4, 1, ['response'])).toContain('response');
  });
  it('模块卡的编号一种一个，普通卡的编号认不成模块卡', () => {
    for (const kind of MODULE_KINDS) expect(moduleOfCard(moduleCardId(kind))).toBe(kind);
    expect(moduleOfCard('compose')).toBeUndefined(); expect(moduleOfCard('module-other')).toBeUndefined();
  });
});

describe('每一关圈到哪', () => {
  const cases: [string, CanvasGraph, Record<string, string[]>][] = [
    ['第一关：没有模块', demoGraph('connect-model'), {}],
    ['第二关：上下文组装', demoGraph('compose-messages'), { context }],
    ['第三关：只有一张 Tool Use，收不成工具执行', demoGraph('call-tools'), { context }],
    ['第四关：Tool Use 和带结果回去的那张', demoGraph('build-loop'), { context, tools }],
    ['第五关任务 1', L5(1), { context, tools }],
    ['第五关任务 2：存一次的那张进工具执行；答复那边只有一张，还收不成', L5(2), { context, tools: [...tools, 'session-save-tool'] }],
    ['第五关任务 3：加载会话进上下文组装，不用了的“历史消息”跟着进去', L5(3), { context: [...context, 'session-load'], tools: [...tools, 'session-save-tool'] }],
    ['第五关任务 4：两边都看补充', L5(4), { context: [...context, 'session-load'], tools: toolsFive, answer: answer.slice(0, 3) }],
    ['第五关任务 5：答复那边再看排队的', L5(5), { context: [...context, 'session-load'], tools: toolsFive, answer }],
    ['第六关任务 1', L6(1), { context: [...context, 'session-load'], tools: toolsFive, answer }],
    ['第六关任务 2：检查用量还没有，外面也没线，压缩那三张也算齐', L6(2), { context: [...context, 'session-load'], tools: toolsFive, answer, compaction: compaction.slice(1) }],
    ['第六关任务 4：检查用量也进去', L6(4), { context: [...context, 'session-load'], tools: toolsFive, answer, compaction }],
    ['第七关：Skill 清单进上下文组装', foldSession(seven), { context: [...context, 'session-load', 'skill-list'], tools: toolsFive, answer, compaction }],
    ['第八关：记忆也进去', foldSession(eight), { context: [...context, 'session-load', 'skill-list', 'memory'], tools: toolsFive, answer, compaction }],
    ['第九关：权限进工具执行', foldSession(nine), { context: [...context, 'session-load', 'skill-list', 'memory'], tools: [...toolsFive, 'permissions'], answer, compaction }],
    ['第十关', foldSession(ten), { context: [...context, 'session-load', 'skill-list', 'memory'], tools: [...toolsFive, 'permissions'], answer, compaction }],
  ];
  it.each(cases)('%s', (_name, graph, expected) => {
    expect(found(graph)).toEqual(Object.fromEntries(Object.entries(expected).map(([kind, ids]) => [kind, [...ids].sort()])));
    // 圈到的几张，选中就收得成；换一套编号、换个先后也一样。
    const other = disguised(graph);
    for (const { module, nodeIds } of findModules(graph)) {
      expect(recognise(graph, nodeIds)).toMatchObject({ ok: true, module });
      expect(recognise(other.graph, nodeIds.map(other.id))).toMatchObject({ ok: true, module });
    }
    expect(Object.fromEntries(findModules(other.graph).map(({ module, nodeIds }) => [module, [...nodeIds].sort()]))).toEqual(Object.fromEntries(Object.entries(expected).map(([kind, ids]) => [kind, ids.map(other.id).sort()])));
  });
  it('主干留在外面：循环历史、本轮新增上下文、工具定义、答话的 LLM Call、记模型说的话那张、是否有工具请求、实际输出', () => {
    const inside = new Set(findModules(foldSession(ten)).flatMap(item => item.nodeIds));
    expect(foldSession(ten).nodes.map(node => node.id).filter(id => !inside.has(id)).sort()).toEqual(sorted('history', 'round', 'definitions', 'call', 'said', 'predicate', 'output'));
  });
  it('和参考接得不一样也认：先看补充再存、存的那张接在前面、答复那边直接回循环', () => {
    const graph = L5(4), order = (a: string, b: string) => { // got → a → b，两张换个先后
      const kept = cut(graph, edge => edge.kind === 'control' && ['got', 'session-save-tool', 'session-read-tool', 'round-append-tool'].includes(edge.from.nodeId));
      return { ...kept, edges: [...kept.edges, wire(`got.next`, `${a}.enter`), wire('session-read-tool.take', 'round-append-tool.enter'), wire('session-read-tool.empty', `${a === 'session-read-tool' ? b : 'history'}.${a === 'session-read-tool' ? 'enter' : 'repeat'}`), wire('round-append-tool.next', `${a === 'session-read-tool' ? b : 'history'}.${a === 'session-read-tool' ? 'enter' : 'repeat'}`), wire('session-save-tool.next', a === 'session-read-tool' ? 'history.repeat' : `${b}.enter`)] };
    };
    expect(found(order('session-read-tool', 'session-save-tool')).tools).toEqual(sorted(...toolsFive));
    expect(found(order('session-save-tool', 'session-read-tool')).tools).toEqual(sorted(...toolsFive));
  });
  it('没接完的：接到哪算到哪。Skill 清单插了一半，照样是备消息的', () => {
    const half = cut(foldSession(seven), edge => edge.from.nodeId === 'skill-list'); // 清单收了提示，还没交给消息组装
    expect(found(half).context).toEqual(sorted(...context, 'session-load', 'skill-list'));
    expect(moduleParts(half, 'context').loose).toEqual(expect.arrayContaining(['skill-list', 'past']));
  });
  it('两张 LLM Call 分得出：接着循环的是答话的，夹在划分和换摘要中间的是写摘要的', () => {
    const graph = L6(2), chainless = cut(graph, edge => edge.kind === 'control' && ['compact-split', 'compact-call'].includes(edge.from.nodeId));
    expect(found(chainless).compaction).toEqual(sorted(...compaction.slice(1)));
    // 压缩那几张一根线都没有，剩下的那张也只能是写摘要的。
    expect(found(cut(graph, edge => [edge.from.nodeId, edge.to.nodeId].some(id => compaction.includes(id)))).compaction).toEqual(sorted(...compaction.slice(1)));
  });
  it('备料还接给了别的卡，就不只给它备料：留在外面', () => {
    const graph = demoGraph('compose-messages'), shared = { ...graph, edges: [...graph.edges, wire('current.text', 'call.text')] };
    expect(found(shared).context).toEqual(sorted('past', 'system', 'compose'));
    expect(text(shared, context)).toBe('“本轮用户消息”还接给了别的卡，不只给它备料，留在外面。');
  });
});

describe('点“收成模块”，少了多了怎么说', () => {
  const four = demoGraph('build-loop'), full = L5(5), ending = L6(4), last = foldSession(nine);
  it('选得正好，就收成', () => {
    expect(text(four, context)).toBe('收成上下文组装'); expect(text(four, tools)).toBe('收成工具执行');
    expect(text(full, answer)).toBe('收成答复处理'); expect(text(ending, compaction)).toBe('收成上下文压缩');
  });
  it('没接线的备料，选不选都行', () => {
    const base = [...context.filter(id => id !== 'past'), 'session-load'];
    expect(text(full, base)).toBe('收成上下文组装'); expect(text(full, [...base, 'past'])).toBe('收成上下文组装');
  });
  it('少一样：说它做什么，也是这件事', () => {
    expect(text(full, toolsFive.filter(id => id !== 'got'))).toBe('还差“更新本轮上下文”：它把工具结果带回去，也是这件事。');
    expect(text(full, toolsFive.filter(id => id !== 'round-append-tool'))).toBe('还差“更新本轮上下文”：它把客人补的话带回去，也是这件事。');
    expect(text(full, toolsFive.filter(id => id !== 'session-save-tool'))).toBe('还差“保存会话”：它把工具结果存下来，也是这件事。');
    expect(text(full, toolsFive.filter(id => id !== 'session-read-tool'))).toBe('还差“读取补充”：它看客人有没有补一句，也是这件事。');
    expect(text(full, toolsFive.filter(id => id !== 'tool'))).toBe('还差“Tool Use”：它执行工具，这件事从它开始。');
    expect(text(full, answer.filter(id => id !== 'session-save-answer'))).toBe('还差“保存会话”：它把答复存下来，也是这件事。');
    expect(text(full, answer.filter(id => id !== 'session-next'))).toBe('还差“检查下一任务”：它看后面还有没有排队的，也是这件事。');
    expect(text(four, context.filter(id => id !== 'compose'))).toBe('还差“消息组装”：它把这几样拼成一份消息，是这件事的最后一步。');
    expect(text(four, context.filter(id => id !== 'system'))).toBe('还差“系统提示”：它是给模型的通用规则，也要备进去。');
    expect(text(ending, compaction.filter(id => id !== 'context-check'))).toBe('还差“检查用量”：它看用量到没到线，也是这件事。');
    expect(text(ending, compaction.filter(id => id !== 'compact-call'))).toBe('还差“LLM Call”：它把旧的写成摘要，也是这件事。');
  });
  it('少几样：一起说，重名的注明几张', () => {
    expect(text(four, ['current', 'compose'])).toBe('还差“历史消息”“系统提示”：它们都是给模型备消息用的，是同一件事。');
    expect(text(full, ['tool', 'session-save-tool', 'session-read-tool'])).toBe('还差“更新本轮上下文”（2 张）：它们都在用工具那条路上，是同一件事。');
    expect(recognise(full, ['tool', 'session-save-tool', 'session-read-tool'])).toMatchObject({ ok: false, module: 'tools', missing: ['got', 'round-append-tool'], extra: [] });
  });
  it('多一样：说它做什么，留在外面', () => {
    expect(text(four, [...context, 'definitions'])).toBe('“工具定义”告诉模型有哪些工具，不管备消息，留在外面。');
    expect(text(four, [...tools, 'said'])).toBe('“更新本轮上下文”记的是模型说的话，不管执行工具，留在外面。');
    expect(text(four, [...tools, 'call'])).toBe('“LLM Call”把消息发给模型，不管执行工具，留在外面。');
    expect(text(four, [...tools, 'history', 'predicate'])).toBe('“循环历史”管循环怎么转，不管执行工具，留在外面。“是否有工具请求”看模型要不要用工具，不管执行工具，留在外面。');
    expect(text(full, [...answer, 'output'])).toBe('“实际输出”把结果交出去，不管处理答复，留在外面。');
    expect(text(ending, [...compaction, 'session-save-tool'])).toBe('“保存会话”在用工具那条路上，不管压缩对话，留在外面。');
    expect(text(four, [...context, 'definitions', 'call', 'history'])).toMatch(/^“LLM Call”“工具定义”“循环历史”不管备消息，留在外面。$|^“工具定义”“LLM Call”“循环历史”不管备消息，留在外面。$/);
  });
  it('又少又多：两句都说', () => {
    expect(text(four, ['current', 'past', 'compose', 'definitions'])).toBe('还差“系统提示”：它是给模型的通用规则，也要备进去。“工具定义”告诉模型有哪些工具，不管备消息，留在外面。');
  });
  it('压缩那几样还没从组件箱拿齐，也说得出差哪样', () => {
    const graph = without(L6(2), 'compact-update');
    expect(findModules(graph).map(item => item.module)).not.toContain('compaction');
    expect(text(graph, ['compact-split', 'compact-call'])).toMatch(/^还差“.+”：它把旧对话换成摘要，也是这件事。$/);
  });
  it('四样都不沾边：说这几样各是做什么的', () => {
    expect(text(four, ['call', 'output'])).toBe('这几样不是做同一件事的，收不成模块。“LLM Call”把消息发给模型，“实际输出”把结果交出去。');
    expect(recognise(four, ['call', 'output'])).not.toHaveProperty('module');
  });
  it('只选一张、一张都没选：先教怎么选', () => {
    for (const ids of [[], ['compose'], ['compose', 'compose'], ['没有这张']]) expect(text(four, ids)).toBe('按住 Shift 选中做同一件事的几样，再点“收成模块”。');
  });
  it('用工具那条路上还只有一张：说不用收；后面那张没接好，就说接好再收', () => {
    expect(text(demoGraph('call-tools'), ['tool', 'output'])).toBe('管执行工具的现在只有“Tool Use”一张，不用收。');
    const loose = cut(four, edge => edge.from.nodeId === 'tool' && edge.kind === 'control');
    expect(text(loose, tools)).toBe('“更新本轮上下文”还没接到“Tool Use”后面，接好线再收。');
    const later = cut(full, edge => edge.kind === 'control' && edge.to.nodeId === 'session-read-tool');
    expect(text(later, toolsFive)).toBe('“读取补充”还没接好，接好线再收。“更新本轮上下文”还没接好，接好线再收。');
  });
  it('改过名字的，用他起的名字说', () => {
    expect(text(four, context.filter(id => id !== 'compose'), [], { compose: '拼信的' })).toBe('还差“拼信的”：它把这几样拼成一份消息，是这件事的最后一步。');
  });
  it('已经收着的：都在里面就说已经在了；在别的模块里的说在哪', () => {
    const held = [group('context', context)];
    expect(text(four, context, held)).toBe('这几样已经在“上下文组装”里了。'); expect(text(four, ['compose'], held)).toBe('“消息组装”已经在“上下文组装”里了。');
    expect(text(four, [...tools, 'compose'], held)).toBe('“消息组装”已经在“上下文组装”里了。');
  });
  it('往收着的模块里再添一张：选那一张就行；断了线的老成员还算它的', () => {
    const graph = last, held = [group('context', [...context, 'session-load', 'skill-list'])];
    expect(recognise(graph, ['memory'], { groups: held })).toMatchObject({ ok: true, module: 'context' });
    const result = recognise(graph, ['memory'], { groups: held }); expect(result.ok && [...result.nodeIds].sort()).toEqual(sorted(...context, 'session-load', 'skill-list', 'memory'));
    const loose = cut(full, edge => edge.kind === 'control' && edge.to.nodeId === 'session-read-tool'), kept = [group('tools', toolsFive.filter(id => id !== 'session-save-tool'))];
    const more = recognise(loose, ['session-save-tool'], { groups: kept }); expect(more.ok && [...more.nodeIds].sort()).toEqual(sorted(...toolsFive));
  });
});

it('存得下：新的组多两样，以前存的组照旧读得出来', () => {
  const old = { id: 'group-1', name: '叠好的消息', nodeIds: ['a', 'b'], collapsed: true, opened: true };
  expect(EditorGroupSchema.parse(old)).toEqual(old);
  const now: EditorGroup = { ...group('tools', ['tool']), segments: [{ kind: 'data', from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } }] };
  expect(EditorGroupSchema.parse(JSON.parse(JSON.stringify(now)))).toEqual(now);
  expect(EditorGroupSchema.safeParse({ ...old, module: '别的' }).success).toBe(false); expect(EditorGroupSchema.safeParse({ ...old, nodeIds: [] }).success).toBe(false);
});
