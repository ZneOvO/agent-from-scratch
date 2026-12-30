// @vitest-environment jsdom
// 每一段剧情从头放到尾：台词一句不少、先后不变，一页不会长到要滚动。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryDialog } from '../src/story';
import { employeeFor } from '../src/story/employees';
import { SCENE_KEYS, sceneFor } from '../src/story/lines';
import type { SceneKey, Step } from '../src/story/lines';
import { pagesOf } from '../src/story/pages';

const LEVELS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
const employee = employeeFor({ id: 'whale', name: '' });
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  localStorage.setItem('agent-learning-staff', JSON.stringify({ id: 'whale', name: '' }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

/** 关卡文件里写的台词，回话选第 `choice` 个。 */
const written = (steps: readonly Step[], choice: number) => steps.flatMap(step => {
  if (step.kind === 'say') return [step.text];
  if (step.kind === 'letter') return [...step.lines, `—— ${step.signature}`];
  return [...step.options.map(option => option.text), `站长：${step.options[choice]!.text}`, step.options[choice]!.reply];
});
/** 这一页上看得见的台词，从上到下。 */
const shown = () => [...document.querySelectorAll('.story-letter > *, .story-answer, .story-text, .story-options button')].map(item => item.textContent);

/**
 * 量不了真的画面，照样式估一页有多高：正文 16px，一行约 25 个字；信 14px，一行约 26 个字。改了 story.css 里的字号或间距，这里跟着改。
 * 只为了拦住“一页越写越长”，不是精确的数。
 */
function height(page: ReturnType<typeof pagesOf>[number]): number {
  const rows = (text: string, width: number) => Math.ceil([...text].length / width);
  const reply = page.asked ? Math.max(...page.asked.options.map(option => rows(option.reply, 25))) : 0;
  const says = page.lines.flatMap(line => line.kind === 'say' ? [rows(line.text, 25)] : []), letters = page.lines.flatMap(line => line.kind === 'letter' ? [line] : []);
  const spoken = [...(reply ? [reply] : []), ...says];
  const body = (page.asked ? 47 : 0) + (spoken.length ? 31 + spoken.reduce((sum, count) => sum + count * 27.2 + 8, 0) : 0)
    + letters.reduce((sum, letter) => sum + 62 + 27 + letter.lines.reduce((total, text) => total + rows(text, 26) * 26.6, 0), 0) + (page.ask ? 47 + page.ask.options.length * 52 : 0);
  // 标题行约 84，按钮行最多 77，正文上下留白 28，人物连留白高 240。
  return 2 + 84 + 77 + 28 + Math.max(240, body);
}

describe.each(SCENE_KEYS)('%s', (key: SceneKey) => {
  const scene = sceneFor(key, employee), choices = scene.steps.some(step => step.kind === 'choose') ? [0, 1] : [0];
  it.each(choices)('一路点下去，台词一句不少，先后不变（回话选第 %i 个）', choice => {
    const onClose = vi.fn(); render(<StoryDialog scene={key} onClose={onClose} />);
    const read = shown(); let pages = 1;
    for (let options = document.querySelectorAll<HTMLElement>('.story-options button'); options.length; options = document.querySelectorAll('.story-options button')) {
      // 选完才能往下：有选项的页上没有别的往下走的按钮。
      expect(document.querySelector('footer .primary')).toBeNull();
      fireEvent.click(options[choice]!); pages++; read.push(...shown());
    }
    expect(read).toEqual(written(scene.steps, choice)); expect(pages).toBe(pagesOf(scene.steps).length);
    expect(onClose).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: scene.done })); expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('最多两页，每页在 768 高的窗口里不用滚动', () => {
    const pages = pagesOf(scene.steps);
    expect(pages.length).toBeLessThanOrEqual(2);
    // 弹窗最高 85vh。
    for (const page of pages) expect(height(page)).toBeLessThan(768 * .85);
  });
});

it('有回话的分两页，没有回话的一页', () => {
  const count = (key: string) => pagesOf(sceneFor(key as SceneKey, employee).steps).length;
  expect(LEVELS.map(level => count(`level-${level}/opening`))).toEqual([1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]);
  expect(LEVELS.map(level => count(`level-${level}/closing`))).toEqual(LEVELS.map(() => 1)); expect(count('employee/intro')).toBe(1);
});
it('收尾最后的按钮不叫“收好信”：引导里刚点过一次', () => {
  expect(LEVELS.map(level => sceneFor(`level-${level}/closing` as SceneKey, employee).done)).toEqual([...LEVELS.slice(0, 10).map(() => '收工'), '毕业']);
});
it('连着问两回，就翻两次页；问完没有别的话，末尾一页只放回话', () => {
  const ask = (text: string) => ({ kind: 'choose', options: [{ text, reply: `${text}的回话` }] }) as const, say = (text: string) => ({ kind: 'say', text }) as const;
  expect(pagesOf([say('一'), ask('甲'), say('二'), say('三'), ask('乙')])).toEqual([
    { lines: [say('一')], ask: ask('甲') }, { asked: ask('甲'), lines: [say('二'), say('三')], ask: ask('乙') }, { asked: ask('乙'), lines: [] },
  ]);
});
