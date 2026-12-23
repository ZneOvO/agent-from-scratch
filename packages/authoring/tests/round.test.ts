// 新的“本轮新增上下文”怎么编译：在方案里是一份状态，循环历史每圈开工前清空。细案见 session-canvas-spec.md 附录三“引擎怎么改”。
import { describe, expect, it } from 'vitest';
import { compileRoundCanvas, compileRoundSession, rewire, roundLoopCanvas, roundRegistry, roundSessionSolution } from '../../../tests/fixtures/round/loop';
import { canvasNode } from '../../../tests/fixtures/canvas';
import { sessionControlRules, sessionFixedInput } from '../../levels/src';
import { sessionControlRewardTemplate } from '../../levels/src/session-control';
import { ROUND_COMPONENTS } from '../../capabilities/src';
import { compile } from '../src';

const codes = (result: { ok: boolean; diagnostics: readonly { code: string; nodeId?: string | undefined }[] }) => result.ok ? [] : [...new Set(result.diagnostics.map(item => `${item.code}@${item.nodeId ?? ''}`))];

describe('画布上的一张，对应方案里的几块', () => {
  const compiled = compileRoundCanvas(roundLoopCanvas());
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const { flow } = compiled.solution.agents[0]!, node = (id: string) => flow.nodes.find(item => item.id === id)!, after = (id: string) => flow.edges.filter(edge => edge.from === id).map(edge => edge.to);

  it('读、更新、清空用同一份状态；“进入”和“再次执行”都先过清空，再读整叠', () => {
    const key = 'canvas/round/round';
    expect([node('round').config, node('said').config, node('got').config, node('history/empty').config]).toEqual([{ key, operation: 'set' }, { key, operation: 'append' }, { key, operation: 'append' }, { key, operation: 'set' }]);
    expect(node('history/empty').inputs).toEqual({ value: { kind: 'constant', value: [] } });
    expect([after('history/init'), after('history/update'), after('history/empty')]).toEqual([['history/empty'], ['history/empty'], ['history']]);
    // 循环历史收走时才读它：排在“存入新增上下文”前面。
    expect(after('round')).toEqual(['history/update']); expect(flow.edges.find(edge => edge.from === 'got')!.to).toBe('round');
  });
  it('清空算在“本轮新增上下文”那张卡上，别的几块还算循环历史的', () => {
    const owner = (id: string) => compiled.sourceMap.nodes.filter(item => item.runtimeNodeId === id).map(item => `${item.userNodeId}:${item.role}`);
    expect(['history/empty', 'round', 'history/init', 'history/update', 'history'].map(id => owner(id)[0])).toEqual(['round:round-empty', 'round:component', 'history:history-initialize', 'history:history-update', 'history:history-current']);
  });
  it('存着旧做法的画布：旧的“本轮新增上下文”画布上不认了，编译不过，不报别的错', () => {
    const graph = roundLoopCanvas(), old = { ...graph, nodes: graph.nodes.map(item => item.id === 'round' ? { ...item, kind: 'messages.appendToolResults' } : item) };
    expect(codes(compileRoundCanvas(old))).toEqual(expect.arrayContaining(['CANVAS_COMPONENT@round']));
  });
  it('组件没有设置；没有循环历史清空过，就不能往里加', () => {
    const graph = roundLoopCanvas();
    expect(codes(compileRoundCanvas({ ...graph, nodes: graph.nodes.map(item => item.id === 'said' ? { ...item, config: { key: 'mine' } } : item) }))).toEqual(['NODE_CONFIG@said']);
    const flat = { ...graph, nodes: [...graph.nodes.filter(item => ['current', 'call', 'output', 'round', 'said'].includes(item.id))], edges: [
      { id: 'a', kind: 'data' as const, from: { nodeId: 'current', port: 'text' }, to: { nodeId: 'call', port: 'text' } }, { id: 'b', kind: 'data' as const, from: { nodeId: 'call', port: 'text' }, to: { nodeId: 'output', port: 'text' } }, { id: 'c', kind: 'data' as const, from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'said', port: 'content' } },
      { id: 'd', kind: 'control' as const, from: { nodeId: 'call', port: 'next' }, to: { nodeId: 'said', port: 'enter' } }, { id: 'e', kind: 'control' as const, from: { nodeId: 'said', port: 'next' }, to: { nodeId: 'output', port: 'enter' } },
    ] };
    expect(codes(compileRoundCanvas(flat))).toEqual(['STATE_NOT_AVAILABLE@said']);
  });
  it('还没解锁的关用不了：规则里没有就拦下', () => {
    const solution = roundSessionSolution(2), rules = sessionControlRules(5, 6, solution), locked = { ...rules, availableCapabilities: rules.availableCapabilities.filter(item => !item.id.startsWith('round.')) };
    const result = compile(solution, locked, roundRegistry, { fixedInput: sessionFixedInput() });
    expect(codes(result)).toEqual(expect.arrayContaining(['CAPABILITY_NOT_ALLOWED@round', 'CAPABILITY_NOT_ALLOWED@said']));
  });
});

