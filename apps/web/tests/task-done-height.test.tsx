// 第四轮走查第 5 条：完成页固定住，一眼看全；长的字在自己的框里滚。
// 这里没有浏览器，高度是照样式表里的数算的：把每一页真的画出来，再按字数和行高加起来。算得偏高一点，不算动画和字体的细小差别。
// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ExecutionEvidence } from '@agent-learning/contracts';
import { FORWARDING, FORWARDING_CHAIN, RENEWAL_LETTER } from '../../../packages/levels/src/forwarding-chain';
import { greetedBy } from '../src/credentials/greeting';
import { GuestLetterText } from '../src/levels/canvas/GuestLetterText';
import type { GuideNote } from '../src/levels/canvas/guide';
import { StepNote } from '../src/levels/canvas/GuideRail';
import { guidedLevel } from '../src/levels/canvas/index';
import { followNote, referenceNote } from '../src/levels/canvas/level-04-notes';
import { LetterReply } from '../src/levels/canvas/LetterResults';
import { AgentProgress } from '../src/levels/guide/AgentMap';
import { stampLines, TaskDoneDialog } from '../src/levels/guide/TaskDone';
import { outputText } from '../src/levels/guide/trials';
import { levelEightGuide } from '../src/levels/session/level-08/tasks';
import { levelElevenGuide } from '../src/levels/session/level-11/tasks';
import { levelFiveGuide } from '../src/levels/session/level-05/tasks';
import { levelNineGuide } from '../src/levels/session/level-09/tasks';
import { levelSevenGuide } from '../src/levels/session/level-07/tasks';
import { levelSixGuide } from '../src/levels/session/level-06/tasks';
import { levelTenGuide } from '../src/levels/session/level-10/tasks';
import type { CanvasRunView } from '../src/workspace/canvas-api';

