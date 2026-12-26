import { describe, expect, it } from 'vitest';
import type { CompletionSnapshot, Draft, ModuleKind, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, getSessionLevel, memoryReference, sessionRoundReference, skillsReference, subagentsReference } from '../../../../packages/levels/src';
import { MODULES } from '../../../../packages/levels/src/modules';
import { rosterPlacement } from '../../../../packages/levels/src/roster-settings';
import { solvedBuildLoop } from '../../../../tests/fixtures/level04/solved';
import { levelFourCanvas, passedLevelFour } from '../editor/session-canvas/harness/fixture';
import { preservedCanvasFromSession } from '../editor/sharedcanvas';
import { createLoopEditorState, loopEditorJson } from '../editor/loop/editor-state';
import { canvasSessionDraft, liftedDraft, openedDraft, passedSessionDraft, sessionLevelAvailable, wiresBefore } from './session-start';
import { foldSession } from '../editor/session-canvas/fold';
import type { IndexedWorkspace } from './store';

const node = (id: string, kind: string) => ({ id, kind, version: '1.0.0', inputs: {}, config: {} });
const draft = (edges: { from: string; to: string; exit: string }[], entryNodeId = 'save'): Draft => ({
  storageVersion: '1.0.0', draftId: 'draft-canvas-session-control-2.0.0', levelId: 'session-control', levelVersion: '2.0.0',
  solution: { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [], agents: [{ id: 'main', flow: { entryNodeId, nodes: [node('save', 'session.save'), node('load', 'session.load'), node('build', 'messages.build'), node('call', 'llm.call')], edges } }] },
  editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: {}, autoHistoryEnabled: false },
  revision: 3, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-12-20T00:00:00.000Z'
} as unknown as Draft);

