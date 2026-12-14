import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unwrap } from 'idb';
import { fixtureDraft, fixtureIncompleteEvaluation, fixtureRunEvent, syntheticDraftMigration } from '../../../packages/contracts/fixtures';
import { IndexedWorkspace } from '../src/workspace/store';
import { DraftAutosave } from '../src/workspace/autosave';
import { appendCompletedPair, newConversation, restoreConversation, reviseConversation } from '../src/workspace/conversation';
import { level, nextLevel, passed, fixtureRunReport } from './fixtures';
import { DisplayEventSchema, JsonObjectSchema } from '@agent-learning/contracts';
import type { Draft } from '@agent-learning/contracts';
import { composeMessagesLevel, parseLearningPlan } from '../../../packages/levels/src';

const stores: IndexedWorkspace[] = [];
const workspace = (name: string = crypto.randomUUID()) => { const store = new IndexedWorkspace(name); stores.push(store); return store; };
afterEach(async () => { await Promise.all(stores.splice(0).map(store => store.close())); vi.useRealTimers(); });
describe('IndexedDB workspace transactions', () => {
  it('restores incomplete drafts and declared unfinished editor fields after reopen', async () => {
    const store = workspace(); const draft = await store.openDraft(level, []);
    draft.solution.bindings[0] = fixtureDraft.solution.bindings[0]!;
    draft.editorState.fieldValues['config'] = '{unfinished';
    expect((await store.saveDraft(draft, 0)).status).toBe('saved');
    const restored = await workspace(store.name).openDraft(level, []);
    expect(restored.solution.bindings[0]).toEqual(fixtureDraft.solution.bindings[0]);
    expect(restored.editorState.fieldValues['config']).toBe('{unfinished');
    expect(restored.revision).toBe(1);
  });
  it('retains both conflict versions and does not overwrite stored revision', async () => {
    const store = workspace(); const other = workspace(store.name);
    const one = await store.openDraft(level, []); const two = await other.openDraft(level, []);
    one.solution.entryAgentId = ''; two.editorState.view = 'steps';
    expect((await store.saveDraft(one, 0)).status).toBe('saved');
    expect((await other.saveDraft(two, 0)).status).toBe('conflict');
    expect((await other.listConflicts())[0]).toMatchObject({ local: two, stored: { revision: 1 } });
    expect((await store.openDraft(level, [])).solution.entryAgentId).toBe('');
  });
  it('aborted real IDB write is failed and never advances revision', async () => {
    const store = workspace(); const draft = await store.openDraft(level, []);
    const db = unwrap(await store.db);
    const original = db.transaction.bind(db);
    const spy = vi.spyOn(db, 'transaction').mockImplementation((...args: Parameters<IDBDatabase['transaction']>) => {
      const tx = original(...args); if (args[1] === 'readwrite') tx.abort(); return tx;
    });
    expect((await store.saveDraft(draft, 0)).status).toBe('failed'); spy.mockRestore();
    expect((await store.openDraft(level, [])).revision).toBe(0);
  });
  it('deduplicates completion and rewards atomically using the tested snapshot', async () => {
    const store = workspace(); const draft = await store.openDraft(level, []);
    const fixed = structuredClone(passed);
    draft.solution.entryAgentId = ''; await store.saveDraft(draft, 0);
    const results = await Promise.all([store.applyCompletion(fixed, level.rewards), store.applyCompletion(fixed, level.rewards)]);
    expect(results.every(result => result.ok)).toBe(true);
    fixed.snapshot.solution.bindings.length = 0;
    expect(await store.snapshots()).toHaveLength(1);
    expect((await store.snapshots())[0]!.evaluationSnapshot.solution.bindings).toHaveLength(1);
    expect((await store.progress())[0]).toMatchObject({ acceptedEvaluationIds: ['evaluation-1'], unlockedCapabilities: level.rewards });
    expect((await store.openDraft(level, [])).solution.entryAgentId).toBe('');
    expect((await store.applyCompletion(fixtureIncompleteEvaluation, level.rewards)).ok).toBe(false);
  });
  it('completion transaction failure leaves neither snapshot nor progress', async () => {
    const store = workspace(); const db = unwrap(await store.db); const original = db.transaction.bind(db);
    const spy = vi.spyOn(db, 'transaction').mockImplementation((...args: Parameters<IDBDatabase['transaction']>) => { const tx = original(...args); if (Array.isArray(args[0]) && args[0].includes('completionSnapshots')) tx.abort(); return tx; });
    expect((await store.applyCompletion(passed, level.rewards)).ok).toBe(false); spy.mockRestore();
    expect(await store.snapshots()).toEqual([]); expect(await store.progress()).toEqual([]);
  });
  it('imports only compatible configuration once; old-level replay never overwrites next draft', async () => {
    const store = workspace(); await store.applyCompletion(passed, level.rewards);
    const next = await store.openDraft(nextLevel, await store.snapshots());
    expect(next.baseSnapshotId).toBe('completion-evaluation-1');
    expect(await store.conversation(next.draftId)).toBeUndefined();
    next.solution.bindings[0]!.bindingId = 'new-local-binding'; await store.saveDraft(next, 0);
    const replay = structuredClone(passed); replay.evaluationId = 'evaluation-replay'; replay.slots[0]!.acceptedResult!.evaluationId = replay.evaluationId;
    await store.applyCompletion(replay, level.rewards);
    expect((await store.openDraft(nextLevel, await store.snapshots())).solution.bindings[0]!.bindingId).toBe('new-local-binding');
  });
  it('sorts/deduplicates out-of-order events, advances only contiguous seq and explicit gaps', async () => {
    const store = workspace(); const event = DisplayEventSchema.parse(fixtureRunEvent);
    expect(await store.appendEvents(event.runId, [{ ...event, seq: 3, eventId: 'e3' }])).toEqual({ ok: true, value: 0 });
    expect(await store.appendEvents(event.runId, [event, event])).toEqual({ ok: true, value: 1 });
    expect(await store.appendEvents(event.runId, [], { fromSeq: 2, toSeq: 2, reason: 'retention', summary: 'Missing server window' })).toEqual({ ok: true, value: 3 });
    expect((await store.trace(event.runId)).events.map(item => item.seq)).toEqual([1, 3]);
    expect((await store.appendEvents(event.runId, [{ ...event, eventId: 'collision' }])).ok).toBe(false);
    expect(await store.progress()).toEqual([]);
  });
  it('run.completed never unlocks and clearing traces preserves drafts/snapshots/summaries', async () => {
    const store = workspace(); await store.openDraft(level, []); await store.applyCompletion(passed, level.rewards);
    await store.appendEvents('run-1', [{ ...fixtureRunEvent, type: 'run.completed', payload: { status: 'completed', reportId: 'report-1' } }]);
    await store.saveRun(fixtureRunReport, level.id); await store.clearTrace('run-1');
    expect((await store.trace('run-1')).events).toEqual([]); expect((await store.trace('run-1')).gaps[0]?.reason).toBe('local_trim');
    expect(await store.snapshots()).toHaveLength(1); expect(await store.summaries()).toHaveLength(1); expect((await store.openDraft(level, [])).draftId).toContain('draft-');
  });
  it('limits detailed retention to 50 runs and 5 MiB while retaining gaps and summaries', async () => {
    const store = workspace();
    for (let index = 0; index < 51; index++) {
      const runId = `retention-${index}`;
      await store.appendEvents(runId, [{ ...DisplayEventSchema.parse(fixtureRunEvent), runId }]);
      await store.saveRun({ ...fixtureRunReport, runId }, level.id);
    }
    expect((await (await store.db).getAll('events')).filter(trace => trace.events.length)).toHaveLength(50);
    expect(await store.summaries()).toHaveLength(51);
    await store.appendEvents('large', [{ ...DisplayEventSchema.parse(fixtureRunEvent), runId: 'large', payload: { text: 'x'.repeat(6 * 1024 * 1024) } }]);
    expect((await store.trace('large')).events).toEqual([]);
    expect((await store.trace('large')).gaps[0]).toMatchObject({ fromSeq: 1, toSeq: 1, reason: 'local_trim' });
  });
  it('copies synthetic legacy drafts deterministically while preserving original', async () => {
    const store = workspace(); const source = JsonObjectSchema.parse({ ...structuredClone(fixtureDraft), storageVersion: '0.0.0' });
    const db = unwrap(await store.db); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(source);
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
    const registry = { get: () => syntheticDraftMigration };
    const result = await store.migrateDraftCopy(fixtureDraft.draftId, registry);
    expect(result.ok).toBe(true);
    expect(await (await store.db).get('drafts', fixtureDraft.draftId)).toEqual(source);
    expect(await store.migrateDraftCopy(fixtureDraft.draftId, registry)).toEqual(result);
    expect(await (await store.db).getAll('legacyDrafts')).toEqual([source]);
  });
  it('rejects pseudo-key contamination before persistence including nested content', async () => {
    const store = workspace(); store.secrets.remember('fixture-key-never-real');
    const draft = await store.openDraft(level, []); draft.editorState.fieldValues['innocent'] = 'fixture-key-never-real';
    expect((await store.saveDraft(draft, 0)).status).toBe('failed');
    expect((await store.appendEvents('run-1', [{ ...fixtureRunEvent, payload: { text: 'fixture-key-never-real' } }])).ok).toBe(false);
    const snapshot = structuredClone(passed); snapshot.snapshot.fixedInput.task['echo'] = 'fixture-key-never-real';
    expect((await store.applyCompletion(snapshot, level.rewards)).ok).toBe(false);
    const dump = JSON.stringify(await Promise.all(['drafts', 'completionSnapshots', 'events'].map(name => (awaitableStore(store, name)))));
    expect(dump).not.toContain('fixture-key-never-real');
  });
});
async function awaitableStore(store: IndexedWorkspace, name: string): Promise<unknown> { const db = unwrap(await store.db); return new Promise(resolve => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); }); }