describe('方案里的口按种类对', () => {
  it('“新增内容”接整叠消息、接文字，都拦下；补充接不到收消息的口上', () => {
    const wrong = (id: string, port: string, source: { nodeId: string; port: string }) => codes(compileRoundSession(rewire(roundSessionSolution(4), ({ input }) => input(id, port, source))).compiled);
    expect(wrong('said', 'content', { nodeId: 'history', port: 'messages' })).toEqual(['INPUT_TYPE@said']);
    expect(wrong('said', 'content', { nodeId: 'call', port: 'text' })).toEqual(['INPUT_TYPE@said']);
    expect(wrong('call', 'messages', { nodeId: 'session-read-tool', port: 'supplements' })).toEqual(['INPUT_TYPE@call']);
  });
});

describe('一根线都没接的当没放', () => {
  const spare = rewire(roundSessionSolution(4), ({ flow }) => flow.nodes.push({ id: 'spare', kind: 'session.save', version: '1.0.0', config: {}, inputs: {} }));
  const rules = { ...sessionControlRules(5, 6, spare), availableCapabilities: roundRegistry.listDefinitions().map(item => ({ id: item.id, version: item.version })) }, options = { fixedInput: sessionFixedInput('mailing', '任务') };

  it('要关卡说了才算：不说就照旧报错，只认说到的那几种', () => {
    expect(codes(compile(spare, rules, roundRegistry, options))).toEqual(expect.arrayContaining(['EXIT_COVERAGE@spare', 'MISSING_INPUT@spare']));
    expect(codes(compile(spare, rules, roundRegistry, { ...options, ignoreUnwired: ['session.nextTask'] }))).toContain('EXIT_COVERAGE@spare');
  });
  it('只从程序里拿掉，方案里还在；跑的和没放时一样', () => {
    const result = compile(spare, rules, roundRegistry, { ...options, ignoreUnwired: ['session.save'] }), plain = compile(roundSessionSolution(4), rules, roundRegistry, options);
    if (!result.ok || !plain.ok) throw new Error('编译不过');
    expect(result.solution).toEqual(spare); expect(result.program).toEqual(plain.program);
  });
  it('接了哪怕一根，就照样查：执行线、进来的数据线、出去的数据线都算', () => {
    const touched = [
      rewire(spare, ({ to }) => to('spare', 'next', 'output')), rewire(spare, ({ input }) => input('spare', 'response', { nodeId: 'call', port: 'response' })),
      rewire(roundSessionSolution(4), ({ flow, input }) => { flow.nodes.push({ id: 'spare', kind: 'session.readSupplements', version: '1.0.0', config: {}, inputs: {} }); input('round-append-tool', 'content', { nodeId: 'spare', port: 'supplements' }); }),
    ];
    for (const solution of touched) expect(codes(compile(solution, rules, roundRegistry, { ...options, ignoreUnwired: ['session.save', 'session.readSupplements'] })).some(code => code.endsWith('@spare'))).toBe(true);
  });
});

it('通关奖励“会话与运行控制”认新的读取补充和两样新组件；四样会话组件少一样还是不行', () => {
  const learned = roundSessionSolution(5), reward = sessionControlRewardTemplate(learned), rules = { ...sessionControlRules(5, 6, learned), availableCapabilities: roundRegistry.listDefinitions().map(item => ({ id: item.id, version: item.version })) };
  expect(codes(compile(reward, rules, roundRegistry, { fixedInput: sessionFixedInput() }))).toEqual([]);
  const short = structuredClone(reward), inner = short.agents[0]!.flow.nodes[0]!.config.flow as { nodes: { kind: string }[] };
  inner.nodes = inner.nodes.filter(item => item.kind !== 'session.readSupplements');
  expect(codes(compile(short, rules, roundRegistry, { fixedInput: sessionFixedInput() }))).toEqual(['NODE_CONFIG@session-control']);
});

it('组件箱里的两样，注册表里都有', () => { for (const item of ROUND_COMPONENTS) expect(roundRegistry.getDefinition(item.kind, item.version)?.title).toContain(item.title); expect(canvasNode('x', 'round.append').version).toBe('2.0.0'); });
