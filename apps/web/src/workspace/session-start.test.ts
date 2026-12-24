import { describe, expect, it } from 'vitest';
import type { CompletionSnapshot, Draft, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, getSessionLevel, memoryReference, sessionRoundReference, skillsReference } from '../../../../packages/levels/src';
import { solvedBuildLoop } from '../../../../tests/fixtures/level04/solved';
import { createLoopEditorState, loopEditorJson } from '../editor/loop/editor-state';
import { liftedDraft, passedSessionDraft } from './session-start';

const node = (id: string, kind: string) => ({ id, kind, version: '1.0.0', inputs: {}, config: {} });
const draft = (edges: { from: string; to: string; exit: string }[], entryNodeId = 'save'): Draft => ({
  storageVersion: '1.0.0', draftId: 'draft-canvas-session-control-2.0.0', levelId: 'session-control', levelVersion: '2.0.0',
  solution: { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [], agents: [{ id: 'main', flow: { entryNodeId, nodes: [node('save', 'session.save'), node('load', 'session.load'), node('build', 'messages.build'), node('call', 'llm.call')], edges } }] },
  editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: {}, autoHistoryEnabled: false },
  revision: 3, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-12-20T00:00:00.000Z'
} as unknown as Draft);

describe('过了一关，合的组带到下一关', () => {
  const state = (groups: object[], more: object = {}) => ({ version: '2.0.0', positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {}, groups, ...more });
  const group = (id: string, nodeIds: string[]) => ({ id, name: `组 ${id}`, nodeIds, collapsed: true });
  const start = (to: string, from: string, solution: SolutionSpec, fieldValues: object) => {
    const passed = { snapshotId: 'passed', levelId: from, evaluationSnapshot: { solution, sessionSubmission: {} } } as unknown as CompletionSnapshot;
    return passedSessionDraft(getSessionLevel(to)!, passed, { ...draft([]), solution, editorState: { ...draft([]).editorState, fieldValues } } as unknown as Draft).editorState.fieldValues as { sessionCanvas?: { groups: object[]; positions: object; displayNames: object; selectedNodeIds: string[] }; sessionWiring?: { groups: object[] }; carriedSteps?: string[] };
  };
  const five = sessionRoundReference(solvedBuildLoop(), 5), carried = loopEditorJson({ ...createLoopEditorState(), groups: [group('g3', ['call', 'tool'])] });
  it('去接线页是画布的关：位置、名字、合的组都留着；已经没有的卡去掉；选中哪张、看到哪里不带', () => {
    const fields = start('context-management', 'session-control', five, { sessionCanvas: state([group('g1', ['call', 'history']), group('g2', ['session-load', 'taken-spare'])], { positions: { call: { x: 7, y: 8 }, 'taken-spare': { x: 1, y: 1 } }, displayNames: { call: '写信的', 'taken-spare': '没了' }, selectedNodeIds: ['call'] }) });
    expect(fields.sessionCanvas).toMatchObject({ groups: [group('g1', ['call', 'history'])], positions: { call: { x: 7, y: 8 } }, displayNames: { call: '写信的' }, selectedNodeIds: [] });
    expect(Object.keys(fields.sessionCanvas!.positions)).toEqual(['call']); expect(fields.sessionWiring).toBeUndefined();
    expect(fields.carriedSteps).toContain('loop');
    expect(start('context-management', 'session-control', five, {}).sessionCanvas).toBeUndefined();
  });
  // 换到画布的关，这两条跟着换：去的那一关要是还在用老接线页的。
  const six = contextReference(five, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4), nine = codingReference(getSessionLevel('coding-permissions')!.inherits.start(eight), 5), reader = nine.agents[0]!.flow.nodes.find(item => item.kind === 'history.read')!.id;
  it('第七到第九关也是画布：画布的样子照带；前面几关接好的，连“Skill 清单”“记忆”那几根都算接好', () => {
    const canvas = { sessionCanvas: state([group('g1', ['call', 'history'])]) };
    const toSeven = start('skills-resources', 'context-management', six, canvas), toEight = start('long-term-memory', 'skills-resources', seven, canvas), toNine = start('coding-permissions', 'long-term-memory', eight, canvas);
    for (const fields of [toSeven, toEight, toNine]) { expect(fields.sessionCanvas).toMatchObject({ groups: [group('g1', ['call', 'history'])] }); expect(fields.sessionWiring).toBeUndefined(); }
    expect(toSeven.carriedSteps).not.toContain('list'); expect(toEight.carriedSteps).toContain('list'); expect(toEight.carriedSteps).not.toContain('notes'); expect(toNine.carriedSteps).toEqual(expect.arrayContaining(['list', 'notes']));
  });
  it('去还在用老接线页的关：一张“循环历史”展开成那几块', () => {
    const fields = start('subagents', 'coding-permissions', nine, { sessionCanvas: state([group('g1', ['call', 'history']), group('g2', ['session-load', 'taken-spare'])]), sessionWiring: carried });
    expect(fields.sessionWiring!.groups).toEqual([group('g1', ['call', `${reader}/init`, `${reader}/update`, `${reader}/empty`, reader])]);
  });
  it('画布上的组都拆了，就不带；没打开过画布，用老接线页存着的那几组', () => {
    expect(start('subagents', 'coding-permissions', nine, { sessionCanvas: state([]) }).sessionWiring).toBeUndefined();
    expect(start('subagents', 'coding-permissions', nine, { sessionWiring: carried }).sessionWiring!.groups).toEqual([group('g3', ['call', 'tool'])]);
    expect(start('subagents', 'coding-permissions', nine, {}).sessionWiring).toBeUndefined();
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
