// 模块只在画面上：收不收、拆不拆、只接了一头的线留不留，运行、评测、成绩、方案指纹都一样。
import { afterEach, describe, expect, it } from 'vitest';
import type { CanvasEditorState, EditorGroup, SolutionSpec } from '@agent-learning/contracts';
import { collectModule, gatherModules, releaseModule } from '../../apps/web/src/editor/groups';
import { foldSession, unfoldSession } from '../../apps/web/src/editor/session-canvas/fold';
import { codingReference, contextReference, getSessionLevel, memoryReference, sessionRoundReference, skillsReference, subagentsReference } from '../../packages/levels/src';
import { CANVAS_TASKSET_VERSION, getCanvasTaskSet } from '../../packages/levels/src/canvas-tasks';
import { findModules } from '../../packages/levels/src/modules';
import { cutModuleWires, moduleWires } from '../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../packages/levels/src/module-wires';
import { fixtureCanvas, fixtureCanvasService, fixtureEditor, teachFixtureCanvas } from '../fixtures/canvas';
import { solvedBuildLoop } from '../fixtures/level04/solved';
import { sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';

const closing: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of closing.splice(0).reverse()) await close(); });

/** 照学习者的做法，一个一个选中、收好。 */
function collectAll(board: ModuleBoard): ModuleBoard {
  return findModules(board.graph).reduce((now, { module, nodeIds }) => { const { groups, result } = collectModule(now, nodeIds); expect(result).toMatchObject({ ok: true, module }); return { graph: now.graph, groups }; }, board);
}

describe('第四关：同一份方案，画布收成什么样都一样', () => {
  it('预检、运行、核对、进度、通关记录都不看模块；存着只接了一头的线也一样', async () => {
    const h = await fixtureCanvasService(); closing.push(async () => { await h.close(); await h.remove(); });
    await teachFixtureCanvas(h, 'build-loop');
    const graph = fixtureCanvas('build-loop'), all = collectAll({ graph, groups: [] });
    expect(all.groups.map(group => group.name)).toEqual(['上下文组装', '工具执行']); expect(all.graph).toBe(graph);
    // 只接了一头的“原始响应”：方案里没有它。
    const half: EditorGroup[] = all.groups.map(group => group.module === 'tools' ? { ...group, collapsed: false, opened: true, segments: [{ kind: 'data', from: { nodeId: 'call', port: 'response' }, to: { nodeId: group.id, port: 'response' } }] } : group);
    expect(moduleWires({ graph, groups: half }).wires).toHaveLength(moduleWires(all).wires.length + 1);
    const looks: [string, readonly EditorGroup[] | undefined][] = [['一个都没收', undefined], ['都收好', all.groups], ['只接了一头的线留着', half], ['收了又拆', releaseModule(all, 'tools')], ['以前随便合的组', [{ id: 'group-1', name: '叠好的消息', nodeIds: ['call', 'tool'], collapsed: true }]]];
    const target = { kind: 'case' as const, taskSetVersion: CANVAS_TASKSET_VERSION, caseId: getCanvasTaskSet('build-loop')!.cases[0]!.caseId }, seen: unknown[] = [];
    for (const [name, groups] of looks) {
      const editorState: CanvasEditorState = { ...structuredClone(fixtureEditor), ...(groups ? { groups: structuredClone([...groups]) } : {}) }, body = { ...h.request('build-loop', target, structuredClone(graph)), editorState }, before = h.counts();
      const run = await h.run(body), used = { model: h.counts().model - before.model, tool: h.counts().tool - before.tool }, result = await h.evaluate(run.runId, editorState as typeof fixtureEditor);
      expect(result.judgment.outcome, name).toBe('success'); expect(result.completion?.editorState).toBeDefined();
      seen.push({ method: run.method, input: run.input, status: run.report!.status, used, steps: run.report!.calls.map(call => call.kind), outcome: result.judgment.outcome, diagnostics: result.judgment.diagnostics, progress: { ...result.progress, updatedAt: undefined, acceptedCases: undefined }, passed: result.completion!.method });
    }
    for (const item of seen.slice(1)) expect(item).toEqual(seen[0]);
  }, 60_000);
});

const solved = solvedBuildLoop(), five = sessionRoundReference(solved, 5), six = contextReference(five, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4);
const nine = codingReference(getSessionLevel('coding-permissions')!.inherits.start(eight), 5), ten = subagentsReference(getSessionLevel('subagents')!.inherits.start(nine), 5);
describe('会话关：收、拆、进下一关替他收，写回去的方案一个字都不变', () => {
  it.each([['第五关', five], ['第六关', six], ['第七关', seven], ['第八关', eight], ['第九关', nine], ['第十关', ten]] as [string, SolutionSpec][])('%s', (_name, solution) => {
    const graph = foldSession(solution), text = JSON.stringify(solution), wires = JSON.stringify(graph); let board = collectAll({ graph, groups: [] });
    expect(board.groups).toEqual(gatherModules(graph, []));
    for (const { module } of board.groups) if (module) board = { graph: board.graph, groups: releaseModule(board, module) };
    expect(board).toEqual({ graph, groups: [] }); expect(JSON.stringify(graph)).toBe(wires);
    expect(JSON.stringify(unfoldSession(solution, board.graph))).toBe(text);
  });
  it('第五关真的跑一遍：收好模块以后写回的方案，方案指纹和跑出来的结果都一样', async () => {
    const solution = sessionSolution(), board = collectAll({ graph: foldSession(solution), groups: [] }), looks = [solution, unfoldSession(solution, board.graph) as SolutionSpec], seen: unknown[] = [];
    for (const item of looks) {
      const wire = sessionWire({ steps: [{ text: '查好了，周三那班。' }] }), page = await sessionPage({ wire, solution: item }); closing.push(() => page.close());
      const configuration = await page.configure(), session = await page.control.create('A', 'mailing'); await page.runTask(configuration, '帮我看看哪天有班车。', session.agentSessionId);
      seen.push({ fingerprint: configuration.configurationFingerprint, saved: page.archive(session.agentSessionId).history.groups.map(group => group.messages), requests: wire.requests.map(request => (request as { messages?: unknown }).messages) });
    }
    expect(seen[1]).toEqual(seen[0]);
  }, 60_000);
  it('只接了一头的线真的不在方案里：剪断外面那一段，方案里就少了它顶着的那几根；接回来才有', () => {
    const board = collectAll({ graph: foldSession(five), groups: [] }), wire = moduleWires(board).wires.find(item => item.from.nodeId === 'module-tools' && item.to.nodeId === 'history')!, open = cutModuleWires(board, [wire.id]);
    const exits = (solution: ReturnType<typeof unfoldSession>) => solution.agents[0]!.flow.edges.length;
    expect(exits(unfoldSession(five, open.graph))).toBe(exits(five) - wire.edges.length); expect(open.groups.find(group => group.module === 'tools')!.segments).toHaveLength(wire.edges.length);
  });
});
