// 重走一关：清掉的、留下的各是哪几样。真的后端和存储，模型是假线路；页面上怎么点见 restart-level-page.test.tsx。
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DELIVERY_SET_IDS } from '@agent-learning/contracts';
import type { CompletionSnapshot, Draft } from '@agent-learning/contracts';
import { getSessionLevel, sessionRoundReference } from '../../../packages/levels/src';
import { ANNIVERSARY_SETS } from '../../../packages/levels/src/anniversary-sets';
import { CANVAS_LEVEL_IDS, CANVAS_TASKSET_VERSION, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { goodDriver } from '../../../packages/evaluation/tests/anniversary-driver';
import { FIXTURE_WORKSPACE, fixtureCanvasService, teachFixtureCanvas } from '../../../tests/fixtures/canvas';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { gate, sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import { officialConnection, unsetConnection } from '../src/credentials/connection-controller';
import { modelBinding } from '../src/credentials/connection-metadata';
import { taughtFirst } from '../src/levels/first-time';
import { AnniversaryBoard } from '../src/levels/session/level-11/board';
import { DeliveryControl } from '../src/levels/session/level-11/delivery-control';
import { practiceProject } from '../src/levels/session/level-11/routes';
import { SESSION_PAGES } from '../src/levels/session/pages';
import { restartLosses, restartSessionLevel } from '../src/levels/session/restart';
import { AnniversaryLedger } from '../src/workspace/anniversary-ledger';
import { newCanvasLearningDraft, restartedCanvasDraft } from '../src/workspace/canvas-store';
import { anniversaryBook, MemoryStore } from '../src/workspace/memory-store';
import { ProjectStore } from '../src/workspace/project-store';
import { RoundStore } from '../src/workspace/round-store';
import { passedSessionDraft, restartedDraft } from '../src/workspace/session-start';
import { passed as passedReport } from './fixtures';

const closes: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const close of closes.splice(0)) await close(); });

describe('前四关：练习从头算，旧运行不再当成最近一次，通关记录不动', () => {
  const LEVEL = 'connect-model', round = { kind: 'teaching', round: 1 } as const, final = { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: getCanvasTaskSet(LEVEL)!.cases[0]!.caseId } as const;
  const letter = String(getCanvasTaskSet(LEVEL)!.cases[0]!.input.task.currentInput);
  it('通关以后重走：还是通关过的，下一关还开着；同一个方案再走一遍，照样要跑、要核对，也照样能通关', async () => {
    const h = await fixtureCanvasService(); closes.push(h.close);
    const state = (level = LEVEL) => h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, level), latest = async (scope: typeof round | typeof final) => (await h.service.latestAttempt(h.sessionId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId: LEVEL, scope })).run?.runId ?? null;
    const practise = async () => { const run = await h.run(h.request(LEVEL, { ...round, currentInput: letter, history: [] })); await h.evaluate(run.runId); return run.runId; };
    const pass = async () => { const run = await h.run(h.request(LEVEL, final)); return { runId: run.runId, result: await h.evaluate(run.runId) }; };
    await practise(); const first = await pass(), before = await h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, LEVEL);
    expect(first.result.judgment).toMatchObject({ methodCompleted: true, firstCompletion: true }); expect(await state()).toMatchObject({ passed: true, teaching: { completedRounds: 1 } }); expect(await latest(final)).toBe(first.runId);

    await h.service.restartLevel(h.sessionId, FIXTURE_WORKSPACE, LEVEL);
    expect(await state()).toMatchObject({ passed: true, teaching: { completedRounds: 0, currentRound: 1 } }); expect((await state(CANVAS_LEVEL_IDS[1])).available).toBe(true);
    expect(await latest(round)).toBeNull(); expect(await latest(final)).toBeNull();
    expect(await h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, LEVEL)).toEqual(before);

    const again = await practise(); expect(await latest(round)).toBe(again); expect((await state()).teaching.completedRounds).toBe(1);
    // 练习往前走了一轮，以前的运行还是不冒出来。
    expect(await latest(final)).toBeNull(); const second = await pass(); expect(second.result.judgment).toMatchObject({ outcome: 'success', methodCompleted: true, firstCompletion: false }); expect(second.result.completion).not.toBeNull(); expect(await latest(final)).toBe(second.runId);
  });
  it('只重走这一关：别的关练到哪儿不变；正在运行时不让重走', async () => {
    const h = await fixtureCanvasService(); closes.push(h.close); await teachFixtureCanvas(h, 'build-loop');
    const rounds = async (level: string) => (await h.service.teachingProgress(level)).completedRounds; expect(await rounds('build-loop')).toBe(2);
    await h.service.restartLevel(h.sessionId, FIXTURE_WORKSPACE, 'connect-model'); expect(await rounds('build-loop')).toBe(2);
    const hold = gate(), busy = await fixtureCanvasService({ behavior: { hold: hold.wait } }); closes.push(busy.close);
    const running = busy.run(busy.request(LEVEL, final)); await expect.poll(() => busy.service.active()).toBe(true);
    await expect(busy.service.restartLevel(busy.sessionId, FIXTURE_WORKSPACE, LEVEL)).rejects.toMatchObject({ code: 'WORKSPACE_RUN_ACTIVE' }); hold.release(); await running;
  });
  it('草稿换成刚进来的样子，只带着模型连接：同一个 LLM Call 接着用现在连的那家，用过哪几家也还记得', () => {
    const graph = (endpoint: string, more: object[] = []) => ({ version: '2.0.0' as const, nodes: [{ id: 'call', kind: 'llm.call', version: '2.0.0', config: { bindingId: 'model' } }, ...more], edges: [], entryNodeId: null, bindings: [modelBinding('model', { ...officialConnection('model'), endpoint })] });
    const base = newCanvasLearningDraft(unsetConnection(), '信'), start = { ...base, graph: graph('https://old.example') } as never as typeof base, now = { ...officialConnection('mine'), endpoint: 'https://new.example' };
    const using = { connection: now, preference: { savedConnectionId: 'mine', autoRestore: true } };
    const before = { ...base, graph: { ...graph('https://new.example', [{ id: 'extra', kind: 'output', version: '2.0.0', config: {} }]) }, connectionSelections: { model: using }, passedConnectionSelections: { 'sha256:x': { model: using } }, teachingState: { guide: { task: 3, finished: true } }, round: 1, caseId: 'case', startOver: true } as never as typeof base;
    const next = restartedCanvasDraft(start, before, true);
    expect(next).toMatchObject({ graph: { bindings: [{ bindingId: 'model', endpoint: 'https://new.example' }] }, connectionSelections: { model: using }, passedConnectionSelections: { 'sha256:x': { model: using } }, teachingState: {}, caseId: null, rewalking: true });
    expect(next.graph.nodes.map(node => node.id)).toEqual(['call']); expect(next).not.toHaveProperty('startOver'); expect(restartedCanvasDraft(start, before, false)).not.toHaveProperty('rewalking');
  });
});

