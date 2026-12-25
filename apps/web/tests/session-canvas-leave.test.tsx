// @vitest-environment jsdom
// 刚挪完一张卡，不等它存就换到别的关：下一关要照着带过去的那份草稿里，是新位置；一直没回来，刷新以后再回来，也是新位置。
// 从第五关的演示进去，用方向键挪，挪完当场点目录，中间不等。
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { CanvasEditorState } from '@agent-learning/contracts';
import { SESSION_CANVAS_FIELD } from '../src/editor/session-canvas';
import { IndexedWorkspace } from '../src/workspace/store';
import { announce, card, find, open, refresh } from './modules-walk';

const entry = (number: number) => document.querySelectorAll<HTMLButtonElement>('.course-level')[number - 1]!;
const opened = (number: number) => waitFor(() => expect(entry(number).getAttribute('aria-current')).toBe('step'));
const wiring = async () => { await screen.findAllByRole('tab', { name: /^接线/ }, { timeout: 20_000 }); fireEvent.click(screen.getAllByRole('tab', { name: /^接线/ })[0]!); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy(), { timeout: 20_000 }); };
const place = () => card('call').style.transform;

it('第五关刚挪完“LLM Call”就点第六关：照着带过去的是新位置；没回来就刷新，再回第五关，也是新位置', async () => {
  open('session-control'); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await wiring();
  // 刚打开时先把草稿理一遍，存完了再挪。
  await waitFor(() => expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false)); await waitFor(() => expect(entry(6).disabled).toBe(false));
  const before = place(); for (let times = 0; times < 5; times++) fireEvent.keyDown(card('call'), { key: 'ArrowDown' });
  const after = place(); expect(after).not.toBe(before);
  // 第六关第一次打开，先读第五关最新的那份草稿。
  const read = vi.spyOn(IndexedWorkspace.prototype, 'latestDraft'); fireEvent.click(entry(6)); await opened(6); await waitFor(() => expect(read.mock.calls.some(([level]) => level === 'session-control')).toBe(true));
  const carried = await read.mock.results[read.mock.calls.findIndex(([level]) => level === 'session-control')]!.value as Awaited<ReturnType<IndexedWorkspace['latestDraft']>>, at = (carried!.editorState.fieldValues[SESSION_CANVAS_FIELD] as unknown as CanvasEditorState | undefined)?.positions.call;
  expect(at && `translate(${at.x}px,${at.y}px)`).toBe(after);
  await refresh(); await waitFor(() => expect(entry(5)?.disabled).toBe(false), { timeout: 20_000 }); await act(async () => { fireEvent.click(entry(5)); }); await opened(5); await wiring(); expect(place()).toBe(after);
}, 120_000);
