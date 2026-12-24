// 两类组件：只给数据的没有执行端口；起点自动定；没人用的只给数据组件；旧画布载入时去掉接在只给数据组件上的执行线。
// 规则见 docs/plans/learner-experience/wiring-and-groups-spec.md 第三、四、八节。
import { describe, expect, it } from 'vitest';
import type { CanvasGraph } from '@agent-learning/contracts';
import { canvasStarts, dropStaleControl, dropStaleRequestCap, isDataOnlyKind, TEACHING_COMPONENTS, unusedDataComponents } from '../src';

const node = (id: string, kind: string) => ({ id, kind, version: '2.0.0' as const, config: {} });
const data = (from: string, out: string, to: string, into: string) => ({ id: `${from}.${out}-${to}.${into}`, kind: 'data' as const, from: { nodeId: from, port: out }, to: { nodeId: to, port: into } });
const control = (from: string, out: string, to: string, into = 'enter') => ({ id: `${from}.${out}>${to}.${into}`, kind: 'control' as const, from: { nodeId: from, port: out }, to: { nodeId: to, port: into } });
const graph = (nodes: CanvasGraph['nodes'], edges: CanvasGraph['edges'], entryNodeId: string | null = null): CanvasGraph => ({ version: '2.0.0', nodes, edges, entryNodeId, bindings: [] });

describe('两类组件', () => {
  it('画布上只给数据的组件没有执行端口，做事的都有“进入”', () => {
    for (const component of TEACHING_COMPONENTS) {
      const ports = component.ports.filter(port => port.type === 'control').map(port => port.name);
      if (isDataOnlyKind(component.kind)) expect(ports, component.kind).toEqual([]);
      else expect(ports, component.kind).toContain('enter');
    }
    expect(['input.current', 'input.history', 'system.prompt', 'messages.build', 'tools.define', 'round.context', 'session.load'].every(isDataOnlyKind)).toBe(true);
    expect(['llm.call', 'tools.execute', 'branch.tools', 'history.loop', 'output'].some(isDataOnlyKind)).toBe(false);
  });

  it('起点自动定：没有执行线时不定；有执行线时，做事的组件里没人接进“进入”的就是起点，“再次执行”不算', () => {
    const nodes = [node('user', 'input.current'), node('loop', 'history.loop'), node('call', 'llm.call'), node('branch', 'branch.tools'), node('tool', 'tools.execute'), node('out', 'output')];
    expect(canvasStarts(graph(nodes, []))).toEqual([]);
    const chain = [control('loop', 'next', 'call'), control('call', 'next', 'branch'), control('branch', 'true', 'tool'), control('branch', 'false', 'out'), control('tool', 'next', 'loop', 'repeat')];
    expect(canvasStarts(graph(nodes, chain))).toEqual(['loop']);
    expect(canvasStarts(graph(nodes, chain.slice(1)))).toEqual(['loop', 'call']);
    expect(canvasStarts(graph(nodes, [...chain, control('out', 'next', 'loop')]))).toEqual([]);
  });

  it('没人用的只给数据组件：顺着数据线走不到任何做事的组件', () => {
    const nodes = [node('user', 'input.current'), node('system', 'system.prompt'), node('compose', 'messages.build'), node('call', 'llm.call'), node('out', 'output'), node('defs', 'tools.define')];
    const edges = [data('user', 'text', 'compose', 'currentInput'), data('system', 'text', 'compose', 'system'), data('compose', 'messages', 'call', 'messages'), data('call', 'text', 'out', 'text')];
    expect(unusedDataComponents(graph(nodes, edges))).toEqual(['defs']);
    expect(unusedDataComponents(graph(nodes, edges.filter(edge => edge.to.nodeId !== 'call')))).toEqual(['user', 'system', 'compose', 'defs']);
  });

  it('旧画布：接在只给数据组件上的执行线和起点标记去掉，做事组件之间的线保留；没什么可去的原样返回', () => {
    const nodes = [node('user', 'input.current'), node('compose', 'messages.build'), node('call', 'llm.call'), node('out', 'output')];
    const kept = [data('compose', 'messages', 'call', 'messages'), control('call', 'next', 'out')];
    const old = graph(nodes, [...kept, control('user', 'next', 'compose'), control('compose', 'next', 'call')], 'user');
    expect(dropStaleControl(old)).toEqual(graph(nodes, kept));
    const clean = graph(nodes, kept);
    expect(dropStaleControl(clean)).toBe(clean);
  });

  it('旧画布：Tool Use 里已经没有的“单次工具请求上限”拿掉，别的设置和别的组件不动；没有旧值的原样返回', () => {
    const bindings = [{ name: 'read_webpage', bindingId: 'web', parameters: { type: 'object' } }];
    const call = { ...node('call', 'llm.call'), config: { bindingId: 'model', maxRequests: 2 } };
    const old = graph([call, { ...node('tool', 'tools.execute'), config: { bindings, maxRequests: 2 } }], []);
    const opened = dropStaleRequestCap(old);
    expect(opened.nodes).toEqual([call, { ...node('tool', 'tools.execute'), config: { bindings } }]);
    expect(opened.nodes[0]).toBe(old.nodes[0]);
    expect(dropStaleRequestCap(opened)).toBe(opened);
  });
});
