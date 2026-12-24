// 体验模式：第五关的演示回放。五轮练习按页面的做法走一遍，最后交付并通过评测。
// 方案来自第四关的参考方案（没做过第四关也能进），每一轮用这一轮的参考接线；模型的回复来自手写脚本。
import { SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionDeliverySelection, SolutionSpec } from '@agent-learning/contracts';
import { parseSessionArtifact, compareSessionArtifacts } from '../../../packages/levels/src/session-artifact';
import { sessionControlDefinition, sessionControlLevel, sessionRoundInput, sessionRoundReference } from '../../../packages/levels/src/session-control';
import type { SessionRound } from '../../../packages/levels/src/session-control';
import { SESSION_LEVELS } from '../../../packages/levels/src/session-levels';
import { demoArtifact } from '../src/demo/script';
import { exactSolution } from '../src/levels/session/presentation';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import { sessionLevelAvailable, sessionLevelDraft } from '../src/workspace/session-start';
import type { StartConfiguration } from '../src/workspace/session-db';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { presenceDouble, until } from '../../../tests/fixtures/level05/page';

let cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; vi.unstubAllGlobals(); });

describe('演示回放：第五关', () => {
  it('手写的练习卷和自测卷能通过正式的作品检查，题目前后一致', () => {
    for (const topic of ['mailing', 'timetable'] as const) {
      const exercise = parseSessionArtifact(JSON.stringify(demoArtifact(topic, 'exercise')), { kind: 'exercise', topic });
      const final = parseSessionArtifact(JSON.stringify(demoArtifact(topic, 'self-test')), { kind: 'self-test', topic });
      expect(exercise.ok, JSON.stringify(exercise)).toBe(true); expect(final.ok, JSON.stringify(final)).toBe(true);
      if (exercise.ok && final.ok) expect(compareSessionArtifacts(exercise.value, final.value)).toEqual([]);
    }
  });

  it('直接打开第五到十一关的演示：工牌都是第三关定的那句，写着员工现在的名字，不是“网页阅读助手”', async () => {
    const h = demoBackend(); cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const workspace = new IndexedWorkspace(crypto.randomUUID()), stores = { store: workspace, canvasStore: new CanvasWorkspaceStore(crypto.randomUUID()) }; cleanup.push(() => workspace.close());
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    for (const definition of SESSION_LEVELS) {
      const texts = exactSolution(await sessionLevelDraft(definition, stores, true, '小紫')).agents[0]!.flow.nodes.filter(node => node.kind === 'system.prompt').map(node => String(node.config.text));
      expect(texts, definition.level.id).toContain('你叫小紫，在 AI 驿站接待客人，回答寄信的问题。'); expect(texts.join(), definition.level.id).not.toContain('网页阅读助手');
    }
  }, 60_000);

  it('五轮练习走完，A、B 两个会话交付的作品通过评测', async () => {
    // 模型回复稍微慢一点，第四轮的补充才来得及在运行中途送到。
    const h = demoBackend({ pace: { firstDelayMs: 60, chunkDelayMs: 0, chunkCharacters: 400 } });
    cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const binding = await h.connect(), tabs = presenceDouble(), workspace = new IndexedWorkspace(crypto.randomUUID()), stores = { store: workspace, canvasStore: new CanvasWorkspaceStore(crypto.randomUUID()) };
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    // 正式页面要先通过第四关；演示里直接从第四关的参考方案开始。
    expect(await sessionLevelAvailable(sessionControlDefinition, workspace)).toBe(false); await expect(sessionLevelDraft(sessionControlDefinition, stores)).rejects.toThrow('需要先完整通过前一关'); expect(await sessionLevelAvailable(sessionControlDefinition, workspace, true)).toBe(true);
    const start = await sessionLevelDraft(sessionControlDefinition, stores, true), base = exactSolution(start);
    expect(start.editorState.fieldValues.canvasConnections).toMatchObject({ model: { preference: { savedConnectionId: 'model', autoRestore: true } } });
    const controller = await h.backend.sessions.open({ store: new IndexedSessionStore(workspace), levelId: 'session-control', presence: tabs.presence }); await controller.recover();
    cleanup.push(async () => { controller.shutdown(); await workspace.close(); });
    const settle = () => until(() => controller.getSnapshot(), state => state.canStart);
    const solutions = new Map<SessionRound, SolutionSpec>();
    const solution = (round: SessionRound) => { if (!solutions.has(round)) solutions.set(round, sessionRoundReference(round === 1 ? base : solution((round - 1) as SessionRound), round)); return solutions.get(round)!; };
    async function configure(round: SessionRound): Promise<StartConfiguration> {
      const value = solution(round), bindingRefs = value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 }));
      const response = await controller.compile({ levelVersion: sessionControlLevel.version, solution: value, bindingRefs, maxModelCalls: 6, budgetPolicy: SESSION_CURRENT_BUDGET, currentInput: 'initial' });
      if (!response.result.ok || !response.configurationFingerprint) throw Error(`第 ${round} 轮预检：${JSON.stringify(response.result)}`);
      return { levelId: 'session-control', levelVersion: sessionControlLevel.version, bindingRefs, solution: value, maxModelCalls: 6, budgetPolicy: SESSION_CURRENT_BUDGET, configurationFingerprint: response.configurationFingerprint };
    }
    const a = await controller.create('A', 'mailing'), b = await controller.create('B', 'timetable');
    const sessions = [{ id: a.agentSessionId, topic: 'mailing' as const }, { id: b.agentSessionId, topic: 'timetable' as const }];
    const outputs = async (sessionId: string) => controller.getSnapshot().archives.find(item => item.session.agentSessionId === sessionId)!.reports.filter(report => report.status === 'completed').map(report => ({ runId: report.runId, output: String(report.outputs.result ?? '') }));

    // 第 2 轮：读网页、写笔记，保存进各自的会话。
    const second = await configure(2);
    for (const session of sessions) {
      await controller.select(session.id);
      const input = await controller.submit(sessionRoundInput(2, session.topic).initial);
      await controller.start(second, input.inputId); await settle();
      expect((await outputs(session.id)).at(-1)!.output).toContain(session.topic === 'mailing' ? '寄信笔记' : '线路笔记');
    }
    // 第 3 轮：载入历史，接着上一轮的笔记整理速查版。
    const third = await configure(3);
    for (const session of sessions) {
      await controller.select(session.id);
      const input = await controller.submit(sessionRoundInput(3, session.topic).initial);
      await controller.start(third, input.inputId); await settle();
      expect((await outputs(session.id)).at(-1)!.output).toContain(session.topic === 'mailing' ? '寄信速查' : '线路速查');
    }
    // 第 4 轮：运行中途补充要求，同一次运行里交出练习卷。
    const fourth = await configure(4);
    for (const session of sessions) {
      await controller.select(session.id);
      const templates = sessionRoundInput(4, session.topic);
      const input = await controller.submit(templates.initial);
      await controller.start(fourth, input.inputId);
      await controller.submit(templates.supplement, 'supplement');
      await settle();
      const parsed = parseSessionArtifact((await outputs(session.id)).at(-1)!.output, { kind: 'exercise', topic: session.topic });
      expect(parsed.ok, JSON.stringify(parsed)).toBe(true);
    }
    // 第 5 轮：练习卷做完后，排好队的自测卷任务接着在同一个会话里跑。
    const fifth = await configure(5), works: SessionDeliverySelection['works'] = [];
    for (const session of sessions) {
      await controller.select(session.id);
      const templates = sessionRoundInput(5, session.topic);
      const input = await controller.submit(templates.initial);
      await controller.start(fifth, input.inputId);
      await controller.submit(templates.followUp, 'followUp');
      await until(async () => (await outputs(session.id)).length, count => count >= 5);
      await settle();
      const [exercise, final] = (await outputs(session.id)).slice(-2);
      expect(parseSessionArtifact(exercise!.output, { kind: 'exercise', topic: session.topic }).ok).toBe(true);
      expect(parseSessionArtifact(final!.output, { kind: 'self-test', topic: session.topic }).ok).toBe(true);
      works.push({ topic: session.topic, agentSessionId: session.id, runs: { exercise: exercise!.runId, 'self-test': final!.runId } });
    }
    const response = await controller.deliver({ configurationFingerprint: fifth.configurationFingerprint, works });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
  }, 120_000);
});
