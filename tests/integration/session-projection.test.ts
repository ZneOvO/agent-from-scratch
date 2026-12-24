import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile } from '../../packages/authoring/src';
import { createCapabilityRegistry } from '../../packages/capabilities/src';
import { importBuildLoopExecution, lifted, sessionRoundReference, sessionControlRules, sessionFixedInput, advanceSessionSolution } from '../../packages/levels/src';
import type { SessionRound } from '../../packages/levels/src';
import { fixtureCanvasService } from '../fixtures/canvas';
import { compactionAdvance, compactionDefinition, compactionReference } from '../fixtures/session-level/compaction';
describe('verified Canvas projection to session teaching', () => {
  let h: Awaited<ReturnType<typeof fixtureCanvasService>>;
  beforeAll(async () => { h = await fixtureCanvasService(); });
  afterAll(async () => { await h.close(); await h.remove(); });
  it('preserves the actual loop and binding; all five session references compile without task history', async () => {
    const projected = await h.service.compile(h.sessionId, h.request('build-loop', { kind: 'case', taskSetVersion: '11.0.0', caseId: 'loop-chain-three' }));
    expect(projected.ok).toBe(true); if (!projected.ok) return;
    const imported = importBuildLoopExecution(projected.solution), registry = createCapabilityRegistry();
    expect(imported.bindings).toEqual(projected.solution.bindings);
    // 会话页里只给数据的组件不上执行线：带过来的执行线去掉了经过它们的那几段，其余照旧。
    expect(imported.agents[0]!.flow.edges).toEqual(lifted(projected.solution.agents[0]!.flow).edges);
    expect(imported.agents[0]!.flow.nodes.find(n => n.kind === 'input.history')?.inputs.messages).toEqual({ kind: 'constant', value: [] });
    let source = imported;
    for (const round of [1, 2, 3, 4, 5] as SessionRound[]) {
      source = sessionRoundReference(source, round);
      const result = compile(source, sessionControlRules(round), registry, { fixedInput: sessionFixedInput() });
      expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
      if (round > 1) {
        const partial = advanceSessionSolution(source, round);
        const repaired = sessionRoundReference(partial, round);
        const checked = compile(repaired, sessionControlRules(round), registry, { fixedInput: sessionFixedInput() });
        expect(checked.ok, `round ${round}: ${JSON.stringify(checked.diagnostics)}`).toBe(true);
      }
    }
    expect(h.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('从画布来的方案也能接上压缩：没接好时主流程能运行，接好以后组件群能单独运行', async () => {
    const projected = await h.service.compile(h.sessionId, h.request('build-loop', { kind: 'case', taskSetVersion: '11.0.0', caseId: 'loop-chain-three' })); if (!projected.ok) throw Error(JSON.stringify(projected));
    const passed = ([2, 3, 4, 5] as SessionRound[]).reduce((source, round) => sessionRoundReference(source, round), importBuildLoopExecution(projected.solution));
    const build = (solution: typeof passed) => { const result = compile(solution, compactionDefinition.rules(5, 6, solution), createCapabilityRegistry(), { fixedInput: compactionDefinition.fixedInput('notice', '任务', 6) }); if (!result.ok) throw Error(JSON.stringify(result.diagnostics)); return result; };
    const half = build(compactionAdvance(passed, 2)); expect(half.program.groups).toBeUndefined(); expect(half.diagnostics.map(item => item.code).sort()).toEqual(['GROUP_OLD_CONTENT', 'MISSING_INPUT', 'MISSING_INPUT', 'MISSING_INPUT']);
    for (const round of [2, 4]) { const result = build(compactionReference(passed, round)); expect(result.diagnostics).toEqual([]); expect(result.program.groups).toMatchObject([{ entryNodeId: 'compact-split', exitNodeId: 'compact-update' }]); }
  });
  it('keeps an earlier legal extra judgment intact and rejects an ambiguous return without mutating the source', async () => {
    const projected = await h.service.compile(h.sessionId, h.request('build-loop', { kind: 'case', taskSetVersion: '11.0.0', caseId: 'loop-chain-three' }));
    expect(projected.ok).toBe(true); if (!projected.ok) return;
    const source = structuredClone(projected.solution), flow = source.agents[0]!.flow;
    const branch = flow.nodes.find(node => node.kind === 'branch.tools')!;
    const extra = { ...structuredClone(branch), id: 'learner-extra-judgment' };
    for (const edge of flow.edges) if (edge.to === branch.id) edge.to = extra.id;
    flow.nodes.unshift(extra); flow.edges.push({ from: extra.id, exit: 'true', to: branch.id }, { from: extra.id, exit: 'false', to: branch.id });
    const imported = importBuildLoopExecution(source), before = structuredClone(imported);
    const checked = compile(imported, sessionControlRules(1), createCapabilityRegistry(), { fixedInput: sessionFixedInput() });
    expect(checked.ok, JSON.stringify(checked.diagnostics)).toBe(true);
    const reference = sessionRoundReference(imported, 2);
    expect(reference.agents[0]!.flow.edges.find(edge => edge.from === extra.id && edge.exit === 'false')?.to).toBe(branch.id);
    expect(reference.agents[0]!.flow.edges.find(edge => edge.from === branch.id && edge.exit === 'false')?.to).toBe('session-save-answer');
    expect(imported).toEqual(before);
    const round = flow.nodes.find(node => node.kind === 'round.context')!;
    flow.nodes.unshift({ ...structuredClone(round), id: 'ambiguous-return' });
    const ambiguous = structuredClone(source);
    expect(() => importBuildLoopExecution(source)).toThrow('无法唯一定位'); expect(source).toEqual(ambiguous);
    expect(h.counts()).toEqual({ model: 0, tool: 0 });
  });
});
