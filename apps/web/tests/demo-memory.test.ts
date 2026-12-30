// 体验模式：第八关的演示回放。没做过第七关也能进；四轮照示例文字走，记、带、改、划都真的发生，回信通过评测。
import { SESSION_CURRENT_BUDGET, skillSnapshot } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkLetter } from '../../../packages/levels/src/memory-letter';
import { MEMORY_INPUTS, memoryDefinition as level, nextMemoryInput } from '../../../packages/levels/src/memory-level';
import { roundPractised } from '../../../packages/levels/src/session-level';
import { STATION_CABINET } from '../../../packages/levels/src/station-cabinet';
import { DEMO_HABITS, lostAndFound } from '../src/demo/lost-and-found';
import { exactSolution } from '../src/levels/session/presentation';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import type { StartConfiguration } from '../src/workspace/session-db';
import { sessionLevelAvailable, sessionLevelDraft } from '../src/workspace/session-start';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { memoryService, presenceDouble, sessionMemory, until } from '../../../tests/fixtures/level05/page';
import { sessionControlLevel } from '../../../packages/levels/src/session-control';

let cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; vi.unstubAllGlobals(); });

describe('演示回放：第八关', () => {
  it('没做第七关也能进；四轮照示例文字走，新对话带上习惯，改过以后只带新版本，回信通过评测', async () => {
    const h = demoBackend(); cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const binding = await h.connect(), workspace = new IndexedWorkspace(crypto.randomUUID()), canvasStore = new CanvasWorkspaceStore(crypto.randomUUID());
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    const stores = { store: workspace, canvasStore };
    expect(await sessionLevelAvailable(level, workspace)).toBe(false); expect(await sessionLevelAvailable(level, workspace, true)).toBe(true);
    const start = exactSolution(await sessionLevelDraft(level, stores, true)), solution = (round: number) => level.reference(start, round);
    const memory = sessionMemory();
    const control = await h.backend.sessions.open({ store: new IndexedSessionStore(workspace), levelId: 'long-term-memory', presence: presenceDouble().presence, skills: async () => skillSnapshot([]), memory: memoryService(memory, demoWorkspace) }); await control.recover();
    cleanup.push(async () => { control.shutdown(); await workspace.close(); });
    const settle = () => until(() => control.getSnapshot(), state => state.canStart);
    async function configure(value: SolutionSpec): Promise<StartConfiguration> {
      const base = { levelVersion: sessionControlLevel.version, solution: value, bindingRefs: value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 })), maxModelCalls: 6, budgetPolicy: SESSION_CURRENT_BUDGET };
      const response = await control.compile({ ...base, currentInput: 'initial' });
      if (!response.result.ok || !response.configurationFingerprint) throw Error(JSON.stringify(response.result));
      return { levelId: 'long-term-memory', ...base, configurationFingerprint: response.configurationFingerprint };
    }
    const archives = () => control.getSnapshot().archives, current = () => archives().find(item => item.session.agentSessionId === control.getSnapshot().selectedSession)!;
    const practised = (round: number) => roundPractised(level, round, current(), archives());
    async function run(round: number, title: string) {
      await control.select((await control.create(title, 'lost-and-found')).agentSessionId);
      const configuration = await configure(solution(round)), input = await control.submit(nextMemoryInput(round, current(), archives())); await control.start(configuration, input.inputId); await settle();
      return { runId: control.getSnapshot().run!.connection.runId, configuration, report: current().reports.at(-1)! };
    }
    const book = async () => (await memory.read(demoWorkspace)).entries;
    // 第 1 轮：说过的话，新对话里不知道
    await run(1, '交代习惯'); const glove = await run(1, '王大爷的手套'); expect(practised(1)).toBe(true);
    expect(String(glove.report.outputs.result)).not.toContain('出处');
    // 第 2 轮：记下四条，一次回复两条
    await run(2, '再交代一次'); expect(practised(2)).toBe(true); expect((await book()).map(entry => entry.content)).toEqual(DEMO_HABITS.map(habit => habit.content));
    // 第 3 轮：新对话带上四条，回信照着写
    const third = await run(3, '手套又来了'); expect(practised(3)).toBe(true); expect(String(third.report.outputs.result)).toMatch(/^您好，[\s\S]*\n出处：失物招领办法$/);
    // 第 4 轮：改一条、划一条，再开新对话回李阿姨
    await run(4, '站长改主意'); expect((await book()).filter(entry => entry.status === 'active')).toHaveLength(3);
    const final = await run(4, '李阿姨的伞'); expect(practised(4)).toBe(true);
    expect(checkLetter(String(final.report.outputs.result))).toEqual([]);
    expect(String(final.report.outputs.result)).toContain('确认有没有人交来蓝伞');
    expect(String(final.report.outputs.result)).not.toContain('还领得到');
    const response = await control.deliver({ configurationFingerprint: final.configuration.configurationFingerprint, works: [{ topic: 'lost-and-found', agentSessionId: control.getSnapshot().selectedSession!, runs: { reply: final.runId } }] });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
  }, 120_000);
  it('没带习惯时按模型自己的写法回信，评测会说出哪里不合站长的习惯', () => {
    const ask = (system: string) => { const tool = { role: 'tool' as const, content: `读到的网页 ${STATION_CABINET.lostAndFound.url}` }; return lostAndFound({ model: 'm', tools: [], messages: [{ role: 'system', content: system }, { role: 'user', content: MEMORY_INPUTS.umbrella }, tool] } as never)!.text!; };
    expect(ask('你是驿站的员工。')).toContain('确认有没有人交来蓝伞');
    expect(checkLetter(ask('你是驿站的员工。')).map(item => item.code)).toEqual(expect.arrayContaining(['LETTER_GREETING', 'LETTER_LENGTH', 'LETTER_SOURCE']));
  });
});