describe('过了一关，收着的带到下一关，没收的替他收好', () => {
  const state = (groups: object[], more: object = {}) => ({ version: '2.0.0', positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {}, groups, ...more });
  const group = (id: string, nodeIds: string[]) => ({ id, name: `组 ${id}`, nodeIds, collapsed: true });
  const start = (to: string, from: string, solution: SolutionSpec, fieldValues: object) => {
    const passed = { snapshotId: 'passed', levelId: from, evaluationSnapshot: { solution, sessionSubmission: {} } } as unknown as CompletionSnapshot;
    return passedSessionDraft(getSessionLevel(to)!, passed, { ...draft([]), solution, editorState: { ...draft([]).editorState, fieldValues } } as unknown as Draft).editorState.fieldValues as { sessionCanvas?: { groups: object[]; positions: object; displayNames: object; selectedNodeIds: string[] }; sessionWiring?: { groups: object[] }; carriedSteps?: string[] };
  };
  const module = (kind: ModuleKind, ...nodeIds: string[]) => ({ id: `module-${kind}`, name: MODULES[kind].name, nodeIds, collapsed: true, module: kind });
  const context = module('context', 'current', 'past', 'system', 'compose', 'session-load'), tools = module('tools', 'tool', 'got', 'session-save-tool', 'session-read-tool', 'round-append-tool');
  const answer = module('answer', 'session-save-answer', 'session-read-answer', 'round-append-answer', 'session-next'), compaction = module('compaction', 'compact-split', 'compact-call', 'compact-update', 'context-check');
  const five = sessionRoundReference(solvedBuildLoop(), 5), carried = loopEditorJson({ ...createLoopEditorState(), groups: [group('g3', ['call', 'tool'])] });
  it('去接线页是画布的关：位置、名字都留着；已经没有的卡去掉；选中哪张、看到哪里不带；以前随便合的组丢掉，三个模块替他收好', () => {
    const fields = start('context-management', 'session-control', five, { sessionCanvas: state([group('g1', ['call', 'history']), group('g2', ['session-load', 'taken-spare'])], { positions: { call: { x: 7, y: 8 }, 'taken-spare': { x: 1, y: 1 } }, displayNames: { call: '写信的', 'taken-spare': '没了' }, selectedNodeIds: ['call'] }) });
    expect(fields.sessionCanvas).toMatchObject({ groups: [context, tools, answer], positions: { call: { x: 7, y: 8 } }, displayNames: { call: '写信的' }, selectedNodeIds: [] });
    expect(Object.keys(fields.sessionCanvas!.positions)).toEqual(['call']); expect(fields.sessionWiring).toBeUndefined();
    expect(fields.carriedSteps).toContain('loop');
    // 前一关的画布没打开过：没有位置可带，模块照样收好，打开时再排。
    expect(start('context-management', 'session-control', five, {}).sessionCanvas).toMatchObject({ positions: {}, displayNames: {}, groups: [context, tools, answer] });
  });
  it('收着的、往里添过的留着，收漏的补进去；只接了一头的线不带；收好了的再过一关，还是那几个', () => {
    const half = { ...tools, nodeIds: ['tool', 'got'], collapsed: false, opened: true, segments: [{ kind: 'data', from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } }] };
    const fields = start('context-management', 'session-control', five, { sessionCanvas: state([half]) });
    expect(fields.sessionCanvas!.groups).toEqual([{ ...tools, collapsed: false, opened: true }, context, answer]);
    expect(start('skills-resources', 'context-management', contextReference(five, 5), { sessionCanvas: fields.sessionCanvas }).sessionCanvas!.groups).toEqual([{ ...tools, collapsed: false, opened: true }, context, answer, compaction]);
  });
  it('从第四关来：以前随便合的组丢掉，“上下文组装”“工具执行”替他收好；没收过的也一样', () => {
    const four = levelFourCanvas(), solution = passedLevelFour(), sourceMap = { nodes: solution.agents[0]!.flow.nodes.map(({ id }) => ({ userNodeId: id, runtimeNodeId: id })) };
    for (const groups of [[group('group-1', ['current', 'past', 'system', 'compose'])], undefined]) {
      const { groups: _old, ...editorState } = four.editorState, saved = { completion: { method: { canonicalSolution: four.graph, methodHash: 'sha256:0' }, editorState: groups ? { ...editorState, groups } : editorState }, execution: { solution, sourceMap } };
      const kept = canvasSessionDraft(getSessionLevel('session-control')!, saved as never, []);
      expect(preservedCanvasFromSession(kept.editorState)!.editorState.groups).toEqual([module('context', 'current', 'past', 'system', 'compose'), module('tools', 'tool', 'got')]);
      expect(kept.solution).toEqual(canvasSessionDraft(getSessionLevel('session-control')!, { ...saved, completion: { ...saved.completion, editorState: { ...editorState, groups: [] } } } as never, []).solution);
    }
  });
  it('直接点进后面演示的，前几关的画布都没打开过：第四关的名字和收着的“上下文组装”一路带过去，位置留空，打开时整张重新排', () => {
    const four = levelFourCanvas(), fields = start('context-management', 'session-control', five, { canvasV2: JSON.parse(JSON.stringify(four)) });
    expect(fields.sessionCanvas).toMatchObject({ positions: {}, displayNames: four.editorState.displayNames, groups: [context, tools, answer] });
    expect(start('skills-resources', 'context-management', contextReference(five, 5), { sessionCanvas: fields.sessionCanvas }).sessionCanvas).toEqual({ ...fields.sessionCanvas, groups: [context, tools, answer, compaction] });
  });
  // 换到画布的关，这两条跟着换：去的那一关要是还在用老接线页的。
  const six = contextReference(five, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4), nine = codingReference(getSessionLevel('coding-permissions')!.inherits.start(eight), 5), ten = subagentsReference(getSessionLevel('subagents')!.inherits.start(nine), 5);
  it('第七到第十关也是画布：画布的样子照带；前面几关接好的，连“Skill 清单”“长期记忆”“权限”那几根都算接好', () => {
    const canvas = { sessionCanvas: state([]) };
    const toSeven = start('skills-resources', 'context-management', six, canvas), toEight = start('long-term-memory', 'skills-resources', seven, canvas), toNine = start('coding-permissions', 'long-term-memory', eight, canvas), toTen = start('subagents', 'coding-permissions', nine, canvas);
    for (const fields of [toSeven, toEight, toNine, toTen]) { expect(fields.sessionCanvas!.groups).toMatchObject([context, tools, answer, compaction].map(({ id, name }) => ({ id, name, collapsed: true }))); expect(fields.sessionWiring).toBeUndefined(); }
    const inside = (fields: typeof toSeven, id: string) => (fields.sessionCanvas!.groups as { id: string; nodeIds: string[] }[]).find(item => item.id === id)!.nodeIds;
    expect(inside(toEight, 'module-context')).toContain('skill-list'); expect(inside(toNine, 'module-context')).toContain('memory'); expect(inside(toTen, 'module-tools')).toContain('permissions');
    expect(toSeven.carriedSteps).not.toContain('list'); expect(toEight.carriedSteps).toContain('list'); expect(toEight.carriedSteps).not.toContain('notes'); expect(toNine.carriedSteps).toEqual(expect.arrayContaining(['list', 'notes'])); expect(toNine.carriedSteps).not.toContain('guard'); expect(toTen.carriedSteps).toEqual(expect.arrayContaining(['list', 'notes', 'guard']));
  });
  it('带进来时有哪几根线也记下来：后来断了几根，“帮我做这一步”照它接回去；第五关照第四关那张画布；以前存的草稿没记，就没有', () => {
    const state = (fieldValues: object) => ({ ...draft([]).editorState, fieldValues }) as Draft['editorState'], ids = (edges: readonly { id: string }[] | undefined) => edges?.map(edge => edge.id).sort();
    expect(ids(wiresBefore(state(start('long-term-memory', 'skills-resources', seven, {})))?.edges)).toEqual(ids(foldSession(getSessionLevel('long-term-memory')!.inherits.start(seven)).edges));
    const four = levelFourCanvas(); expect(ids(wiresBefore(state({ canvasV2: JSON.parse(JSON.stringify(four)) }))?.edges)).toEqual(ids(four.graph.edges)); expect(wiresBefore(state({}))).toBeUndefined();
  });
  it('去第十一关：老接线页不认模块，当它自己的组带过去，名字还是模块的名字；剩一张的、以前随便合的不带', () => {
    const fields = start('integrated', 'subagents', ten, { sessionCanvas: state([{ ...tools, segments: [{ kind: 'control', from: { nodeId: 'module-tools', port: 'again' }, to: { nodeId: 'output', port: 'enter' } }] }, { ...answer, nodeIds: ['session-save-answer'] }, group('g1', ['call', 'history'])]), sessionWiring: carried });
    expect(fields.sessionWiring!.groups).toEqual([{ id: tools.id, name: '工具执行', nodeIds: tools.nodeIds, collapsed: true }]);
  });
  it('画布上一个都没收，就不带；没打开过画布，用老接线页存着的那几组', () => {
    expect(start('integrated', 'subagents', ten, { sessionCanvas: state([]) }).sessionWiring).toBeUndefined();
    expect(start('integrated', 'subagents', ten, { sessionWiring: carried }).sessionWiring!.groups).toEqual([group('g3', ['call', 'tool'])]);
    expect(start('integrated', 'subagents', ten, {}).sessionWiring).toBeUndefined();
  });
});

