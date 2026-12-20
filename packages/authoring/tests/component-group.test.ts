import { describe, expect, it } from 'vitest';
import type { NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { automaticThreshold, compactionNodeIds, compactionOptions, compile, withCompactionOptions } from '../src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { compactionAdvance, compactionDefinition, compactionReference } from '../../../tests/fixtures/session-level/compaction';
import { sessionRoundReference } from '../../levels/src/session-control';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';

const registry = createCapabilityRegistry(), passed = sessionRoundReference(solvedBuildLoop(3), 5), GROUP = ['compact-read', 'compact-split', 'compact-prompt', 'compact-messages', 'compact-call', 'compact-update'];
/** 编译排好以后的组件群：读取上下文、划分历史两处都用，各做一份；执行线从写摘要那串的头开始。 */
const ARRANGED = ['compact-prompt', 'compact-read:compact-call', 'compact-split:compact-call', 'compact-messages', 'compact-call', 'compact-read:compact-update', 'compact-split:compact-update', 'compact-update'];
const build = (solution: SolutionSpec) => compile(solution, compactionDefinition.rules(5, 6, solution), registry, { fixedInput: compactionDefinition.fixedInput('notice', '任务', 6) });
const node = (solution: SolutionSpec, id: string): NodeSpec => solution.agents[0]!.flow.nodes.find(item => item.id === id)!;
const ids = (result: ReturnType<typeof build>) => result.ok ? result.program.agents[0]!.flow.nodes.map(item => item.id) : [];
/** 从第 2 轮接好的方案改一处，看编译结果。 */
function changed(change: (solution: SolutionSpec) => void, round = 2) { const solution = compactionReference(passed, round); change(solution); return build(solution); }
const codes = (result: ReturnType<typeof build>) => result.diagnostics.map(item => `${item.severity}:${item.code}:${item.nodeId}`);

describe('主流程以外的压缩组件群', () => {
  it('能编译：主流程照常开工，组件群有自己的起点和终点', () => {
    const result = build(compactionReference(passed, 2)); if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    // 主流程开工前现读上下文：读取上下文排在消息组装前面，载入会话没人用，这次不跑。
    expect(result.diagnostics).toEqual([]); expect(result.program.agents[0]!.flow.entryNodeId).toBe('context-read'); expect(ids(result)).not.toContain('session-load');
    expect(result.program.groups).toEqual([{ groupId: 'compaction', agentSpecId: 'main', entryNodeId: 'compact-prompt', exitNodeId: 'compact-update', nodeIds: ARRANGED }]);
    // 学习者接的 6 根线，划分历史做了两份，读上下文那根也有两份。
    expect(result.program.inputAvailability.filter(item => ARRANGED.includes(item.nodeId))).toHaveLength(7); expect(result.code).toContain('"compact-update"');
  });
  it('接进主流程以后还是同一组，也还能单独运行', () => {
    const result = build(compactionReference(passed, 4)); if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    expect(result.diagnostics).toEqual([]); expect(result.program.groups).toMatchObject([{ entryNodeId: 'compact-prompt', exitNodeId: 'compact-update', nodeIds: ARRANGED }]);
    expect(result.program.agents[0]!.flow.entryNodeId).toBe('context-check');
  });
  it('没接好时只提醒，不挡主流程；程序里先不放这一组', () => {
    const half = compactionAdvance(passed, 2), result = build(half); if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    // 做事的两个组件缺的线都列出来；只给数据的组件还没人用，这次不跑，也不报。
    expect(codes(result)).toEqual(['MISSING_INPUT:compact-update', 'MISSING_INPUT:compact-update', 'MISSING_INPUT:compact-call'].map(code => `warning:${code}`));
    expect(result.program).not.toHaveProperty('groups'); expect(ids(result).filter(id => GROUP.includes(id))).toEqual([]); expect(result.program.sourceMap.entries.some(entry => GROUP.includes(entry.nodeId))).toBe(false);
  });
  it.each<[string, string, (solution: SolutionSpec) => void]>([
    ['不从“读取上下文”开始', 'GROUP_ENTRY', s => { const { flow } = s.agents[0]!; flow.edges = flow.edges.filter(edge => edge.from !== 'compact-read'); flow.nodes = flow.nodes.filter(item => item.id !== 'compact-read'); node(s, 'compact-split').inputs.context = { kind: 'constant', value: [] }; }],
    ['LLM Call 没有消息', 'MISSING_INPUT', s => { node(s, 'compact-call').inputs = {}; }],
    ['旧内容没接出去', 'GROUP_OLD_CONTENT', s => { delete node(s, 'compact-messages').inputs.history; }],
    ['要读任务', 'GROUP_TASK_INPUT', s => { node(s, 'compact-messages').inputs.currentInput = { kind: 'input', path: ['task', 'currentInput'] }; }],
    ['没有模型调用', 'GROUP_MODEL_CALL', s => { const { flow } = s.agents[0]!; node(s, 'compact-update').inputs.summary = { kind: 'output', nodeId: 'compact-prompt', port: 'text' }; flow.nodes = flow.nodes.filter(item => item.id !== 'compact-call'); flow.edges = flow.edges.filter(edge => edge.from !== 'compact-call').map(edge => edge.to === 'compact-call' ? { ...edge, to: 'compact-update' } : edge); }],
    ['用了主流程里做事组件的结果', 'INPUT_NOT_AVAILABLE', s => { node(s, 'compact-update').inputs.recent = { kind: 'output', nodeId: 'session-take-tool', port: 'messages' }; }],
    ['中途能走到外面', 'GROUP_EXIT', s => { const { flow } = s.agents[0]!; flow.nodes.push({ id: 'compact-branch', kind: 'branch', version: '1.0.0', config: { predicate: { kind: 'countCompare', input: 'value', operator: 'gt', value: 0 } }, inputs: { value: { kind: 'output', nodeId: 'compact-split', port: 'old' } } }); flow.edges.find(edge => edge.from === 'compact-call')!.to = 'compact-branch'; flow.edges.push({ from: 'compact-branch', exit: 'true', to: 'compact-update' }, { from: 'compact-branch', exit: 'false', to: 'initialize' }); }],
  ])('组件群自己有问题（%s）：记成提醒，主流程不受影响', (_name, code, change) => {
    const result = changed(change); expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true); if (!result.ok) return;
    expect(result.program).not.toHaveProperty('groups'); expect(result.diagnostics.every(item => item.severity === 'warning')).toBe(true); expect(result.diagnostics.map(item => item.code)).toContain(code);
  });
  it('主流程的错照常是错：没接上的“检查用量”、主流程用了组件群的数据、别的走不到的组件', () => {
    expect(codes(build(compactionAdvance(passed, 4)))).toEqual(['error:EXIT_COVERAGE:context-check', 'error:EXIT_COVERAGE:context-check']);
    const unwired = changed(s => { const { flow } = s.agents[0]!; flow.entryNodeId = 'initialize'; }, 4); expect(unwired.ok).toBe(false); expect(codes(unwired)).toContain('error:UNREACHABLE_NODE:context-check');
    const borrowed = changed(s => { s.agents[0]!.flow.nodes.find(item => item.kind === 'messages.build')!.inputs.history = { kind: 'output', nodeId: 'compact-update', port: 'context' }; }); expect(borrowed.ok).toBe(false); expect(borrowed.diagnostics.map(item => item.code)).toContain('INPUT_NOT_AVAILABLE');
    const stray = changed(s => { s.agents[0]!.flow.nodes.push({ id: 'stray', kind: 'state.write', version: '1.0.0', config: { key: 'k', operation: 'delete' }, inputs: {} }); s.agents[0]!.flow.edges.push({ from: 'stray', exit: 'next', to: 'initialize' }); }); expect(stray.ok).toBe(false); expect(codes(stray)).toContain('error:UNREACHABLE_NODE:stray');
    // 接进了主流程，“更新上下文”后面就要接。
    const open = changed(s => { s.agents[0]!.flow.edges = s.agents[0]!.flow.edges.filter(edge => edge.from !== 'compact-update'); }, 4); expect(open.ok).toBe(false); expect(codes(open)).toContain('error:EXIT_COVERAGE:compact-update');
  });
  it('没有组件群的方案，程序里没有这一项', () => { const result = build(passed); expect(result.ok && result.program).not.toHaveProperty('groups'); });
});
describe('压缩设置', () => {
  it('从方案里读，也能写回方案；别的地方一个字不动', () => {
    const solution = compactionReference(passed, 2), options = compactionOptions(solution)!; expect(options).toMatchObject({ keepRecentTokens: 600, keepUserMessages: false });
    const next = withCompactionOptions(solution, { instructions: '一句话', keepRecentTokens: 0, keepUserMessages: true }); expect(compactionOptions(next)).toEqual({ instructions: '一句话', keepRecentTokens: 0, keepUserMessages: true });
    expect(compactionOptions(solution)).toEqual(options); expect(withCompactionOptions(next, options)).toEqual(solution); expect(compactionOptions(passed)).toBeNull(); expect(() => withCompactionOptions(passed, options)).toThrow('压缩');
    expect(() => withCompactionOptions(solution, { ...options, keepRecentTokens: 3001 })).toThrow(); expect([...compactionNodeIds(solution)].sort()).toEqual([...GROUP].sort());
  });
  it('阈值只认接进了主流程的“检查用量”', () => { expect(automaticThreshold(compactionReference(passed, 4))).toBe(80); expect(automaticThreshold(compactionAdvance(passed, 4))).toBeNull(); expect(automaticThreshold(compactionReference(passed, 2))).toBeNull(); });
});
