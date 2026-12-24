// @vitest-environment jsdom
// 矮一点的卡没有状态条：平时不写字，出了错要写得出来，和别的卡一个说法，卡片不变高。
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { teachingComponent } from '../../../../../packages/capabilities/src';
import { ComponentGraphic } from './ComponentGraphic';
import { nodeGeometry } from './geometry';

afterEach(cleanup);
const geometry = (kind: string) => { const component = teachingComponent(kind, '2.0.0')!; return nodeGeometry(component.ports, component.title, 0.8, kind); };
const words = (kind: string, props: { state?: 'idle' | 'running' | 'completed' | 'failed'; diagnostic?: boolean }) => { const view = render(<ComponentGraphic kind={kind} geometry={geometry(kind)} {...props} />), card = view.container.querySelector<HTMLElement>('.component-assembly')!, text = card.textContent!, size = card.style.height; cleanup(); return { text, size }; };

it('“更新本轮上下文”：平时只有名字；需检查、执行失败都写在名字下面，高度不变', () => {
  const kind = 'round.append', plain = words(kind, {}); expect(geometry(kind).slim).toBe(true); expect(plain.text).toBe('更新本轮上下文'); expect(words(kind, { state: 'completed' })).toEqual(plain); expect(words(kind, { state: 'running' })).toEqual(plain);
  expect(words(kind, { diagnostic: true })).toEqual({ text: '更新本轮上下文需检查 · 双击查看', size: plain.size }); expect(words(kind, { state: 'failed', diagnostic: true })).toEqual({ text: '更新本轮上下文执行失败 · 双击查看', size: plain.size });
});
it('别的卡照旧写在状态条上', () => {
  expect(words('tools.execute', { diagnostic: true }).text).toContain('需检查 · 双击查看'); expect(words('tools.execute', { state: 'failed', diagnostic: true }).text).toContain('执行失败 · 双击查看'); expect(words('tools.execute', {}).text).toContain('本轮未执行');
});
