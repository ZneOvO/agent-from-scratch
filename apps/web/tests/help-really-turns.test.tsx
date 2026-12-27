// @vitest-environment jsdom
// 演示里“帮我做这一步”真的翻给他看，不光打勾（第九轮走查第五节）：第六关任务 1、第七关任务 2 的“翻看”，右边“上下文”那一栏真的一次一次翻。
// 回复是演示里预设好的，别的和学习者看到的一样。自己翻的照旧，见 level-07-modules.test.tsx。
import { fireEvent, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { all, announce, find, open, through } from './modules-walk';
import { press } from './demo-walk';

/** 现在翻到哪一次，有没有这一行。 */
const at = (part: string) => `${find('.context-position')?.textContent ?? '没开着'}｜${all(`.context-parts details[data-part="${part}"]`).length ? '有' : '没有'}`;
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: '帮我做这一步' }), help = async () => { await waitFor(() => expect(button().disabled).toBe(false)); fireEvent.click(button()); };
const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name })), wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** 从现在起，一直记到引导换了一句：翻到过哪几次、各停了多久。翻的时候按钮灰着。 */
async function turned(part: string, said: string) {
  const seen: { at: string; from: number }[] = [];
  await waitFor(() => { if (!announce().includes(said)) return; const now = at(part); if (seen.at(-1)?.at !== now) seen.push({ at: now, from: Date.now() }); expect(button().disabled).toBe(true); throw Error(`还在“${said}”`); }, { timeout: 12_000, interval: 20 });
  const end = Date.now(); return { seen: seen.map(item => item.at), stayed: seen.map((item, index) => (seen[index + 1]?.from ?? end) - item.from) };
}
const steady = (stayed: readonly number[]) => { for (const ms of stayed) { expect(ms).toBeGreaterThan(900); expect(ms).toBeLessThan(2500); } };

it('第六关任务 1“翻看”：从“现在”往前翻一次，停在没读资料的那次，“工具结果”还在；看得清了才打勾。中途换了页就停下，不打勾', async () => {
  open('context-management'); await waitFor(() => expect(announce()).toContain('任务 1 ·'), { timeout: 30_000 }); await through('翻看'); await waitFor(() => expect(at('toolResult')).toBe('现在：下次运行会带上这些，还没算新任务｜有'));
  await help(); await waitFor(() => expect(at('toolResult')).toContain('第 2 次运行')); expect(button().disabled).toBe(true); tab(/^接线/); await wait(1600); tab(/^会话/); await wait(1600); expect(announce()).toContain('翻看'); expect(at('toolResult')).toContain('现在');
  await help(); const { seen, stayed } = await turned('toolResult', '翻看'); expect(seen).toEqual(['第 2 次运行，第 1 次调用，共 1 次｜有']); steady(stayed);
  expect(announce()).toContain('任务 1 完成'); expect(document.body.textContent).toContain('资料没再读，照样又递了一遍。'); expect(at('toolResult')).toBe(seen[0]);
}, 120_000);

it('第七关任务 2“找正文从哪一次进来”：先翻到没有“Skill 正文”的头一次，再往后，翻到正文进来的那次停下，才打勾', async () => {
  open('skills-resources'); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
  await press('下一个任务：只念目录'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了')); await through(); await press('下一个任务：要正文'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了')); await through('翻到头一次'); expect(at('skillBody')).toContain('｜有');
  await help(); const { seen, stayed } = await turned('skillBody', '翻到头一次'); // 任务 1 在这个会话里跑过一次，只有目录；读手册是第 2 次运行。
  expect(seen).toEqual(['第 1 次运行，第 1 次调用，共 1 次｜没有', '第 2 次运行，第 1 次调用，共 3 次｜没有', '第 2 次运行，第 2 次调用，共 3 次｜有']); steady(stayed);
  expect(announce()).toContain('和导入那次比一比'); expect(at('skillBody')).toBe(seen[2]);
}, 180_000);
