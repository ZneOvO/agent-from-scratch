// @vitest-environment jsdom
// 第十一关以前是老接线页：浏览器里存着那时候的草稿（没有画布，另存着随便合的组），或者画布那一栏里混着旧的组、坏掉的，都打得开，不白屏，不弹说明，能接着往下走。
import { IDBFactory } from 'fake-indexeddb';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { JsonObject } from '@agent-learning/contracts';
import { press } from './demo-walk';
import { savedDraft, wiring } from './level-onward';
import { announce, open, page, refresh, shown } from './modules-walk';

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); });
const old = { id: 'group-1', name: '我的一组', nodeIds: ['call', 'said'], collapsed: true }, broken = { id: 'group-2', name: '叠好的消息', nodeIds: ['system', 'compose'], collapsed: false, opened: true };
/** 老接线页存下的那一栏：排列、选中的口、合的组。 */
const sessionWiring = { order: ['call', 'said'], selected: { nodeId: 'call', kind: 'output', port: 'text' }, replace: true, showData: true, groups: [old, broken] };
const ready = async (first = false) => { await screen.findByRole('region', { name: '第十一关工作区' }, { timeout: 60_000 }); if (first) fireEvent.click(within(await screen.findByRole('dialog', { name: /驿站周年庆/ })).getByRole('button', { name: '跳过' })); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await waitFor(() => expect(within(page()).getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false)); };

it.each<[string, (fields: JsonObject) => JsonObject, number]>([
  // 没存过画布：二十八张都摊着，能接着用。
  ['老接线页存的草稿，没有画布', ({ sessionCanvas: _canvas, carriedSteps: _steps, carriedWires: _wires, ...fields }) => ({ ...fields, sessionWiring }), 28],
  ['画布里混着旧的组：组丢掉，收着的模块还在', fields => ({ ...fields, sessionWiring, sessionCanvas: { ...fields.sessionCanvas as JsonObject, groups: [old, ...(fields.sessionCanvas as { groups: JsonObject[] }).groups] } }), 11],
  ['存着的画布坏了', fields => ({ ...fields, sessionWiring: { version: 1 }, sessionCanvas: { broken: true } }), 28],
])('%s：打得开，卡一张不少，引导往下走', async (_name, change, count) => {
  open('integrated'); await ready(true); await waitFor(async () => expect(await savedDraft('integrated')).toBeTruthy());
  await savedDraft('integrated', draft => { draft.editorState.fieldValues = change(draft.editorState.fieldValues); }); await refresh(); await ready();
  await wiring(); expect(shown()).toHaveLength(count); expect(shown()).toContain('call'); expect(shown().some(id => id.startsWith('group'))).toBe(false);
  expect(document.querySelector('dialog[open]')).toBeNull(); expect(document.body.textContent).not.toMatch(/我的一组|叠好的消息|以前的组/);
  const said = announce(); await press('去题目'); await waitFor(() => expect(within(page()).getByText(/本站、老街站两份是练习题/)).toBeTruthy()); expect(said).toContain('看看本站这份题');
}, 60_000);
