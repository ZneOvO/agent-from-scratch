// @vitest-environment jsdom
// “重走这一关”在页面上怎么点：先问一句，点了才清；画布关、会话关各走一段再重走。用演示的回放，不调用真模型。清掉哪几样见 restart-level.test.ts。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { all, announce, find, open, refresh, step, through } from './modules-walk';
import { COACH_SEEN_KEY } from '../src/ui/coach-tour';
import { press } from './demo-walk';

const bar = () => screen.getByRole<HTMLButtonElement>('button', { name: '重走这一关' });
const ask = async () => { await waitFor(() => expect(bar().disabled).toBe(false)); fireEvent.click(bar()); return screen.findByRole('dialog', { name: '重走这一关？' }); };
const restart = async () => { fireEvent.click(within(await ask()).getByRole('button', { name: '从头开始' })); await waitFor(() => expect(screen.queryByRole('dialog', { name: '重走这一关？' })).toBeNull()); };
/** 重走以后开场会再放一遍，点掉。 */
const opening = async (title: string) => { const story = await waitFor(() => { const found = document.querySelector<HTMLElement>('dialog.story-dialog[open]'); expect(found?.textContent).toContain(title); return found!; }); fireEvent.click(within(story).getByRole('button', { name: /^(跳过|去接线)$/ })); };
/** 这一关头一回讲的组件，会再介绍一遍。 */
const intros = () => { for (const dialog of document.querySelectorAll<HTMLElement>('dialog.intro-dialog[open]')) fireEvent.click(dialog.querySelector<HTMLElement>('footer .primary')!); };
const mark = (level: number) => document.querySelectorAll<HTMLElement>('.course-level')[level - 1]!.dataset.state;
const skipOver = () => { const story = document.querySelector<HTMLElement>('dialog.story-dialog[open]'), done = document.querySelector<HTMLElement>('dialog.task-done-dialog[open]'); if (story) fireEvent.click(within(story).getAllByRole('button', { name: /^(跳过|收工)$/ })[0]!); else if (done) fireEvent.click(within(done).getByRole('button', { name: '先留在这里看看' })); };

it('第二关通关以后重走：先问；点“先不了”什么都不动；点了从头开始，画布和进度回到开头，已通关的标记留着，刷新也一样；以前通关不会替他打勾', async () => {
  const cards = () => JSON.parse(localStorage.getItem(COACH_SEEN_KEY)!) as string[];
  open('compose-messages'); localStorage.setItem(COACH_SEEN_KEY, JSON.stringify(['card-agent', 'card-json'])); await waitFor(() => expect(announce()).not.toBe(''));
  for (let task = 0; task < 6; task++) {
    await through(' 完成。'); await waitFor(() => { skipOver(); expect(document.querySelector('dialog.story-dialog[open], dialog.task-done-dialog[open]')).toBeNull(); });
    const next = await waitFor(() => { const found = screen.queryAllByRole('button', { name: /下一个任务/ })[0]; expect(found || find('.guide-rail')!.textContent!.includes('这一关通关了')).toBeTruthy(); return found; }); if (!next) break; await press(next.textContent!); await waitFor(() => expect(announce()).not.toContain(' 完成。'));
  }
  await waitFor(() => { skipOver(); expect(mark(2)).toBe('passed'); expect(find('.guide-rail')!.textContent).toContain('这一关通关了'); });
  const wires = () => all('.react-flow__edge').length, before = { cards: all('.canvas-node').length, wires: wires() };
  const dialog = await ask(); expect(dialog.textContent).toContain('“已通关”的标记，后面的关照样能进'); expect(dialog.textContent).toContain('上次通过的方案，在“运行结果”里能恢复');
  fireEvent.click(within(dialog).getByRole('button', { name: '先不了' })); expect(screen.queryByRole('dialog', { name: '重走这一关？' })).toBeNull(); expect({ cards: all('.canvas-node').length, wires: wires() }).toEqual(before); expect(find('.guide-rail')!.textContent).toContain('这一关通关了');

  await restart(); await opening('第二关'); await waitFor(() => { intros(); expect(announce()).toMatch(/第 1 \/ \d+ 步/); });
  // 这一关头一回讲的卡片走到那里会再放；前一关讲过的不会。
  expect(cards()).toContain('card-agent'); expect(cards()).not.toContain('card-json'); expect(announce()).toContain('导入'); expect(mark(2)).toBe('passed'); expect(mark(3)).not.toBe('locked'); expect(find('.guide-rail')!.textContent).not.toContain('这一关通关了'); expect(find('.canvas-results-toggle')!.dataset.state).toBe('idle');
  const said = announce(); await refresh(); await waitFor(() => expect(announce()).toBe(said)); expect(mark(2)).toBe('passed');
  // 走到最后一个任务，还是要自己跑过才算：以前的通关不算这一遍的。
  await through(' 完成。'); expect(announce()).toContain('导入 完成'); await press(screen.getAllByRole('button', { name: /^下一个任务：/ })[0]!.textContent!); await step('任务 1 · 第 1 /');
}, 180_000);

it('第八关走到一半重走：会话没了，记忆清空，回到第一个任务第一步，再走照样走得通', async () => {
  open('long-term-memory'); await waitFor(() => { skipOver(); expect(announce()).not.toBe(''); }); const first = announce(), tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
  await through(); await press(screen.getAllByRole('button', { name: /^下一个任务：/ })[0]!.textContent!); await step('任务 2'); await through();
  const names = () => all('.session-threads button').length, remembered = () => all('.memory-card').length;
  tab(/^会话/); await waitFor(() => expect(names()).toBeGreaterThan(0)); tab(/^记忆/); await waitFor(() => expect(remembered()).toBeGreaterThan(0));
  const dialog = await ask(); expect(dialog.textContent).toContain('记忆里记下的全部内容。后面几关用的是同一份'); expect(dialog.textContent).not.toContain('已通关'); fireEvent.click(within(dialog).getByRole('button', { name: '先不了' }));
  await restart(); await opening('第八关'); await waitFor(() => { intros(); expect(announce()).toBe(first); });
  tab(/^记忆/); await waitFor(() => expect(find('.memory-panel')).toBeTruthy()); await new Promise(resolve => setTimeout(resolve, 100)); expect(remembered()).toBe(0);
  tab(/^会话/); expect(names()).toBe(0); await through(); expect(announce()).toContain('任务 1 完成'); expect(names()).toBeGreaterThan(0);
}, 180_000);