describe('会话关：会话、交付和草稿一次换掉，通关快照不动', () => {
  const five = getSessionLevel('session-control')!;
  const fresh = (fieldValues: Draft['editorState']['fieldValues'] = {}): Draft => ({ storageVersion: '1.0.0', draftId: 'draft-five', levelId: five.level.id, levelVersion: five.level.version, solution: sessionRoundReference(solvedBuildLoop(), 1), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues, autoHistoryEnabled: false }, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-12-30T00:00:00.000Z' });
  it('两个会话和它们的记录都没了，别的关的会话、通关快照还在；草稿接着数第几次存，旧的那份存不回来；刷新以后也一样', async () => {
    const page = await sessionPage({ wire: sessionWire({ steps: [{ text: '答一' }] }) }); closes.push(page.close); const { control, workspace, store } = page, db = await workspace.db;
    expect((await workspace.applyCompletion(passedReport, [])).ok).toBe(true);
    const other = { schemaVersion: '1.0.0' as const, workspaceId: page.workspaceId, agentSessionId: 'level-six', levelId: 'context-management', levelVersion: '9.9.9', name: '第六关的', topic: 'any', revision: 0, createdAt: '2026-12-30T00:00:00.000Z', updatedAt: '2026-12-30T00:00:00.000Z' }; await store.create(other);
    await control.create('B', 'timetable'); await control.create('A', 'mailing'); await page.begin(await page.configure()); await page.settle(state => state.canStart && state.archives.some(archive => archive.reports.length === 1));
    const saved = await workspace.saveDraft(fresh({ sessionGuide: { task: 5, looked: [], finished: true } }), 0); if (saved.status !== 'saved') throw Error('draft');

    const draft = await control.restart(stored => { expect(stored?.revision).toBe(1); return { ...fresh({ sessionRound: 1 }), draftId: stored!.draftId }; });
    expect(draft).toMatchObject({ draftId: 'draft-five', revision: 2, editorState: { fieldValues: { sessionRound: 1 } } }); expect(await db.get('drafts', 'draft-five')).toEqual(draft);
    expect(control.getSnapshot()).toMatchObject({ sessions: [], archives: [], submissions: [], selectedSession: null, run: null, canEdit: true });
    expect((await db.getAll('agentSessions')).map(session => session.agentSessionId)).toEqual(['level-six']); for (const table of ['sessionInputs', 'sessionGroups', 'sessionEvidence', 'sessionRuns', 'sessionCheckpoints', 'sessionConsumptions', 'sessionBlobs', 'sessionSubmissions'] as const) expect([table, await db.count(table)]).toEqual([table, 0]);
    expect((await workspace.snapshots()).map(item => item.levelId)).toEqual([passedReport.snapshot.levelId]);
    // 另一个标签页手里还是旧的那份：存不上，不会盖回来。
    expect((await workspace.saveDraft(saved.draft, saved.draft.revision)).status).toBe('conflict'); await control.recover(); expect(control.getSnapshot().sessions).toEqual([]);
    // 重走以后照常用。
    await control.create('新的 A', 'mailing'); expect(control.getSnapshot().sessions.map(session => session.name)).toEqual(['新的 A']);
  });
  it('正在运行时不让重走，什么都不动', async () => {
    const hold = gate(), page = await sessionPage({ wire: sessionWire({ steps: [{ text: '答一' }], beforeModel: () => hold.wait }) }); closes.push(page.close);
    await page.control.create('A', 'mailing'); await page.begin(await page.configure());
    await expect(page.control.restart(() => fresh())).rejects.toMatchObject({ code: 'SESSION_WORKSPACE_ACTIVE' }); expect(page.control.getSnapshot().sessions).toHaveLength(1); hold.release(); await page.settle();
  });
  it('第八关清记忆那一步没成：报错让他再点一次，可是新草稿已经交给页面了；再点一次就清干净', async () => {
    const eight = SESSION_PAGES.find(item => item.definition.level.id === 'long-term-memory')!, memoryStore = new MemoryStore(crypto.randomUUID()), page = await sessionPage({ wire: sessionWire(), levelId: 'long-term-memory' }); closes.push(page.close);
    const start = { ...fresh({ sessionRound: 1 }), draftId: 'draft-eight', levelId: eight.definition.level.id, levelVersion: eight.definition.level.version }, given: Draft[] = [], go = () => restartSessionLevel({ services: { memoryStore } as never, page: eight, control: page.control, start, saved: draft => given.push(draft) });
    await memoryStore.apply(page.workspaceId, { kind: 'remember', content: '信要写得短', source: { by: 'panel', at: '2026-12-30T00:00:00.000Z' } }); const left = async () => (await memoryStore.read(page.workspaceId)).entries.length; expect(await left()).toBe(1);
    const broken = vi.spyOn(memoryStore, 'clear').mockRejectedValueOnce(new Error('满了')); await expect(go()).rejects.toThrow('满了'); expect(given.map(draft => draft.revision)).toEqual([1]); expect(await left()).toBe(1);
    await go(); expect(broken).toHaveBeenCalledTimes(2); expect(given.map(draft => draft.revision)).toEqual([1, 2]); expect(await left()).toBe(0);
  });
  it('现在连的那家模型接着用；重走以后，下一关第一次打开还照通关时的画布摆', () => {
    const solution = sessionRoundReference(solvedBuildLoop(), 5), own = solution.agents[0]!.flow.nodes.map(node => node.id), canvas = { version: '2.0.0', positions: Object.fromEntries(own.map((id, index) => [id, { x: index * 10, y: 5 }])), viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: { call: '写信的' } };
    const model = solution.bindings.find(binding => binding.kind === 'model')!, mine = { ...model, endpoint: 'https://mine.example' }, chosen = { [model.bindingId]: { connection: { id: 'mine' } }, removed: {} };
    const before = { ...fresh({ sessionCanvas: canvas, canvasConnections: chosen, sessionGuide: { task: 5, looked: [], finished: true } }), revision: 7, solution: { ...solution, bindings: solution.bindings.map(binding => binding === model ? mine : binding) } } as Draft;
    const next = restartedDraft(fresh({ sessionRound: 1 }), before);
    expect(next.solution.bindings).toContainEqual(mine); expect(next.solution.agents).toEqual(fresh().solution.agents); expect(next.editorState.fieldValues).toMatchObject({ sessionRound: 1, canvasConnections: { [model.bindingId]: chosen[model.bindingId] } }); expect(next.editorState.fieldValues.canvasConnections).not.toHaveProperty('removed');
    expect(next.editorState.fieldValues).not.toHaveProperty('sessionGuide'); expect(next.editorState.fieldValues).not.toHaveProperty('sessionCanvas');
    const passed = { snapshotId: 'passed', levelId: 'session-control', evaluationSnapshot: { solution, sessionSubmission: {} } } as unknown as CompletionSnapshot, six = getSessionLevel('context-management')!;
    const canvasIn = (draft: Draft) => passedSessionDraft(six, passed, draft).editorState.fieldValues.sessionCanvas; expect(canvasIn(next)).toEqual(canvasIn(before)); expect(canvasIn(before)).toMatchObject({ displayNames: { call: '写信的' }, positions: { call: canvas.positions.call } });
    // 连着重走两回，也不会把那张丢了。
    expect(canvasIn(restartedDraft(fresh(), next))).toEqual(canvasIn(before));
  });
});

it('第十一关：练习、彩排、小本子、项目、最近一轮都回到开头；毕业那一轮还找得到', async () => {
  const names = () => crypto.randomUUID(), workspaceId = 'ws', rounds = new RoundStore(names()), ledger = new AnniversaryLedger(names()), memory = new MemoryStore(names()), projects = new ProjectStore(names());
  let tick = 0; const now = () => new Date(Date.UTC(2026, 11, 30, 0, 0, tick++)).toISOString();
  const graduate = () => new DeliveryControl({ store: rounds, workspace: workspaceId, sets: DELIVERY_SET_IDS.map(id => ANNIVERSARY_SETS[id]), origin: 'real', driver: () => goodDriver().value, currentLock: () => ({ configurationFingerprint: 'a'.repeat(64), model: 'm' }), freshNotebook: async set => names() + set.id, now, newId: names }).start(() => {});
  const passed = await graduate(), board = new AnniversaryBoard({ workspaceId, ledger, rounds, projects, memory, runTests: null, now, newId: names });
  const book = anniversaryBook(workspaceId, 'home'), notes = async () => (await memory.read(book)).entries.length;
  expect((await memory.apply(book, { kind: 'remember', content: '先看改动记录', source: { by: 'panel', at: now() } })).outcome.ok).toBe(true); expect(await notes()).toBe(1);
  await projects.load(practiceProject(workspaceId), { 'CHANGELOG.md': '改过了' }); await board.load(); expect(board.getSnapshot().round?.roundId).toBe(passed.roundId);
  await board.restart(); expect(board.getSnapshot()).toMatchObject({ round: null, practice: [], rehearsals: [], loaded: true, setId: 'home', busy: false }); expect((await projects.read(practiceProject(workspaceId))).files).toEqual(ANNIVERSARY_SETS.home.morning); expect(await notes()).toBe(0);
  expect(await rounds.latest(workspaceId)).toBeNull(); expect((await board.graduationRound(false))?.roundId).toBe(passed.roundId);
  const again = await graduate(); expect((await rounds.latest(workspaceId))?.roundId).toBe(again.roundId); expect((await board.graduationRound(false))?.roundId).toBe(again.roundId);
});

it('该重放的介绍只算这一关头一回讲的；几关共用的东西，只有头一回用到它的那一关才清', () => {
  const ids = [...CANVAS_LEVEL_IDS, ...SESSION_PAGES.map(page => page.definition.level.id)], taught = ids.map(taughtFirst), components = taught.flatMap(item => item.components);
  expect(components).toHaveLength(new Set(components).size); expect(taught[0]).toMatchObject({ components: expect.arrayContaining(['llm.call']), cards: expect.arrayContaining(['card-agent']) }); expect(taught[2]!.cards).toContain('card-wires'); expect(taught[6]!.components).toContain('skills.list'); expect(taught.slice(1).some(item => item.components.includes('llm.call'))).toBe(false);
  const mentions = (word: string) => SESSION_PAGES.map((page, index) => restartLosses(page, true).some(text => text.includes(word)) ? index + 5 : 0).filter(Boolean);
  expect(restartLosses(SESSION_PAGES.at(-1)!, true).join()).toContain('自由试运行'); expect(restartLosses(SESSION_PAGES.at(-1)!, false).join()).not.toContain('自由试运行');
  expect([mentions('可用列表'), mentions('记忆里记下的'), mentions('派件程序'), mentions('彩排')]).toEqual([[7], [8], [9, 10], [11]]);
});