const css = (path: string) => readFileSync(`apps/web/src/${path}`, 'utf8');
beforeEach(() => { HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(cleanup);

// ---------- 几份最长的内容 ----------
const library = (material: { url: string }) => JSON.parse(readFileSync(`apps/web/public/webpage-library/notice-${/(\w+)(?:\.\w+)?$/.exec(material.url)![1]}.json`, 'utf8')) as { url: string; title: string; textContent: string };
const fetched = (saved: { url: string; title: string; textContent: string }, id = 'call-1') => ({ status: 'success', tool_call_id: id, callId: id, value: { requestedUrl: saved.url, finalUrl: saved.url, title: saved.title, textContent: saved.textContent } });
/** 三十六行的回信，每行都长得要折。 */
const LONG = Array.from({ length: 36 }, (_, index) => `${index + 1}. **第 ${index + 1} 件要留意的事**：信封写清楚收信人和地址，贴足邮票，再投进镇上的邮筒，别把两件事写在一起。`).join('\n');
const CARDS = JSON.stringify({ cards: FORWARDING_CHAIN.map(item => ({ title: item.name, sourceUrl: item.url, notes: '这一份讲的是转寄怎么办、办多久、续不续得了，照着填就行，别写错街名。', answers: Object.fromEntries(item.facts.map(fact => [fact.field, fact.answer])) })) });
const request = (id: string, url: string) => ({ id, type: 'function' as const, function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } });
const record = (...read: { url: string }[]) => ({ modelCalls: [...read.map((item, index) => ({ response: { message: { role: 'assistant', content: null, tool_calls: [request(`call-${index}`, item.url)] } } })), { response: { message: { role: 'assistant', content: '{}' } } }], toolCalls: read.map((item, index) => ({ invocation: { request: request(`call-${index}`, item.url) }, result: fetched(library(item), `call-${index}`) })) }) as unknown as ExecutionEvidence;
const greeting = { reply: '您好，听得到！这里是边野镇邮局。您想寄信、查信，还是有别的事要问？我都可以帮您看看，慢慢说就好。', model: 'deepseek-v4-flash' };

const LEVELS = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'].map(id => guidedLevel(id)!);
/** 和 workspace/CanvasWorkbench.tsx 里拼的是同一页。第三关任务 3 交出来的是原文，第四关最后一个任务是资料卡，别的都放三十几行的回信。 */
function canvasPage(level: number, at: number) {
  const { tasks } = LEVELS[level - 1]!, task = tasks[at]!, last = at === tasks.length - 1, original = [fetched(library(FORWARDING.move))];
  const output = level === 3 && task.compare ? original : level === 4 && last ? CARDS : LONG, letter = task.letter ?? tasks.find(item => item.letter)!.letter!;
  const notes: GuideNote[] = [level === 1 && at === 1 && { quote: greeting.reply, lines: [greetedBy(greeting)] }, level === 4 && at === 0 && referenceNote(record(FORWARDING.move)), level === 4 && at === 2 && followNote(record(FORWARDING.form, FORWARDING.renewal), RENEWAL_LETTER.first)].filter(item => item !== false && item !== null);
  const compare = task.compare && { before: task.compare.before, after: task.compare.after, was: level === 4 && last ? outputText({ result: original })! : LONG, missing: '没试', ...(task.compare.source ? { source: task.compare.source } : {}) };
  const run = { runId: 'run-1', status: 'succeeded', report: { outputs: { result: output } } } as unknown as CanvasRunView, thought = [{ response: { message: { role: 'assistant', content: 'x', reasoning_content: LONG } } }] as unknown as ExecutionEvidence['modelCalls'];
  render(<section><TaskDoneDialog title="任务 2 完成" stamp={task.stamp} last={last} learned={task.learned} onward={{ label: '下一个任务', run: () => undefined }} close={() => undefined}
    {...(last ? { lead: <AgentProgress level={level} /> } : {})} {...(task.run === undefined ? {} : { reply: <><GuestLetterText label="来信" text={letter.text} format={letter.format} /><LetterReply run={run} model="deepseek-v4-flash" modelCalls={thought} compare={compare} /></> })}
    compare={<>{notes.map((note, index) => <section key={index}><h3>看它写着什么</h3><StepNote note={note} /></section>)}{last && <p className="guide-free">还想聊两句？先留在这里，双击“本轮用户消息”，写一封自己的信，随便试，不影响成绩。</p>}</>} /></section>);
  return document.querySelector<HTMLElement>('.task-done')!;
}

// ---------- 照样式表的数算高度 ----------
/** 一段字占多高。中文一格，英文和数字算 0.6 格；每行少算一格，留给标点避头。 */
function words(text: string, width: number, size: number, line: number): number {
  const fit = Math.max(1, Math.floor(width / size) - 1);
  return text.split('\n').reduce((rows, part) => rows + Math.max(1, Math.ceil([...part].reduce((sum, char) => sum + (char <= 'ÿ' ? 0.6 : 1), 0) / fit)), 0) * size * line;
}
/** 这一页在这么高的窗口里，除了回信的框，别的都放下以后，剩给框里的字的高度。负的就是放不下。 */
function left(page: HTMLElement, viewport: number): number {
  const low = viewport <= 960, all = (selector: string, root: ParentNode = page) => [...root.querySelectorAll<HTMLElement>(selector)], one = (selector: string) => page.querySelector<HTMLElement>(selector);
  const reply = one('.task-done-reply');
  const wide = Boolean(one('.before-after :is(.fetched-page, .answer-cards)')), inner = (wide ? 860 : reply ? 700 : 620) - 2 - 52, H3 = 12 * 1.6 + 4;
  const stamp = one(':scope > .done-stamp');
  const depth = stamp ? (stamp.dataset.big === 'true' ? 92 : 80) : 0, gutter = stamp ? depth + 18 : 0;
  // 标题栏内容 46.6，按钮 42，加上下留白、底栏分隔线和弹窗边框。
  const frame = 2 + (low ? 16 : 40) + 46.6 + (low ? 16 : 34) + 42 + 1 + (low ? 24 : 26);
  let fixed = Math.max(0, all(':scope > :not(.done-stamp)').length - 1) * (low ? 10 : 18);
  const lead = one('.agent-progress');
  if (lead) {
    const told = words(lead.querySelector(':scope > p')!.textContent!, inner - gutter, 15, 1.7), cell = (inner - 24) / 4 - 26;
    fixed += Math.max(H3 + told, depth) + (low ? 10 : 24) + Math.max(...all('.agent-map li').map(item => 2 + (low ? 12 : 20) + 18 + 4 + words(item.querySelector('strong')!.textContent!, cell, 14, 1.5) + words(item.querySelector(':scope > span')!.textContent!, cell, 12, 1.5)));
  }
  const room = lead ? inner : inner - gutter;
  if (reply) {
    fixed += H3 + 6 + Math.min(viewport * 0.18, words(reply.querySelector('.letter-asked')!.textContent!, room, 12, 1.6));
    // 收着的“附：给程序看的格式”和“思考过程”各一行；框自己的边、栏头也算在里面。
    if (reply.querySelector('.guide-letter-format')) fixed += 19.2 + 8;
    if (reply.querySelector('.before-after')) fixed += 20.8 + 8 + 18 + 23.2 + (reply.querySelector('.compare-source') ? words(reply.querySelector('.compare-source')!.textContent!, room, 13, 1.6) : 0);
    else fixed += 26 + 23.2 + 20.8 + 8;
  }
  if (one('.task-done-learned')) {
    const first = !reply && !lead;
    fixed += Math.max(first ? depth : 0, H3 + words(one('.task-done-learned p')!.textContent!, first ? inner - gutter : inner, 15, 1.7));
  }
  for (const note of all('.guide-note')) {
    const quote = all('blockquote', note).map(item => 6 + words(item.textContent!, inner - 33, 14, 1.6)), rows = all('dl > div', note).map(item => 6 + Math.max(words(item.querySelector('dt')!.textContent!, 168, 14, 1.6), words(item.querySelector('dd')!.textContent!, inner - 22 - 176, 14, 1.6))), said = all(':scope > p', note).map(item => 4 + words(item.textContent!, inner - 22, 14, 1.6));
    fixed += H3 + Math.min(viewport * (low ? 0.22 : 0.28), 18 + [...quote, ...rows, ...said].reduce((sum, item) => sum + item, 0));
  }
  if (one(':scope > .guide-free')) fixed += words(one(':scope > .guide-free')!.textContent!, inner, 12, 1.6);
  return viewport - (low ? 24 : 48) - frame - fixed;
}

const PAGES = LEVELS.flatMap((level, index) => level.tasks.map((task, at) => ({ name: `第 ${index + 1} 关“${task.title}”`, level: index + 1, at })));
/** 会滚的那几处，照样式表里写的选择器找。 */
const SCROLLS = '.task-done-reply .letter-answer > :not(small, .model-reasoning), .task-done-reply .before-after-side > :not(small)';

describe('完成页一眼看全，不用滚', () => {
  // 1080 是整个屏幕都给网页；940 是 1920×1080 的屏幕去掉浏览器顶上那几条和任务栏；720 是笔记本，或者放大到 125% 的窗口。
  it.each(PAGES)('$name：很长的回信、三张资料卡、第三关的原文都放得下，框里还看得见好几行', ({ level, at }) => {
    const page = canvasPage(level, at);
    for (const [viewport, lines] of [[1080, 10], [940, 9], [800, 5], [720, 3]] as const) expect(left(page, viewport), `窗口高 ${viewport}`).toBeGreaterThan(lines * 26);
    // 长的字都在会滚的框里，别处没有。
    const boxes = [...page.querySelectorAll<HTMLElement>(SCROLLS)];
    if (page.querySelector('.task-done-reply')) { expect(boxes).toHaveLength(page.querySelector('.before-after') ? 2 : 1); expect(boxes.some(box => box.matches('.model-markdown, .fetched-pages, .answer-cards'))).toBe(true); }
    for (const text of page.querySelectorAll<HTMLElement>('.model-markdown, .fetched-page, .answer-cards')) expect(boxes.some(box => box.contains(text))).toBe(true);
  });
  it('第五关以后只有邮戳、“学到了”和“看前后对照”，也放得下；通关那一页一样', () => {
    for (const guide of [levelFiveGuide, levelSixGuide, levelSevenGuide, levelEightGuide, levelNineGuide, levelTenGuide, levelElevenGuide]) guide.tasks.forEach((task, at) => {
      render(<section><TaskDoneDialog title="任务 2 完成" stamp={stampLines(task.stamp)} last={at === guide.tasks.length - 1} learned={task.learned} onward={{ label: '下一个任务', run: () => undefined }} close={() => undefined} compare={<p className="task-done-compare"><button type="button">看前后对照</button></p>} /></section>);
      expect(left(document.querySelector<HTMLElement>('.task-done')!, 720), task.title).toBeGreaterThan(38.4); cleanup();
    });
  });
  it('只有完成页关掉整页滚动，也只有回信那一块会缩；小框不拦滚轮', () => {
    const done = css('levels/guide/task-done.css'), flat = done.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css('ui/ui.css')).toMatch(/^\.center-dialog-body \{[^}]*overflow: auto/m);
    expect(flat).toMatch(/^\.task-done-dialog > \.center-dialog-body \{ display: flex; flex-direction: column; overflow: hidden; \}/m);
    expect(flat).toContain('.task-done > * { flex: none; }'); expect(flat).toContain('.task-done > .task-done-reply { display: flex; flex: 0 1 auto; flex-direction: column; min-height: 0; }');
    expect(flat).toContain(`${SCROLLS} { flex: 0 1 auto; min-height: 0; max-height: 44vh; overflow: auto; }`); expect(flat).not.toContain('overscroll-behavior');
    // 上面算高度用的数。改了样式，这里会不对，两边一起改。
    for (const rule of ['width: min(620px', 'width: min(700px', 'width: min(860px', 'max-height: calc(100vh - 48px)', 'gap: 18px', 'max-height: 18vh', 'max-height: 28vh', 'max-height: 22vh', 'grid-template-columns: 12em 1fr', '@media (max-height: 960px)', 'max-height: calc(100vh - 24px)', 'gap: 10px', '@media (max-height: 700px)']) expect(flat, rule).toContain(rule);
    expect(css('levels/guide/agent-map.css')).toContain('.agent-progress .agent-map { grid-column:1/-1; margin-top:24px; }');
  });
  it('只有一行字的页也留够邮戳的高度，不切掉底边', () => {
    const done = css('levels/guide/task-done.css');
    expect(done).toContain('.task-done:has(> .done-stamp) { --stamp-size: 80px;');
    expect(done).toContain('.task-done:has(> .done-stamp[data-big=true]) { --stamp-size: 92px;');
    expect(done).toContain('--stamp-gutter: calc(var(--stamp-size) + 18px); min-height: var(--stamp-size)');
    expect(done).toMatch(/^\.done-stamp \{[^}]*top: 0;[^}]*height: var\(--stamp-size\)/m);
    expect(done).toContain('.task-done > .done-stamp + .task-done-learned { min-height: inherit; }');
    expect(css('levels/guide/agent-map.css')).toMatch(/\.agent-progress::before \{[^}]*min-height:var\(--stamp-size\)/);
  });
});
