// @vitest-environment jsdom
// 浏览器里还存着以前随便合的组：第三关、第五关整页打开都不白屏，旧的组丢掉，里面几张卡照样在画布上，不弹说明（modules-tasks.md 第六节）。
import { screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { savedDraft, wiring } from './level-onward';
import { find, open, refresh, shown } from './modules-walk';

const old = (nodeIds: string[], id = 'group-1', collapsed = true) => ({ id, name: '叠好的消息', nodeIds, collapsed, opened: true });
/** 前四关的草稿存在另一个库里，按“工作区/关”取。换掉画布上存着的组。 */
async function rewrite(level: string, groups: unknown[]) {
  const done = <T,>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  for (const { name } of await indexedDB.databases()) {
    const db = await done(indexedDB.open(name!));
    try {
      if (!db.objectStoreNames.contains('drafts') || db.transaction('drafts').objectStore('drafts').keyPath !== null) continue;
      const key = (await done(db.transaction('drafts').objectStore('drafts').getAllKeys())).find(item => new RegExp(`/${level}(@|$)`).test(String(item))); if (key === undefined) continue;
      const draft = await done(db.transaction('drafts').objectStore('drafts').get(key)) as { editorState: { groups?: unknown[] } }, before = draft.editorState.groups ?? [];
      draft.editorState.groups = groups; await done(db.transaction('drafts', 'readwrite').objectStore('drafts').put(draft, key)); return before;
    } finally { db.close(); }
  }
  throw Error(`没有存着 ${level} 的画布`);
}
const noNotice = () => { expect(document.querySelector('dialog[open]')).toBeNull(); expect(document.body.textContent).not.toMatch(/叠好的消息|以前的组/); };

it('第三关：旧的组丢掉，里面四张都在画布上', async () => {
  open('call-tools'); await waitFor(() => expect(shown()).toContain('module-context')); const four = ['current', 'past', 'system', 'compose'];
  expect(await rewrite('call-tools', [old(four)])).toMatchObject([{ module: 'context' }]); await refresh();
  await waitFor(() => expect(shown()).toEqual(expect.arrayContaining(four))); expect(shown().filter(id => /^(group:|module-)/.test(id))).toEqual([]); expect(find('.canvas-module-card')).toBeNull(); noNotice();
}, 60_000);
it('第五关：旧的组丢掉，收着的模块还在', async () => {
  open('session-control'); await screen.findByRole('region', { name: '第五关工作区' }); await wiring(); expect(shown()).toEqual(expect.arrayContaining(['module-context', 'module-tools']));
  await savedDraft('session-control', draft => { const canvas = draft.editorState.fieldValues.sessionCanvas as { groups: { module?: string }[] }; canvas.groups = [...canvas.groups.filter(item => item.module === 'tools'), old(['call', 'history']), old(['system', 'compose'], 'group-2', false)]; });
  await refresh(); await screen.findByRole('region', { name: '第五关工作区' }); await wiring();
  expect(shown()).toEqual(expect.arrayContaining(['module-tools', 'call', 'history', 'system', 'compose', 'current', 'past'])); expect(shown().filter(id => /^(group:|module-)/.test(id))).toEqual(['module-tools']); noNotice();
}, 60_000);
