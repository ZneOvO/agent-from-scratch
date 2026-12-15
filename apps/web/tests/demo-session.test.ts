// 体验模式：第五关的演示回放。五轮练习按页面的做法走一遍，最后交付并通过评测。
// 方案来自演示工作区里第四关的通过版，每一轮用这一轮的参考接线；模型的回复来自手写脚本。
import { SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import type { CanvasLastPassedResponse, LevelManifest, SessionSubmissionResponse, SolutionSpec } from '@agent-learning/contracts';
import { parseSessionArtifact, compareSessionArtifacts } from '../../../packages/levels/src/session-artifact';
import { sessionRoundInput, sessionRoundReference } from '../../../packages/levels/src/session-control';
import type { SessionRound } from '../../../packages/levels/src/session-control';
import { HttpSessionApiClient } from '../src/api/session-client';
import { officialConnection } from '../src/credentials/connection-controller';
import { seedDemo } from '../src/demo/director';
import { demoArtifact } from '../src/demo/script';
import { exactSolution } from '../src/levels/session/presentation';
import { canvasSessionAvailable, canvasSessionDraft } from '../src/workspace/canvas-session';
import { SessionController } from '../src/workspace/session-controller';
import type { StartConfiguration } from '../src/workspace/session-controller';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { presenceDouble, until } from './local-backend-session-fixture';

let cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; });

