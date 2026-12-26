// @vitest-environment jsdom
// 导入和“先跑一次”不给跳过（real-products-and-level-10-spec.md 第二节）：没跑成的不算，说清楚，再点一次能接着走；
// 浏览器里还存着“跳过了”的旧进度，打得开、不白屏，当没跑过。真的页面和存储，模型是假的或者演示的回放。
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { JsonObject } from '@agent-learning/contracts';
import { savedDraft } from './level-onward';
import { announce, find, open as openDemo, page, refresh } from './modules-walk';
import { at, failure, open } from './session-open';

const steps = () => [...document.querySelectorAll<HTMLElement>('.guide-steps > li')].map(item => `${item.dataset.state} ${item.querySelector('strong')!.textContent}`), hint = () => document.querySelector('.guide-steps li[aria-current=step] p')?.textContent ?? '';
const noSkip = () => expect([...document.querySelectorAll('.guide-rail button')].filter(button => button.textContent!.includes('跳过'))).toEqual([]);

it('第五关先跑的那次断在半路：不打勾，写清“没跑成，不算”；再跑一次成了，打上勾往下走', async () => {
  const { run, write, ended } = await open(at(2), 3, { steps: [{ status: 503 }, { text: '一份速查版' }] }, undefined, { fields: { sessionAdvanced: 2, sessionGuide: { task: 3, looked: [], finished: false }, trials: {} } });
  await waitFor(() => expect(steps()[0]).toBe('now 先在 A 上跑一次')); noSkip(); expect(hint()).not.toContain('没跑成');
  write('整理一份速查版'); await run(); await ended(1); await waitFor(() => expect(failure()).toContain('这次没跑完'));
  await waitFor(() => expect(hint()).toBe('刚才那次没跑成，不算。再用示例文字跑一次。')); expect(steps()[0]).toBe('now 先在 A 上跑一次');
  write('整理一份速查版'); await run(); await ended(2); await waitFor(() => expect(steps().slice(0, 2)).toEqual(['done 先在 A 上跑一次', 'now 看看她收到了什么']));
}, 30_000);

it('第五关的旧进度里存着“跳过了”，新组件也已经接上了：打得开，当没跑过；线早就接好了，跑这一次就做完了', async () => {
  const skipped = { skipped: true }, { run, write, ended } = await open(at(3), 3, {}, undefined, { fields: { sessionAdvanced: 3, sessionGuide: { task: 3, looked: ['requests'], skipped: ['trial'], finished: false }, trials: { save: skipped, load: skipped } } });
  await waitFor(() => expect(steps()[0]).toBe('now 先在 A 上跑一次')); expect(hint()).not.toContain('没跑成'); noSkip();
  write('整理一份速查版'); await run(); await ended(1); await waitFor(() => expect(steps()[0]).toBe('done 先在 A 上跑一次')); await waitFor(() => expect(document.querySelector('.guide-finished')).toBeTruthy());
}, 30_000);

/** 演示存着的前四关草稿，换掉里面记着的进度。 */
async function rewriteCanvas(level: string, change: (state: JsonObject) => JsonObject) {
  const done = <T,>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  for (const { name } of await indexedDB.databases()) {
    const db = await done(indexedDB.open(name!));
    try {
      if (!db.objectStoreNames.contains('drafts')) continue; const drafts = () => db.transaction('drafts', 'readwrite').objectStore('drafts');
      for (const key of await done(drafts().getAllKeys())) if (new RegExp(`/${level}(@|$)`).test(String(key))) { const draft = await done(drafts().get(key)); draft.teachingState = change(draft.teachingState); await done(drafts().put(draft, key)); return; }
    } finally { db.close(); }
  }
  throw Error(`没有存着 ${level} 的草稿`);
}
it('第二关的旧进度：导入跳过了、任务 3 先跑的那次也跳过了，打得开，不白屏，先跑的那步要重新跑', async () => {
  openDemo('compose-messages'); await waitFor(() => expect(announce()).toContain('点“运行”，听听她怎么介绍自己')); noSkip();
  const skipped = { skipped: true }; await rewriteCanvas('compose-messages', state => ({ ...state, guide: { task: 4, finished: false, seen: ['form'] }, trials: { badge: skipped, count: skipped, form: skipped } })); await refresh();
  // 画布还是刚进来的样子，前面几个任务的东西先补上；先跑的那一步没打勾。
  await waitFor(() => expect(announce()).toContain('任务 3')); expect(steps()).toContain('later 先点“运行”，看她自己写的登记单'); expect(find('.guide-steps li[aria-current=step] strong')!.textContent).toBeTruthy(); expect(document.querySelector('dialog[open]')).toBeNull();
}, 60_000);
it('第十一关的旧进度：彩排跳过了，判定也看过了，打得开，要真的彩排一次才往下走', async () => {
  openDemo('integrated'); await screen.findByRole('region', { name: '第十一关工作区' }, { timeout: 60_000 }); await waitFor(async () => expect(await savedDraft('integrated')).toBeTruthy());
  await savedDraft('integrated', draft => { draft.editorState.fieldValues = { ...draft.editorState.fieldValues, sessionGuide: { task: 1, looked: ['questions', 'verdict'], skipped: ['rehearse'], finished: false } }; }); await refresh();
  await screen.findByRole('region', { name: '第十一关工作区' }, { timeout: 60_000 }); const story = page().querySelector<HTMLElement>('dialog.story-dialog button'); if (story) fireEvent.click(story);
  await waitFor(() => expect(announce()).toContain('点“彩排”')); expect(steps()).toEqual(['done 到“题目”页看看本站这份题', 'now 点“彩排”', 'done 看看判了哪几条']); noSkip(); expect(document.querySelector('.guide-finished')).toBeNull();
}, 60_000);
