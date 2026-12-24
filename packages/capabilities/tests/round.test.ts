// 新的“本轮新增上下文”和“更新本轮上下文”：哪几个口接得上，第四关的组件箱里有它们、没有旧的那个。
// 细案见 docs/plans/learner-experience/session-canvas-spec.md 第二节“一个口收三种东西”。
import { describe, expect, it } from 'vitest';
import type { CanvasGraph } from '@agent-learning/contracts';
import { canvasConnectionError, createCapabilityRegistry, isDataOnlyKind, TEACHING_COMPONENTS, teachingComponent, teachingComponentsForLevel, teachingQuantity } from '../src';

const all = TEACHING_COMPONENTS;
const graph = (from: string, to: string): CanvasGraph => ({ version: '2.0.0', nodes: [{ id: 'from', kind: from, version: '2.0.0', config: {} }, { id: 'to', kind: to, version: '2.0.0', config: {} }], edges: [], entryNodeId: null, bindings: [] });
const refusal = (from: string, out: string, to: string, into: string, kind: 'data' | 'control' = 'data') => canvasConnectionError(graph(from, to), { id: 'wire', kind, from: { nodeId: 'from', port: out }, to: { nodeId: 'to', port: into } });

describe('“新增内容”收什么', () => {
  it('画布上收她的话和工具结果；别的口都接不上，整叠的消息也不行', () => {
    const taken = all.flatMap(component => component.ports.filter(port => port.direction === 'output').filter(port => refusal(component.kind, port.name, 'round.append', 'content', port.type === 'control' ? 'control' : 'data') === null).map(port => `${component.kind}.${port.name}`));
    expect(taken).toEqual(['llm.call.response', 'tools.execute.results']);
    for (const [kind, port] of [['messages.build', 'messages'], ['history.loop', 'messages'], ['input.history', 'messages'], ['round.context', 'messages']] as const) expect(refusal(kind, port, 'round.append', 'content'), kind).toBe('PORT_TYPE');
  });
  it('别的口还是一种对一种：只有“新增内容”写了收哪几种', () => {
    expect(all.flatMap(component => component.ports.filter(port => port.accepts).map(port => `${component.kind}.${port.name}`))).toEqual(['round.append.content']);
    const definitions = createCapabilityRegistry().listDefinitions();
    expect(definitions.flatMap(item => item.inputs.filter(port => port.accepts).map(port => `${item.id}.${port.name}`))).toEqual(['round.append.content']);
    // 补充单独是一种，只有它收得下：接不到消息组装、LLM Call 那些收消息的口上。
    expect(definitions.flatMap(item => [...item.inputs, ...item.outputs].filter(port => port.dataType === 'supplements').map(port => `${item.id}.${port.name}`))).toEqual(['session.readSupplements.supplements']);
    expect(definitions.find(item => item.id === 'round.append')!.inputs[0]!.accepts).toContain('supplements');
  });
  it('“本轮新增上下文”只交给收消息的口，“更新”没有露在画布上的数据出口', () => {
    expect(refusal('round.context', 'messages', 'history.loop', 'update')).toBeNull();
    expect(teachingComponent('round.append', '2.0.0')!.ports.filter(port => port.direction === 'output').map(port => port.name)).toEqual(['next']);
  });
});

describe('第四关的组件箱', () => {
  it('一样只给数据，一样做事；第四关才有', () => {
    expect(isDataOnlyKind('round.context')).toBe(true); expect(isDataOnlyKind('round.append')).toBe(false); expect(isDataOnlyKind('session.readSupplements')).toBe(false);
    const shelf = (level: 3 | 4) => teachingComponentsForLevel(level).filter(item => /本轮(新增)?上下文/.test(item.title)).map(item => [item.kind, item.title]);
    expect(shelf(4)).toEqual([['round.context', '本轮新增上下文'], ['round.append', '更新本轮上下文']]); expect(shelf(3)).toEqual([]);
  });
  it('本轮新增上下文只能放一张，更新本轮上下文能放好几张', () => {
    const placed = (kind: string) => teachingQuantity({ ...graph(kind, kind), nodes: [{ id: 'one', kind, version: '2.0.0', config: {} }] }, kind).canAdd;
    expect([placed('round.context'), placed('round.append')]).toEqual([false, true]);
  });
  it('旧做法的几样都不在了：替人组装的“本轮新增上下文”、取出工具请求、收整叠的读取补充、装一整个循环的', () => {
    const ids = createCapabilityRegistry().listDefinitions().map(item => item.id);
    for (const old of ['messages.appendToolResults', 'tools.requests', 'session.takeSupplements', 'tool.loop']) expect(ids).not.toContain(old);
  });
  it('读取补充什么都不用接', () => {
    const find = (id: string) => createCapabilityRegistry().getDefinition(id, '1.0.0')!, names = (ports: readonly { name: string }[]) => ports.map(port => port.name);
    expect([names(find('session.readSupplements').inputs), find('session.readSupplements').exits]).toEqual([[], ['take', 'empty']]);
    // 出口和口重名的话，画布上分不清是哪一个。
    for (const kind of ['session.readSupplements', 'round.append']) { const { outputs, exits } = createCapabilityRegistry().listDefinitions().find(item => item.id === kind)!; expect(names(outputs).filter(name => exits.includes(name)), kind).toEqual([]); }
  });
});
