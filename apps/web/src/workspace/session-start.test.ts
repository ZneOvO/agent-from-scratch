import { describe, expect, it } from 'vitest';
import type { Draft } from '@agent-learning/contracts';
import { liftedDraft } from './session-start';

const node = (id: string, kind: string) => ({ id, kind, version: '1.0.0', inputs: {}, config: {} });
const draft = (edges: { from: string; to: string; exit: string }[], entryNodeId = 'save'): Draft => ({
  storageVersion: '1.0.0', draftId: 'draft-canvas-session-control-1.0.0', levelId: 'session-control', levelVersion: '1.0.0',
  solution: { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [], agents: [{ id: 'main', flow: { entryNodeId, nodes: [node('save', 'session.save'), node('load', 'session.load'), node('build', 'messages.build'), node('call', 'llm.call')], edges } }] },
  editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: {}, autoHistoryEnabled: false },
  revision: 3, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-12-20T00:00:00.000Z'
} as unknown as Draft);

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
