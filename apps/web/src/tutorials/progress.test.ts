import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { fixtureTutorial as tutorial } from './harness/fixture';
import { defineTutorial, assertTutorialLocation } from './schema';
import { canCompleteIntro, completeIntro, initialTutorialProgress, markIntroPageVisible, navigateIntro, tutorialScopeKey, validateTutorialProgress } from './progress';
import type { TutorialProgress, TutorialScope } from './progress';
import { IndexedDBTutorialBackend, TutorialProgressStore } from './progress-store';
import { productionTutorials } from './catalog';

const scope: TutorialScope = { workspaceId: 'isolated-n02', origin: 'fixture', levelId: tutorial.levelId, introRevision: 1 };
function allSeen(): TutorialProgress {
  let progress = initialTutorialProgress(tutorial);
  for (const page of tutorial.intro) {
    if (page.id !== progress.currentPageId) progress = navigateIntro(tutorial, progress, page.id, 'step');
    progress = markIntroPageVisible(tutorial, progress, page.id);
  }
  return progress;
}
describe('intro state boundaries', () => {
  // 样例教学放在最前面：正式目录哪天空了，这个用例也照样有东西可测。
  it.each([tutorial, ...productionTutorials])('requires every actual revision-2 page and explicit Start in $levelId', current => {
    let progress = initialTutorialProgress(current);
    for (const [index, page] of current.intro.entries()) {
      if (index) progress = navigateIntro(current, progress, page.id, 'step');
      expect(canCompleteIntro(current, progress)).toBe(false);
      progress = markIntroPageVisible(current, progress, page.id);
      expect(progress.completedAt).toBeNull();
      expect(canCompleteIntro(current, progress)).toBe(index === current.intro.length - 1);
    }
    expect(completeIntro(current, progress).completedAt).not.toBeNull();
  });
  it('does not count initialization or navigation as displayed; refuses unread dots and rapid-forward skipping', () => {
    const initial = initialTutorialProgress(tutorial), second = tutorial.intro[1]!.id, last = tutorial.intro[2]!.id;
    expect(initial.visitedPageIds).toEqual([]);
    expect(navigateIntro(tutorial, initial, last, 'jump')).toBe(initial);
    expect(navigateIntro(tutorial, initial, second, 'step')).toBe(initial);
    const seen = markIntroPageVisible(tutorial, initial, initial.currentPageId);
    expect(navigateIntro(tutorial, seen, second, 'jump')).toBe(seen);
    const next = navigateIntro(tutorial, seen, second, 'step');
    expect(next.visitedPageIds).toEqual([initial.currentPageId]);
    expect(navigateIntro(tutorial, next, last, 'step')).toBe(next);
    expect(markIntroPageVisible(tutorial, next, last)).toBe(next);
    expect(completeIntro(tutorial, next)).toBe(next);
  });
  it('all displayed pages still require explicit completion on the last page, with optional review afterwards', () => {
    const seen = allSeen(); expect(seen.completedAt).toBeNull(); expect(canCompleteIntro(tutorial, seen)).toBe(true);
    const back = navigateIntro(tutorial, seen, tutorial.intro[0]!.id, 'jump'); expect(completeIntro(tutorial, back)).toBe(back);
    const complete = completeIntro(tutorial, seen, new Date('2026-11-01T00:00:00.000Z'));
    expect(complete.completedAt).toBe('2026-11-01T00:00:00.000Z');
    expect(navigateIntro(tutorial, complete, tutorial.intro[0]!.id, 'jump').completedAt).toBe(complete.completedAt);
  });
  it('rejects unknown pages, non-prefix visits, invented completion and stale topic references', () => {
    const initial = initialTutorialProgress(tutorial);
    for (const bad of [
      { ...initial, currentPageId: 'missing' }, { ...initial, visitedPageIds: [tutorial.intro[2]!.id] },
      { ...initial, completedAt: new Date().toISOString() }, { ...initial, topicPageIds: { tools: 'messages-flow' } },
    ]) expect(() => validateTutorialProgress(tutorial, bad)).toThrow();
    expect(() => assertTutorialLocation(tutorial, { mode: 'more', topicId: 'tools', pageId: 'messages-flow' })).toThrow();
  });
  it('requires local media and unique IDs, including concrete fallback and ordered topics', () => {
    const missing = structuredClone(tutorial); Reflect.deleteProperty(missing.intro[0]!, 'media'); expect(() => defineTutorial(missing)).toThrow();
    const duplicate = structuredClone(tutorial); duplicate.topics[0]!.slides[0]!.id = duplicate.intro[0]!.id; expect(() => defineTutorial(duplicate)).toThrow();
    const remote = structuredClone(tutorial); remote.intro[1]!.media = { ...remote.intro[1]!.media, kind: 'video', src: 'https://external.invalid/demo.webm', poster: '/poster.svg', mimeType: 'video/webm' }; expect(() => defineTutorial(remote)).toThrow();
    expect(tutorial.topics.map(topic => topic.id)).toEqual(['messages', 'tools', 'sessions']);
  });
});
describe('independent progress persistence', () => {
  it('keeps completion and independent topic positions through an actual IndexedDB close/reopen', async () => {
    const name = `n02-restart-${crypto.randomUUID()}`, backend = new IndexedDBTutorialBackend(name), store = new TutorialProgressStore(backend);
    await store.load(scope, tutorial);
    const complete = { ...completeIntro(tutorial, allSeen()), topicPageIds: { messages: 'messages-source', tools: 'tools-request' } };
    expect((await store.save(scope, tutorial, complete)).persistence).toBe('saved'); expect((await store.flush()).ok).toBe(true); await backend.close();
    const reopened = new IndexedDBTutorialBackend(name), other = new TutorialProgressStore(reopened);
    expect((await other.load(scope, tutorial)).progress).toEqual(complete); await reopened.close();
  });
  it('separates workspace/origin/level/revision but contentVersion corrections do not demand rereading', async () => {
    const backend = new IndexedDBTutorialBackend(`n02-scope-${crypto.randomUUID()}`), store = new TutorialProgressStore(backend);
    const complete = completeIntro(tutorial, allSeen()); await store.save(scope, tutorial, complete);
    for (const [changedScope, changedTutorial] of [
      [{ ...scope, workspaceId: 'different' }, tutorial], [{ ...scope, origin: 'real' }, tutorial],
      [{ ...scope, introRevision: 2 }, { ...tutorial, introRevision: 2 }], [{ ...scope, levelId: 'another-level' }, { ...tutorial, levelId: 'another-level' }],
    ] as const) expect((await store.load(changedScope, changedTutorial)).progress.completedAt).toBeNull();
    const restarted = new TutorialProgressStore(backend); expect((await restarted.load(scope, { ...tutorial, contentVersion: '1.0.2' })).progress.completedAt).toBe(complete.completedAt);
    expect(tutorialScopeKey({ ...scope, workspaceId: 'a:b', origin: 'c' })).not.toBe(tutorialScopeKey({ ...scope, workspaceId: 'a', origin: 'b:c' })); await backend.close();
  });
  it('never promotes old course visit/score records into completion', async () => {
    const store = new TutorialProgressStore({ read: async () => ({ visited: true, passed: true, seenCompletion: true }), write: async () => {} });
    const loaded = await store.load(scope, tutorial); expect(loaded.progress).toEqual(initialTutorialProgress(tutorial)); expect(loaded.persistence).toBe('error');
  });
  it('preserves session completion on write failure, reports flush failure, and genuinely retries', async () => {
    let failing = true; const writes: TutorialProgress[] = [];
    const store = new TutorialProgressStore({ read: async () => undefined, write: async (_key, progress) => { if (failing) throw new Error('quota'); writes.push(progress); } });
    await store.load(scope, tutorial); const complete = completeIntro(tutorial, allSeen()), pending = store.save(scope, tutorial, complete);
    expect(store.getSnapshot(scope)?.progress.completedAt).toBe(complete.completedAt); // synchronous before durability
    expect((await pending).persistence).toBe('error'); const flush = await store.flush(); expect(flush.ok).toBe(false); expect(flush.failures).toHaveLength(1);
    expect(store.getSnapshot(scope)?.progress).toEqual(complete); expect(store.getSnapshot(scope)?.message).toContain('未保存');
    failing = false; expect((await store.retry(scope)).persistence).toBe('saved'); expect(writes.at(-1)).toEqual(complete); expect((await store.flush()).ok).toBe(true);
  });
  it('a read that resolves late cannot erase a newer session completion', async () => {
    let resolveRead!: (value: unknown) => void;
    const store = new TutorialProgressStore({ read: () => new Promise(resolve => { resolveRead = resolve; }), write: async () => {} });
    const loading = store.load(scope, tutorial), complete = completeIntro(tutorial, allSeen()); await store.save(scope, tutorial, complete);
    resolveRead(initialTutorialProgress(tutorial)); expect((await loading).progress).toEqual(complete);
  });
  it('serializes in-flight writes and flushes the latest session state', async () => {
    let release!: () => void; const writes: TutorialProgress[] = [];
    const store = new TutorialProgressStore({ read: async () => undefined, write: async (_key, progress) => { writes.push(progress); if (writes.length === 1) await new Promise<void>(resolve => { release = resolve; }); } });
    await store.load(scope, tutorial);
    const first = store.save(scope, tutorial, initialTutorialProgress(tutorial));
    const complete = completeIntro(tutorial, allSeen()), second = store.save(scope, tutorial, complete); release(); await Promise.all([first, second]);
    expect(writes).toHaveLength(2); expect(writes.at(-1)).toEqual(complete); expect((await store.flush()).ok).toBe(true);
  });
  it('scope mismatches are errors before touching persistence', async () => {
    let writes = 0; const store = new TutorialProgressStore({ read: async () => undefined, write: async () => { writes++; } });
    await expect(store.load({ ...scope, introRevision: 99 }, tutorial)).rejects.toThrow('scope');
    expect(() => store.save({ ...scope, levelId: 'wrong' }, tutorial, initialTutorialProgress(tutorial))).toThrow('scope'); expect(writes).toBe(0);
  });
});
