// @vitest-environment jsdom
// 新建会话、改名的窗口（第八轮走查第 3 条）：打开就停在名字框里，按回车等于“确定”；用输入法选字按的回车不算。第五到第十一关共用。
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { at, open } from './session-open';

const field = (title: string) => within(screen.getByRole('dialog', { name: title })).getByLabelText('会话名称') as HTMLInputElement;
const names = (page: Awaited<ReturnType<typeof open>>['page']) => page.control.getSnapshot().sessions.map(session => session.name);
const enter = (input: HTMLElement, init: object = {}) => act(async () => { fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, ...init }); });

it('新建会话：一打开就停在名字框里；选字的回车不算，空着的不算；按回车就建好、关窗，连按两下也只建一个', async () => {
  const { page } = await open(at(2), 2); fireEvent.click(screen.getByRole('button', { name: '新建会话' })); const input = field('新建会话'); expect(document.activeElement).toBe(input);
  await enter(input); expect(names(page)).toHaveLength(2); expect(screen.getByRole('dialog', { name: '新建会话' })).toBeTruthy();
  fireEvent.change(input, { target: { value: 'zhou' } }); await enter(input, { isComposing: true }); await enter(input, { keyCode: 229 }); await enter(input, { repeat: true }); expect(names(page)).toHaveLength(2); expect(screen.getByRole('dialog', { name: '新建会话' })).toBeTruthy();
  fireEvent.change(input, { target: { value: '周老师' } }); await act(async () => { fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 }); fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 }); });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '新建会话' })).toBeNull()); expect(names(page).filter(name => name === '周老师')).toHaveLength(1); expect(names(page)).toHaveLength(3);
}, 20_000);

it('改名：一样停在名字框里，按回车就改好、关窗；选字的回车不算', async () => {
  const { page } = await open(at(2), 2); fireEvent.click(screen.getByRole('button', { name: '改名' })); const input = field('会话改名'); expect(document.activeElement).toBe(input); expect(input.value).toBe('A');
  fireEvent.change(input, { target: { value: '周老师的' } }); await enter(input, { isComposing: true }); expect(names(page)).toContain('A'); await enter(input);
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '会话改名' })).toBeNull()); expect(names(page)).toContain('周老师的'); expect(names(page)).not.toContain('A');
}, 20_000);