describe('演示回放：第五关', () => {
  it('手写的练习卷和自测卷能通过正式的作品检查，题目前后一致', () => {
    for (const topic of ['arithmetic', 'conditionals'] as const) {
      const exercise = parseSessionArtifact(JSON.stringify(demoArtifact(topic, 'exercise')), { kind: 'exercise', topic });
      const final = parseSessionArtifact(JSON.stringify(demoArtifact(topic, 'self-test')), { kind: 'self-test', topic });
      expect(exercise.ok, JSON.stringify(exercise)).toBe(true); expect(final.ok, JSON.stringify(final)).toBe(true);
      if (exercise.ok && final.ok) expect(compareSessionArtifacts(exercise.value, final.value)).toEqual([]);
    }
  });

  it('五轮练习走完，A、B 两个会话交付的作品通过评测', async () => {
    // 模型回复稍微慢一点，第四轮的补充才来得及在运行中途送到。
    const h = demoBackend({ pace: { firstDelayMs: 60, chunkDelayMs: 0, chunkCharacters: 400 } });
    cleanup.push(() => h.close());
    const seeded = await seedDemo({ transport: h.transport });
    const saved = await h.ok<CanvasLastPassedResponse>('/canvas/levels/build-loop/last-passed');
    expect(canvasSessionAvailable(saved, { workspaceId: demoWorkspace, origin: 'test' })).toBe(true);
    const { level } = await h.ok<{ level: LevelManifest }>('/levels/session-control/1.0.0');
    const base = exactSolution(canvasSessionDraft(level, saved, [officialConnection()]));

    const tabs = presenceDouble(), workspace = new IndexedWorkspace(crypto.randomUUID());
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    const api = new HttpSessionApiClient(workspace.secrets, h.transport as typeof fetch);
    const controller = await SessionController.open(new IndexedSessionStore(workspace), api, 'session-control', undefined, { presence: tabs.presence });
    cleanup.push(async () => { controller.shutdown(); tabs.gone(controller.ownerId); await workspace.close(); });
    const settle = () => until(async () => { await controller.synchronize(); return controller.getSnapshot(); }, state => state.canStart);
    const solutions = new Map<SessionRound, SolutionSpec>();
    const solution = (round: SessionRound) => { if (!solutions.has(round)) solutions.set(round, sessionRoundReference(round === 1 ? base : solution((round - 1) as SessionRound), round)); return solutions.get(round)!; };
    async function configure(round: SessionRound): Promise<StartConfiguration> {
      const value = solution(round), bindingRefs = value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? seeded.binding.generation : 0 }));
      const response = await api.compileSession({ schemaVersion: '1.0.0', workspaceId: demoWorkspace, levelId: 'session-control', levelVersion: '1.0.0', solution: value, bindingRefs, maxModelCalls: 6, budgetPolicy: SESSION_CURRENT_BUDGET, topic: 'arithmetic', currentInput: 'initial' });
      if (!response.result.ok || !response.configurationFingerprint) throw Error(`第 ${round} 轮预检：${JSON.stringify(response.result)}`);
      return { levelId: 'session-control', levelVersion: '1.0.0', bindingRefs, solution: value, maxModelCalls: 6, budgetPolicy: SESSION_CURRENT_BUDGET, configurationFingerprint: response.configurationFingerprint };
    }
    const a = await controller.create('A', 'arithmetic'), b = await controller.create('B', 'conditionals');
    const sessions = [{ id: a.agentSessionId, topic: 'arithmetic' as const }, { id: b.agentSessionId, topic: 'conditionals' as const }];
    const outputs = async (sessionId: string) => (await api.read(demoWorkspace, sessionId)).archive.reports.filter(report => report.status === 'completed').map(report => ({ runId: report.runId, output: String(report.outputs.result ?? '') }));

    // 第 2 轮：读网页、写笔记，保存进各自的会话。
    const second = await configure(2);
    for (const session of sessions) {
      await controller.select(session.id);
      const input = (await controller.submit(sessionRoundInput(2, session.topic).initial)).input!;
      await controller.start(second, input.inputId); await settle();
      expect((await outputs(session.id)).at(-1)!.output).toContain('学习笔记');
    }
    // 第 3 轮：载入历史，接着上一轮的笔记整理速查版。
    const third = await configure(3);
    for (const session of sessions) {
      await controller.select(session.id);
      const input = (await controller.submit(sessionRoundInput(3, session.topic).initial)).input!;
      await controller.start(third, input.inputId); await settle();
      expect((await outputs(session.id)).at(-1)!.output).toContain(session.topic === 'arithmetic' ? '算术速查' : '条件分支速查');
    }
    // 第 4 轮：运行中途补充要求，同一次运行里交出练习卷。
    const fourth = await configure(4);
    for (const session of sessions) {
      await controller.select(session.id);
      const templates = sessionRoundInput(4, session.topic);
      const input = (await controller.submit(templates.initial)).input!;
      await controller.start(fourth, input.inputId);
      await controller.submit(templates.supplement, 'supplement');
      await settle();
      const parsed = parseSessionArtifact((await outputs(session.id)).at(-1)!.output, { kind: 'exercise', topic: session.topic });
      expect(parsed.ok, JSON.stringify(parsed)).toBe(true);
    }
    // 第 5 轮：练习卷做完后，排好队的自测卷任务接着在同一个会话里跑。
    const fifth = await configure(5), works: Record<string, { agentSessionId: string; exerciseRunId: string; finalRunId: string }> = {};
    for (const session of sessions) {
      await controller.select(session.id);
      const templates = sessionRoundInput(5, session.topic);
      const input = (await controller.submit(templates.initial)).input!;
      await controller.start(fifth, input.inputId);
      await controller.submit(templates.followUp, 'followUp');
      await until(async () => { await controller.synchronize(); return (await outputs(session.id)).length; }, count => count >= 5);
      await settle();
      const [exercise, final] = (await outputs(session.id)).slice(-2);
      expect(parseSessionArtifact(exercise!.output, { kind: 'exercise', topic: session.topic }).ok).toBe(true);
      expect(parseSessionArtifact(final!.output, { kind: 'self-test', topic: session.topic }).ok).toBe(true);
      works[session.topic] = { agentSessionId: session.id, exerciseRunId: exercise!.runId, finalRunId: final!.runId };
    }
    const response = await h.ok<SessionSubmissionResponse>('/submissions', { schemaVersion: '1.0.0', workspaceId: demoWorkspace, commandId: crypto.randomUUID(), configurationFingerprint: fifth.configurationFingerprint, arithmetic: works.arithmetic, conditionals: works.conditionals });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
  }, 120_000);
});