describe('打开会话关卡的旧草稿', () => {
  it('只给数据的组件排在执行线上：拿下来，前后的执行线接上，别的都不动', () => {
    const old = draft([{ from: 'save', to: 'load', exit: 'next' }, { from: 'load', to: 'build', exit: 'next' }, { from: 'build', to: 'call', exit: 'next' }]);
    const opened = liftedDraft(old);
    expect(opened.solution.agents[0]!.flow.edges).toEqual([{ from: 'save', to: 'call', exit: 'next' }]);
    expect(opened.solution.agents[0]!.flow.nodes.map(item => item.id)).toEqual(['save', 'load', 'build', 'call']);
    expect({ ...opened, solution: undefined }).toEqual({ ...old, solution: undefined });
  });
  it('第十关以前存的草稿还接着“帮手名册”：打开就没有这张卡了，帮手卡和“同时几个”都在 Tool Use 里', () => {
    const wired = subagentsReference(getSessionLevel('subagents')!.inherits.start(codingReference(memoryReference(skillsReference(contextReference(sessionRoundReference(solvedBuildLoop(), 5), 5), 3), 4), 5)), 4), flow = wired.agents[0]!.flow, roster = rosterPlacement(wired).roster;
    const build = flow.nodes.find(item => item.kind === 'messages.build' && item.inputs.system)!, old = structuredClone(wired), nodes = old.agents[0]!.flow.nodes;
    nodes.push({ id: 'roster', kind: 'agents.roster', version: '1.0.0', config: structuredClone(roster) as never, inputs: { system: structuredClone(build.inputs.system!) } });
    nodes.find(item => item.id === build.id)!.inputs.system = { kind: 'output', nodeId: 'roster', port: 'system' };
    for (const item of nodes.filter(item => item.kind === 'tools.execute')) { delete item.config.helpers; delete item.config.concurrency; item.inputs.helpers = { kind: 'output', nodeId: 'roster', port: 'helpers' }; }
    const opened = liftedDraft({ ...draft([]), levelId: 'subagents', solution: old } as Draft).solution;
    expect(opened.agents[0]!.flow.nodes.some(item => item.kind === 'agents.roster')).toBe(false);
    expect(rosterPlacement(opened)).toMatchObject({ invalid: false, roster }); expect(roster.helpers).toHaveLength(3);
    expect(opened).toEqual(wired);
  });
  // 第六关以前有一张“读取上下文”，后来去掉了。存着它的草稿、通关记录，一打开整页都没了。
  it('方案里有认不得的组件：草稿从这一关的开头重来，编号和第几次存的照旧；认得的不动', () => {
    const six = contextReference(sessionRoundReference(solvedBuildLoop(), 5), 5), stored = { ...draft([]), levelId: 'context-management', solution: six } as Draft, begin = { ...stored, revision: 0, draftId: 'fresh', solution: sessionRoundReference(solvedBuildLoop(), 5) } as Draft;
    const old = structuredClone(stored); old.solution.agents[0]!.flow.nodes.push(node('context-read', 'context.read') as never); old.editorState.fieldValues = { sessionRound: 4 };
    expect(openedDraft(stored, begin)).toBe(stored);
    expect(openedDraft(old, begin)).toEqual({ ...begin, draftId: old.draftId, revision: old.revision, updatedAt: old.updatedAt });
  });
  it('通关记录里的方案有认不得的组件：这次通关不算，后面那一关先锁着；认得的照旧开着', async () => {
    const pass = (solution: SolutionSpec) => ({ snapshots: async () => [{ levelId: 'context-management', levelVersion: getSessionLevel('context-management')!.level.version, createdAt: '2026-12-20T00:00:00.000Z', evaluationSnapshot: { sessionSubmission: {}, solution } }] }) as unknown as IndexedWorkspace;
    const six = contextReference(sessionRoundReference(solvedBuildLoop(), 5), 5), old = structuredClone(six); old.agents[0]!.flow.nodes.push(node('context-read', 'context.read'));
    expect(await sessionLevelAvailable(getSessionLevel('skills-resources')!, pass(six))).toBe(true); expect(await sessionLevelAvailable(getSessionLevel('skills-resources')!, pass(old))).toBe(false);
  });
  it('已经是新接法的草稿原样返回，不用再存一回', () => {
    const current = draft([{ from: 'save', to: 'call', exit: 'next' }]);
    expect(liftedDraft(current)).toBe(current);
  });
  it('Tool Use 里已经没有的“单次工具请求上限”：打开时拿掉，别的都不动', () => {
    const old = draft([{ from: 'save', to: 'call', exit: 'next' }]), flow = old.solution.agents[0]!.flow;
    flow.nodes.push({ id: 'execute', kind: 'tools.execute', version: '2.0.0', inputs: {}, config: { bindings: [], maxRequests: 2 } });
    const opened = liftedDraft(old);
    expect(opened.solution.agents[0]!.flow.nodes.find(item => item.id === 'execute')!.config).toEqual({ bindings: [] });
    expect(opened.solution.agents[0]!.flow.nodes.filter(item => item.id !== 'execute')).toEqual(flow.nodes.filter(item => item.id !== 'execute'));
    expect(liftedDraft(opened)).toBe(opened);
  });
});
