// 从上一关的完成页不刷新走进下一关，页面测试共用：前一关一路点“帮我做这一步”，评测自己点；还有自己新建会话跑一次。
// 接在 modules-walk 后面用。前一关的步骤怎么改都不管，任务叫什么名字也不写死。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import type { Draft } from '@agent-learning/contracts';
import { press } from './demo-walk';
import { announce, find, help, through } from './modules-walk';

const LEVELS = ['第一关', '第二关', '第三关', '第四关', '第五关', '第六关', '第七关', '第八关', '第九关', '第十关', '第十一关'];
const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
export const wiring = async () => { tab(/^接线/); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };
/** 做完了的任务，点“下一个任务”，直到最后一个任务里要评测的那一步。 */
async function toDelivery() {
  for (let tasks = 0; tasks < 8; tasks++) {
    await through('选择作品并评测'); if (announce().includes('选择作品并评测')) return;
    const next = await screen.findAllByRole('button', { name: /^下一个任务：/ }); await press(next[0]!.textContent!); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 });
  }
  throw Error(`没走到评测：${announce()}`);
}
/** 剧情开着就点掉，没有就算了。开着的时候，完成页不出来。 */
const skipStory = () => { const button = document.querySelector('dialog.story-dialog[open]') && screen.queryAllByRole('button', { name: /^(跳过|收工)$/ })[0]; if (button) fireEvent.click(button); };
/** 走完眼前这一关，从完成页点“进入第几关”。leave 是通关以后、点进去以前要备好的事。 */
export async function passInto(next: string, leave?: () => Promise<unknown>) {
  await waitFor(() => expect(announce()).not.toBe(''), { timeout: 60_000 }); skipStory(); await toDelivery();
  await press('帮我做这一步'); fireEvent.click(await within(await screen.findByRole('dialog', { name: '选择作品并评测' })).findByRole('button', { name: '开始评测' }));
  await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 30_000 }); await help(/收好信|收工/.exec(await waitFor(() => { const said = /收好信|收工/.exec(announce())?.[0]; expect(said).toBeTruthy(); return said!; }))![0]);
  // 先放收尾的剧情，点掉了才出完成页。正在存的时候整页都点不动：等目录里下一关点得动了再点。
  const over = await waitFor(() => { skipStory(); return screen.getByRole('dialog', { name: '这一关通关了' }); }), at = LEVELS.indexOf(next); await waitFor(() => expect(document.querySelectorAll<HTMLButtonElement>('.course-level')[at]!.disabled).toBe(false));
  await leave?.(); fireEvent.click(within(over).getByRole('button', { name: `进入${next}` })); await screen.findByRole('region', { name: `${next}工作区` }, { timeout: 30_000 }); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); skipStory();
}
/** 浏览器里存着的这一关的草稿。change 改过的存回去。 */
export async function savedDraft(levelId: string, change?: (draft: Draft) => void): Promise<Draft> {
  const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  for (const { name } of await indexedDB.databases()) {
    const db = await done(indexedDB.open(name!));
    try {
      if (!db.objectStoreNames.contains('drafts')) continue;
      const found = (await done(db.transaction('drafts').objectStore('drafts').getAll()) as Draft[]).find(draft => draft.levelId === levelId && draft.editorState.fieldValues.sessionCanvas);
      if (!found) continue;
      if (change) { change(found); await done(db.transaction('drafts', 'readwrite').objectStore('drafts').put(found)); }
      return found;
    } finally { db.close(); }
  }
  throw Error(`没有存着 ${levelId} 的画布`);
}
/** 把存着的那份画布换成没收过模块的旧样子。 */
export const uncollect = (levelId: string) => savedDraft(levelId, draft => { (draft.editorState.fieldValues.sessionCanvas as { groups?: unknown[] }).groups = []; });
/** 自己新建一个会话，点“示例文字”，点“开始运行”。跑完没有，看引导换没换到下一步。 */
export async function runSample(name: string) {
  tab(/^会话/); await press('新建会话'); const dialog = await screen.findByRole('dialog', { name: '新建会话' });
  fireEvent.change(within(dialog).getByLabelText('会话名称'), { target: { value: name } }); fireEvent.click(within(dialog).getByRole('button', { name: '确定' })); await waitFor(() => expect(find('.session-talk-head h3')?.textContent).toBe(name));
  await press('示例文字：当前任务'); await press('开始运行');
}
