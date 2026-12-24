import { describe, expect, it } from 'vitest';
import { DraftSolutionSchema } from '@agent-learning/contracts';
import { connect, describeRef, disconnect, setPredicate } from './adapter';
import { compileTest, testScope, testSolution } from './harness/fixture';
const source = { nodeId: 'execute', kind: 'output', port: 'results' } as const;
const target = { nodeId: 'got', kind: 'input', port: 'content' } as const;
describe('loop editor executes only solution edits', () => {
  it('disconnects and reconnects exact InputRef, preserving original and serializable draft', () => {
    const before = testSolution(), scope = testScope(before);
    const broken = disconnect(before, scope, target);
    expect(broken.agents[0]!.flow.nodes.find(n => n.id === 'got')!.inputs.content).toBeUndefined();
    expect(DraftSolutionSchema.safeParse(broken).success).toBe(true);
    expect(compileTest(broken).ok).toBe(false);
    expect(compileTest(before).ok, JSON.stringify(compileTest(before).diagnostics)).toBe(true);
    const restored = connect(broken, scope, source, target);
    expect(restored).toEqual(before);
    expect(JSON.parse(JSON.stringify(restored))).toEqual(before);
  });
  it('removes the real back edge, with no auto repair; restored loop compiles', () => {
    const before = testSolution(), scope = testScope(before);
    const from = { nodeId: 'write', kind: 'exit', port: 'next' } as const;
    const broken = disconnect(before, scope, from);
    expect(compileTest(broken).diagnostics.map(d => d.code)).toContain('EXIT_COVERAGE');
    const restored = connect(broken, scope, from, { nodeId: 'empty', kind: 'entry', port: 'enter' });
    const result = compileTest(restored);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.program.loopRegions[0]!.headerNodeId).toBe('empty');
  });
  it('reports direction, registered type, duplicate outlet, and teaching scope errors', () => {
    const s = testSolution(), scope = testScope(s);
    expect(() => connect(s, scope, target, source)).toThrow('两种线不能混着接');
    expect(() => connect(s, scope, { nodeId: 'call', kind: 'output', port: 'text' }, { nodeId: 'execute', kind: 'input', port: 'toolRequests' }, true)).toThrow('类型对不上');
    expect(() => connect(s, scope, { nodeId: 'branch', kind: 'exit', port: 'true' }, { nodeId: 'finish', kind: 'entry', port: 'enter' })).toThrow('已经接了线');
    expect(() => connect(s, { ...scope, visibleNodeIds: ['got'] }, source, target, true)).toThrow('这一轮不用改');
    expect(() => connect(s, { ...scope, editablePorts: [] }, source, target, true)).toThrow('这一轮不用改');
    expect(() => connect(s, { ...scope, editablePorts: [...scope.editablePorts, { nodeId: 'call', kind: 'exit', port: 'bad' }] }, { nodeId: 'call', kind: 'exit', port: 'bad' }, { nodeId: 'finish', kind: 'entry', port: 'enter' })).toThrow('没有这个出口');
  });
  it('“新增内容”收三种，在老接线页上也接得上；别的种类照样拦下，说得出它要什么', () => {
    const s = testSolution(), flow = s.agents[0]!.flow; flow.nodes.push({ id: 'put', kind: 'round.append', version: '2.0.0', config: { key: 'round', operation: 'append' }, inputs: {} });
    const scope = testScope(s), put = { nodeId: 'put', kind: 'input', port: 'content' } as const;
    for (const from of [{ nodeId: 'call', kind: 'output', port: 'response' }, { nodeId: 'execute', kind: 'output', port: 'results' }] as const) expect(connect(s, scope, from, put).agents[0]!.flow.nodes.at(-1)!.inputs.content).toEqual({ kind: 'output', nodeId: from.nodeId, port: from.port });
    expect(() => connect(s, scope, { nodeId: 'round', kind: 'output', port: 'messages' }, put)).toThrow('要的是她的原始响应、工具结果或补充');
  });
  it('explicitly replaces a single source/outlet and preserves unrelated configuration', () => {
    const s = testSolution(), scope = testScope(s);
    const changed = connect(s, scope, { nodeId: 'branch', kind: 'exit', port: 'true' }, { nodeId: 'finish', kind: 'entry', port: 'enter' }, true);
    expect(changed.agents[0]!.flow.edges.filter(e => e.from === 'branch' && e.exit === 'true')).toEqual([{ from: 'branch', exit: 'true', to: 'finish' }]);
    expect(changed.bindings).toEqual(s.bindings);
    expect(changed.agents[0]!.flow.nodes).toEqual(s.agents[0]!.flow.nodes);
    const history = connect(s, scope, { referenceId: 'history' }, { nodeId: 'call', kind: 'input', port: 'messages' }, true);
    expect(history).toEqual(s);
    expect(describeRef(history.agents[0]!.flow.nodes.find(n => n.id === 'call')!.inputs.messages!)).toBe('历史状态 · messages');
  });
  it('uses only injected predicate choices, and leaves execution validity to compiler', () => {
    const s = testSolution(); s.agents[0]!.flow.nodes.push({ id: 'choice', kind: 'branch', version: '1.0.0', config: { predicate: { kind: 'hasToolRequests', input: 'value' } }, inputs: {} });
    const scope = testScope(s);
    expect(setPredicate(s, scope, 'choice', 'has-tools')).toEqual(s);
    expect(() => setPredicate(s, scope, 'choice', 'arbitrary-script')).toThrow('这一轮不能选这个条件');
    // 工具结果是这一圈后面才有的，线能接，编译说不行。
    const loop = testSolution(), invalid = connect(loop, testScope(loop), source, { nodeId: 'said', kind: 'input', port: 'content' }, true);
    expect(compileTest(invalid).diagnostics.map(d => d.code)).toContain('INPUT_NOT_AVAILABLE');
  });
});