describe('conversation generations and serial autosave', () => {
  it('keeps a legacy passing snapshot, progress and old failure diagnostic unchanged under the relaxed topic rule', async () => {
    const store = workspace();
    const legacy = structuredClone(passed); legacy.snapshot.levelId = 'compose-messages';
    const oldRule = { kind: 'evaluator' as const, id: 'compose-messages-plan', version: '1.0.0', digest: 'a'.repeat(64), content: { rule: 'goal 忽略大小写及首尾空白为 Python' } };
    legacy.snapshot.dependencies.push(oldRule);
    expect((await store.applyCompletion(legacy, composeMessagesLevel.rewards)).ok).toBe(true);
    const failedRun = { ...fixtureRunReport, runId: 'legacy-failed-goal', diagnostics: [{ code: 'PLAN_RESULT', message: 'goal 应为 Python', path: ['response', 'goal'], source: 'solution' as const, severity: 'error' as const, retryable: false }] };
    await store.saveRun(failedRun, 'compose-messages');
    const before = { snapshots: await store.snapshots(), progress: await store.progress(), summaries: await store.summaries() };
    expect(parseLearningPlan(JSON.stringify({ goal: 'Python入门', sessionsPerWeek: 3, minutesPerSession: 30, activities: ['a', 'b', 'c'] })).ok).toBe(true);
    const reopened = workspace(store.name); await reopened.openDraft(composeMessagesLevel, await reopened.snapshots());
    expect({ snapshots: await reopened.snapshots(), progress: await reopened.progress(), summaries: await reopened.summaries() }).toEqual(before);
    expect((await reopened.summaries())[0]?.note).toBe('goal 应为 Python');
  });
  it('rejects blank replies and a late previous teaching round without touching stored history', async () => {
    const store = workspace(); const sent = newConversation('draft-round-guard');
    const current = reviseConversation(sent, { teachingRound: 2 }); await store.saveConversation(current, null);
    expect(await appendCompletedPair(store, sent, 'old-round', { role: 'assistant', content: 'complete' }, true)).toBeUndefined();
    expect(await appendCompletedPair(store, current, 'blank', { role: 'assistant', content: '  ' }, true)).toBeUndefined();
    expect(await store.conversation(sent.draftId)).toEqual(current);
  });
  it('deduplicates full pairs and rejects late generations after rollback', async () => {
    const store = workspace(); const original = newConversation('draft-conversation'); original.currentInput = 'question';
    await store.saveConversation(original, null);
    expect(await appendCompletedPair(store, original, 'partial', { role: 'assistant', content: 'half' }, false)).toBeUndefined();
    const appended = await appendCompletedPair(store, original, 'run-full', { role: 'assistant', content: 'answer' }, true);
    expect(appended?.history).toHaveLength(2);
    expect(await appendCompletedPair(store, original, 'run-full', { role: 'assistant', content: 'answer' }, true)).toBeUndefined();
    const stop = vi.fn(async () => undefined);
    const restored = await restoreConversation(store, original, stop);
    expect(stop).toHaveBeenCalledOnce(); expect(restored?.generation).toBe(1); expect(restored?.history).toEqual([]);
    expect(await appendCompletedPair(store, original, 'late', { role: 'assistant', content: 'late' }, true)).toBeUndefined();
    expect(await store.saveConversation(reviseConversation(original, { currentInput: 'old' }), restored!.revisionId)).toBe(false);
  });
  it('saves a manually chosen role, pair, deduplication and next teaching round in one CAS', async () => {
    const store = workspace(); const original = newConversation('draft-atomic-round'); original.currentInput = 'first';
    await store.saveConversation(original, null);
    const save = vi.spyOn(store, 'saveConversation').mockResolvedValueOnce(false);
    const options = { role: 'assistant' as const, next: { teachingRound: 2, currentInput: 'next input' } };
    expect(await appendCompletedPair(store, original, 'round-one', { role: 'assistant', content: 'reply' }, true, options)).toBeUndefined();
    expect(save).toHaveBeenCalledOnce(); expect(await store.conversation(original.draftId)).toEqual(original);
    const saved = await appendCompletedPair(store, original, 'round-one', { role: 'assistant', content: 'reply' }, true, options);
    expect(saved).toMatchObject({ teachingRound: 2, currentInput: 'next input', sourceRunIds: ['round-one'], history: [{ role: 'assistant', content: 'first' }, { role: 'assistant', content: 'reply' }] });
    expect(await store.conversation(original.draftId)).toEqual(saved);
    expect(await appendCompletedPair(store, original, 'round-one', { role: 'assistant', content: 'reply' }, true, options)).toBeUndefined();
  });
  it('coalesces around 500ms and keeps edits that arrive while a transaction is saving', async () => {
    vi.useFakeTimers();
    const draft = structuredClone(fixtureDraft); let release: (draft: Draft) => void = () => undefined;
    const saveDraft = vi.fn((value: Draft, expected: number) => new Promise<{ status: 'saved'; draft: Draft }>(resolve => { release = next => resolve({ status: 'saved', draft: { ...next, revision: expected + 1 } }); }));
    const statuses: string[] = [];
    const store = workspace(); const saver = new DraftAutosave({ ...store, openDraft: store.openDraft.bind(store), applyCompletion: store.applyCompletion.bind(store), appendEvents: store.appendEvents.bind(store), saveDraft }, draft, state => statuses.push(state.status), () => undefined);
    saver.edit(draft); await vi.advanceTimersByTimeAsync(499); expect(saveDraft).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1); expect(saveDraft).toHaveBeenCalledTimes(1);
    const later = { ...draft, editorState: { ...draft.editorState, view: 'steps' } }; saver.edit(later); release(draft);
    await vi.advanceTimersByTimeAsync(0); expect(saveDraft).toHaveBeenCalledTimes(2); expect(saveDraft.mock.calls[1]?.[1]).toBe(1);
    release(later); await saver.flush(); expect(statuses.at(-1)).toBe('saved'); saver.dispose();
  });
});
