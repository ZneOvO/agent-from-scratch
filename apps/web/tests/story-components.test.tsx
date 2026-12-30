// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EmployeeCard, LevelScenes, StaffPicker, StaffProvider, StoryDialog, createStaffStore, createStorySeen, useArrival, useScene } from '../src/story';
import { EmployeePortrait } from '../src/story/EmployeePortrait';
import { employeeFor } from '../src/story/employees';
import type { EmployeeState, StaffId } from '../src/story/employees';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const bubble = () => screen.getByRole('status').querySelector('.employee-bubble > span')?.textContent ?? null;
/** 先选好一位员工。 */
const hire = (id: StaffId, name = '') => localStorage.setItem('agent-learning-staff', JSON.stringify({ id, name }));
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('员工卡说登记过的反应，带“台词”标签；没有反应就不说话', () => {
  const ui = render(<EmployeeCard model="deepseek-chat" reaction="level-06/overflow" />);
  expect(bubble()).toBe('站长，放不下了！这趟我先停下。');
  expect(screen.getByText('台词').title).toContain('不是模型的回复');
  expect(ui.container.querySelector('.employee-portrait')?.getAttribute('data-state')).toBe('full');
  ui.rerender(<EmployeeCard model="deepseek-chat" />);
  expect(bubble()).toBeNull();
  expect(ui.container.querySelector('.employee-portrait')?.getAttribute('data-state')).toBe('idle');
});
it('组件的类型不收文字，硬塞进去也不显示', () => {
  // @ts-expect-error 反应只能是登记过的键。
  const ui = render(<EmployeeCard model="gpt-5.5" reaction="模型的真实回复" />);
  expect(ui.container.textContent).not.toContain('模型的真实回复');
});
it('点员工说一句闲聊，8 秒后回到刚才的反应；来了新的反应立刻让位', () => {
  vi.useFakeTimers();
  hire('dragon');
  const ui = render(<EmployeeCard model="deepseek-flash" reaction="level-06/start" />), chats = employeeFor({ id: 'dragon', name: '' }).chats;
  press('和 GPT 聊一句');
  const first = bubble(); expect(chats).toContain(first);
  press('和 GPT 聊一句'); expect(chats).toContain(bubble()); expect(bubble()).not.toBe(first);
  act(() => { vi.advanceTimersByTime(8000); });
  expect(bubble()).toBe('来了，我先看看桌上有什么。');
  press('和 GPT 聊一句');
  ui.rerender(<EmployeeCard model="deepseek-flash" reaction="level-06/passed" />);
  expect(bubble()).toBe('贴出去了。都记着呢，一条没落。');
});
it('名字是学习者起的，正在用的模型另起一行；模型断了说一句，人还在', () => {
  hire('dragon', '小白');
  const ui = render(<EmployeeCard model="deepseek-flash" reaction="level-06/start" />), text = () => ui.container.textContent;
  expect(ui.container.querySelector('.employee-name')?.textContent).toBe('小白'); expect(ui.container.querySelector('.employee-model')?.textContent).toBe('正在用的模型：deepseek-flash');
  ui.rerender(<EmployeeCard model={null} reaction="level-06/start" />);
  expect(text()).toContain('还没接上模型'); expect(bubble()).toBe('线断了。接上就能找到我。'); expect(ui.container.querySelector('img')).toBeTruthy();
});
it('第一关还没选人时是剪影，没人说话，也点不了；别的关由第一位顶上', () => {
  const ui = render(<EmployeeCard vacant model="deepseek-flash" reaction="level-01/start" />);
  expect(ui.container.textContent).toContain('电话那头还没有人'); expect(bubble()).toBeNull();
  expect(ui.container.querySelector('.employee-silhouette')).toBeTruthy(); expect(screen.queryByRole('button')).toBeNull();
  ui.rerender(<EmployeeCard model="deepseek-flash" reaction="level-06/start" />);
  expect(ui.container.textContent).toContain('DeepSeek'); expect(bubble()).toBe('来了，我先看看桌上有什么。');
});

const picked = () => JSON.parse(localStorage.getItem('agent-learning-staff') ?? 'null') as unknown;
it('选人：四张卡片，写明回信的是接上的模型；选完放她的自我介绍', () => {
  const onClose = vi.fn(); render(<StaffPicker model="deepseek-flash" onClose={onClose} />);
  expect(screen.getAllByRole('radio').map(item => item.getAttribute('aria-label'))).toEqual(['DeepSeek', 'GPT', 'Gemini', 'Claude']);
  expect(screen.getByRole('radiogroup').textContent).not.toMatch(/憨厚可爱|沉稳冷静|调皮活泼|成熟优雅/);
  expect(document.querySelectorAll('.staff-ring')).toHaveLength(4);
  expect(screen.queryByText('在岗')).toBeNull();
  expect(document.querySelector('.staff-note')?.textContent).toBe('只用于台词，留空使用默认名。');
  expect(document.querySelector('.staff-model')?.textContent).toContain('deepseek-flash');
  fireEvent.click(screen.getByRole('radio', { name: /Claude/ })); expect(screen.getByPlaceholderText('Claude')).toBeTruthy();
  const name = screen.getByRole<HTMLInputElement>('textbox', { name: '叫什么？' });
  expect(name.form).toBe(screen.getByRole<HTMLInputElement>('radio', { name: /Claude/ }).form);
  expect(document.getElementById(name.getAttribute('aria-describedby')!)).toBe(document.querySelector('.staff-note'));
  fireEvent.change(name, { target: { value: ' 阿书 ' } });
  screen.getByText(`4 / ${name.maxLength}`); press('就是她了');
  expect(picked()).toEqual({ id: 'reader', name: '阿书' }); expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog').querySelector('h2')?.textContent).toBe('认识一下阿书'); expect(document.querySelector('.story-text')?.textContent).toBe('站长，您好。我是阿书，幸会。');
  expect(document.querySelectorAll('.story-text')).toHaveLength(5); screen.getByRole('button', { name: '开工' }); expect(document.querySelector('.story-count')).toBeNull();
  press('跳过'); expect(onClose).toHaveBeenCalledTimes(1);
});
it('选人能先放着；名字没改就跟着默认名字走', () => {
  const onClose = vi.fn(), ui = render(<StaffPicker model={null} onClose={onClose} />);
  press('等会儿再选'); expect(onClose).toHaveBeenCalledTimes(1); expect(picked()).toBeNull();
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true })); expect(onClose).toHaveBeenCalledTimes(2);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'DeepSeek' } }); press('就是她了'); expect(picked()).toEqual({ id: 'whale', name: '' }); ui.unmount();
});
it('员工卡上能换人、改名，改完就生效，不再放自我介绍', () => {
  hire('whale'); const ui = render(<EmployeeCard model="deepseek-flash" />);
  const active = () => screen.getByText('在岗').closest('label')?.dataset.character;
  press('换人 / 改名');
  expect(screen.getByRole('dialog', { name: '换人或改名' }).querySelector('.staff-ring')).toBeNull();
  expect(screen.getByRole('radio', { name: 'DeepSeek', description: '在岗' })).toBe(document.activeElement);
  fireEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
  expect(active()).toBe('whale');
  fireEvent.change(screen.getByRole('textbox', { name: '员工名字' }), { target: { value: '铃铛' } });
  press('保存更改');
  expect(picked()).toEqual({ id: 'cat', name: '铃铛' });
  expect(screen.queryByRole('dialog')).toBeNull(); expect(ui.container.querySelector('.employee-name')?.textContent).toBe('铃铛'); expect(ui.container.querySelector('img')?.getAttribute('src')).toBe('/characters/cat/cat-idle-1.webp');
  press('换人 / 改名'); expect(active()).toBe('cat');
  fireEvent.click(screen.getByRole('radio', { name: 'GPT' })); press('关闭');
  expect(picked()).toEqual({ id: 'cat', name: '铃铛' });
});
it('第一次接通模型，停 0.8 秒才响铃；先不选就不再自己响，还能再接；选过就不响', () => {
  vi.useFakeTimers();
  const Level = ({ model, ready = true }: { model: string | null; ready?: boolean }) => { const arrival = useArrival({ model, ready }); return <><button onClick={arrival.ring}>接电话</button>{arrival.dialog}</>; };
  const title = () => screen.queryByRole('dialog')?.querySelector('h2')?.textContent ?? null, wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  const ui = render(<Level model={null} />); wait(5000); expect(title()).toBeNull();
  ui.rerender(<Level model="deepseek-flash" ready={false} />); wait(5000); expect(title()).toBeNull();
  ui.rerender(<Level model="deepseek-flash" />); wait(700); expect(title()).toBeNull(); wait(200); expect(title()).toBe('电话响了，有人来应聘');
  press('等会儿再选'); wait(5000); expect(title()).toBeNull(); press('接电话'); expect(title()).toBe('电话响了，有人来应聘'); press('就是她了'); press('跳过'); expect(title()).toBeNull();
  ui.unmount(); render(<Level model="deepseek-flash" />); wait(5000); expect(title()).toBeNull();
});
it('演示里选的人和学习者选的分开记', () => {
  hire('whale'); render(<StaffProvider store={createStaffStore('agent-learning-demo-staff')}><StaffPicker change model={null} onClose={() => {}} /></StaffProvider>);
  fireEvent.click(screen.getByRole('radio', { name: /GPT/ })); press('保存更改');
  expect(picked()).toEqual({ id: 'whale', name: '' }); expect(localStorage.getItem('agent-learning-demo-staff')).toBe('{"id":"dragon","name":""}');
});

it('有动态帧就循环播放；减少动态效果时只加载并显示第 1 帧', () => {
  vi.useFakeTimers();
  const employee = { ...employeeFor({ id: 'whale', name: '' }), frames: { idle: 1, work: 3 } };
  const ui = render(<EmployeePortrait employee={employee} state="work" still={false} />);
  const current = () => ui.container.querySelector('img[data-current=true]')?.getAttribute('src')?.match(/work-\d/)?.[0];
  for (const number of [1, 2, 3]) fireEvent.load(ui.container.querySelector(`img[src$="work-${number}.webp"]`)!);
  const played = Array.from({ length: 4 }, () => { const now = current(); act(() => { vi.advanceTimersByTime(260); }); return now; });
  expect(played).toEqual(['work-1', 'work-2', 'work-3', 'work-1']);
  ui.rerender(<EmployeePortrait employee={employee} state="work" still />);
  expect(ui.container.querySelectorAll('img')).toHaveLength(1);
  act(() => { vi.advanceTimersByTime(1000); }); expect(current()).toBe('work-1');
});
it('头一次出现、网又慢：先放剪影，再放到了的那一张，到齐了才动，中间不会空着', () => {
  vi.useFakeTimers();
  const ui = render(<EmployeePortrait employee={employeeFor({ id: 'cat', name: '' })} state="idle" still={false} />), box = ui.container;
  const shown = () => box.querySelector('.employee-silhouette') ? '剪影' : box.querySelector('img[data-current=true]')?.getAttribute('src')?.match(/idle-\d/)?.[0], load = (number: number) => fireEvent.load(box.querySelector(`img[src$="idle-${number}.webp"]`)!);
  const later = () => Array.from({ length: 5 }, () => { act(() => { vi.advanceTimersByTime(260); }); return shown(); });
  // 先只要第 1 帧。
  expect(box.querySelectorAll('img')).toHaveLength(1); expect(new Set(later())).toEqual(new Set(['剪影']));
  load(1); expect(box.querySelectorAll('img')).toHaveLength(4); expect(new Set(later())).toEqual(new Set(['idle-1']));
  load(3); load(2); expect(new Set(later())).toEqual(new Set(['idle-1']));
  load(4); expect(new Set(later())).toEqual(new Set(['idle-1', 'idle-2', 'idle-3', 'idle-4']));
});
it('换动作时，新图到齐以前先放着原来的，不会空着', () => {
  const employee = { ...employeeFor({ id: 'whale', name: '' }), frames: { idle: 1, work: 2 } }, at = (state: EmployeeState) => <EmployeePortrait employee={employee} state={state} still={false} />;
  const ui = render(at('idle')), load = (name: string) => fireEvent.load(ui.container.querySelector(`img[src$="${name}.webp"]`)!), current = () => ui.container.querySelector('img[data-current=true]')?.getAttribute('src');
  load('idle-1'); ui.rerender(at('work')); expect(current()).toBe('/characters/whale/whale-idle-1.webp');
  load('work-1'); expect(current()).toBe('/characters/whale/whale-idle-1.webp');
  load('work-2'); expect(current()).toBe('/characters/whale/whale-work-1.webp'); expect(ui.container.querySelectorAll('img')).toHaveLength(2);
  ui.rerender(at('idle')); expect(current()).toBe('/characters/whale/whale-idle-1.webp');
});
it('这个状态没有自己的帧时，放待机的帧，整体的小动作还在', () => {
  const employee = employeeFor({ id: 'whale', name: '' }), shown = (state: EmployeeState) => {
    const { art, motion } = render(<EmployeePortrait employee={employee} state={state} still={false} />).container.querySelector<HTMLElement>('.employee-portrait')!.dataset;
    return [art, motion];
  };
  expect((['idle', 'work', 'full', 'tidy'] as const).map(shown)).toEqual([['idle', 'frames'], ['work', 'frames'], ['idle', 'drift'], ['idle', 'drift']]);
});
it('系统设置为减少动效时自动停下', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const ui = render(<EmployeeCard model="deepseek-chat" />);
  expect(ui.container.querySelector('.employee-portrait')?.getAttribute('data-motion')).toBe('none');
});
it('图加载失败先换成待机图，再失败才换成剪影', () => {
  const ui = render(<EmployeeCard model="deepseek-chat" reaction="level-06/start" />);
  const image = () => ui.container.querySelector('img');
  fireEvent.error(image()!); expect(image()?.getAttribute('src')).toBe('/characters/whale/whale-idle-1.webp');
  fireEvent.error(image()!); expect(ui.container.querySelector('.employee-silhouette')).toBeTruthy(); expect(bubble()).toBe('来了，我先看看桌上有什么。');
});

/** 这一页上员工说的话，从上到下。 */
const said = () => [...document.querySelectorAll('.story-text')].map(item => item.textContent), portrait = () => document.querySelector('.story-figure .employee-portrait')?.getAttribute('data-state');
it('第二关可以先问上一封信能不能看见，员工解释这次没收到它', () => {
  render(<StoryDialog scene="level-02/opening" onClose={vi.fn()} />);
  press('上一封信，你这次看得见吗？');
  expect(said()).toEqual(['看不见。这次没人把上一封信递给我。', '她今天又来信了。您先听听我会怎么答。']);
});
it('第四关选“会出什么事”后只邀请听一次', () => {
  render(<StoryDialog scene="level-04/opening" onClose={vi.fn()} />);
  press('会出什么事？');
  expect(said()).toEqual(['我取回一份就停了。', '您先听听我会怎么答。']);
});
it.each([['先别急，有多少？', '日志、来信、线路记录，拆开了一共十三份，一份接着一份。'], ['你还好吗？', '还行，就是桌子不太行。']])('开场两页：她先说，站长回一句，回“%s”只影响下一句', (choice, reply) => {
  const onClose = vi.fn(); render(<StoryDialog scene="level-06/opening" onClose={onClose} />);
  expect(said()).toEqual(['站长，早……不对，我一夜没睡。', '昨晚暴雨，线路断了。客人的信堆了一大摞，都在您那边。']); expect(document.querySelector('.story-count')?.textContent).toBe('1 / 2');
  // 选项和她的话在同一页，选完才能往下，焦点已经在第一个选项上。
  expect(document.querySelector('footer .primary')).toBeNull(); expect(document.activeElement?.textContent).toBe('先别急，有多少？');
  press(choice);
  expect(document.querySelector('.story-answer')?.textContent).toBe(`站长：${choice}`);
  expect(said()).toEqual([reply, '您念给我的，都摆在我这边的桌上。', '桌子就这么大，读一份摆一份，摆满了就放不下新的。', '今天得写一份公告，跟大家说清楚。', '您提的要求我都记着。……只要还在桌上。']);
  // 连着说的几句只写一次名字和“台词”标签。
  expect(document.querySelectorAll('.story-speaker')).toHaveLength(1); expect(screen.getByText('台词').title).toContain('不是模型的回复');
  expect(document.activeElement?.textContent).toBe('开始干活'); expect(onClose).not.toHaveBeenCalled(); press('开始干活'); expect(onClose).toHaveBeenCalledTimes(1);
});
it('读屏软件一页念全：整页都在播报区里，选项那一组带着“怎么回？”', () => {
  render(<StoryDialog scene="level-06/opening" onClose={() => {}} />);
  const dialog = screen.getByRole('dialog'), live = document.getElementById(dialog.getAttribute('aria-describedby')!)!;
  expect(live.getAttribute('aria-live')).toBe('polite'); expect(live.textContent).toContain('我一夜没睡'); expect(live.textContent).toContain('都在您那边。');
  expect(screen.getByRole('group', { name: '站长 怎么回？选一句。' }).querySelectorAll('button')).toHaveLength(2);
  press('你还好吗？'); expect(live.isConnected).toBe(true);
  for (const text of ['站长：你还好吗？', '还行，就是桌子不太行。', '只要还在桌上。']) expect(live.textContent).toContain(text);
});
it('能从头再看，能跳过，按 Esc 等于跳过；关掉以后焦点回到原处', () => {
  const opener = document.body.appendChild(document.createElement('button')); opener.focus();
  const onClose = vi.fn(), ui = render(<StoryDialog scene="level-06/opening" vacant onClose={onClose} />);
  expect(document.querySelector('.story-speaker strong')?.textContent).toBe('员工'); expect(screen.queryByRole('button', { name: '从头再看' })).toBeNull();
  press('你还好吗？'); press('从头再看'); expect(said()[0]).toBe('站长，早……不对，我一夜没睡。');
  // 回到第一页，还能换一句回。
  press('先别急，有多少？'); expect(said()[0]).toContain('一共十三份');
  press('跳过'); expect(onClose).toHaveBeenCalledTimes(1);
  expect(fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))).toBe(false); expect(onClose).toHaveBeenCalledTimes(2);
  ui.unmount(); expect(document.activeElement).toBe(opener); opener.remove();
});
it('Tab 在对话框里转圈', () => {
  render(<StoryDialog scene="level-06/opening" onClose={() => {}} />);
  screen.getByRole('button', { name: '你还好吗？' }).focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); expect(document.activeElement?.textContent).toBe('跳过');
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true }); expect(document.activeElement?.textContent).toBe('你还好吗？');
});
it('收尾一页：感谢信还是一封信，下面是员工说的话，按一下就收工', () => {
  const onClose = vi.fn(); render(<StoryDialog scene="level-06/closing" onClose={onClose} />);
  const letter = document.querySelector('.story-letter')!; expect(letter.textContent).toContain('谢谢没写我的名字。'); expect(letter.querySelector('footer')?.textContent).toBe('—— 一位客人');
  expect(said()).toEqual(['下次下雨，我先把桌子收好。']); expect(letter.compareDocumentPosition(document.querySelector('.story-text')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING); expect(letter.querySelector('.story-text')).toBeNull();
  expect(portrait()).toBe('talk'); expect(screen.queryByRole('button', { name: '收好信' })).toBeNull(); expect(document.activeElement?.textContent).toBe('收工'); press('收工'); expect(onClose).toHaveBeenCalledTimes(1);
});
it('只有一封信的时候没人说话：人物待着，也没有“台词”标签', () => {
  render(<StoryDialog scene="level-01/opening" onClose={() => {}} />);
  expect(portrait()).toBe('idle'); expect(screen.queryByText('台词')).toBeNull(); screen.getByRole('button', { name: '去接线' });
});
it('开业第一天没选人时显示信封，选好人重看时显示自己的员工', () => {
  const opening = <StoryDialog scene="level-01/opening" vacant onClose={() => {}} />;
  const ui = render(opening);
  expect(ui.container.querySelector('.opening-letter')?.getAttribute('aria-hidden')).toBe('true');
  expect(ui.container.querySelector('.story-letter')?.textContent).toContain('老站长');
  expect(ui.container.querySelector('.employee-portrait')).toBeNull();
  ui.unmount();
  hire('cat');
  const replay = render(opening);
  expect(replay.container.querySelector('.opening-letter')).toBeNull();
  expect(portrait()).toBe('idle');
  expect(replay.container.querySelector('.story-figure img')?.getAttribute('src')).toContain('/cat/');
});

it('没看过就自动打开，关掉以后记住；重看不受影响', () => {
  const seen = createStorySeen(), view = renderHook(({ ready }) => useScene('level-06/opening', { seen, ready }), { initialProps: { ready: false } });
  expect(view.result.current.open).toBe(false);
  view.rerender({ ready: true }); expect(view.result.current.open).toBe(true);
  act(() => view.result.current.close()); expect(view.result.current.open).toBe(false);
  act(() => view.result.current.replay()); expect(view.result.current.open).toBe(true);
  // 换一个存储对象，等于下次打开页面。
  expect(createStorySeen().has('level-06/opening')).toBe(true);
  expect(createStorySeen('agent-learning-demo-story-seen').has('level-06/opening')).toBe(false);
});
it.each(['{坏的', '{"a":1}', '[1,null]'])('记录坏了（%s）当作没看过，之后照常能记', broken => {
  localStorage.setItem('agent-learning-story-seen', broken);
  const seen = createStorySeen(); expect(seen.has('level-06/opening')).toBe(false);
  seen.mark('level-06/opening'); expect(createStorySeen().has('level-06/opening')).toBe(true);
});
it('浏览器不让存也能用，这次打开期间仍然记得', () => {
  vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  const seen = createStorySeen(); expect(seen.has('level-06/opening')).toBe(false);
  seen.mark('level-06/opening'); expect(seen.has('level-06/opening')).toBe(true);
});

it('一关的开场等页面准备好才放，收尾等通过才放；能重看开场。开场在哪边看过都算，收尾演示另记一份', () => {
  const scenes = { opening: 'level-01/opening', closing: 'level-01/closing', vacant: true } as const, title = () => screen.queryByRole('dialog')?.querySelector('h2')?.textContent ?? null;
  const ui = render(<LevelScenes {...scenes} ready={false} passed={false} replays={0} />);
  expect(title()).toBeNull();
  ui.rerender(<LevelScenes {...scenes} ready passed={false} replays={0} />); expect(title()).toBe('第一关 · 开业第一天');
  press('跳过'); expect(title()).toBeNull(); expect(createStorySeen().has('level-01/opening')).toBe(true);
  ui.rerender(<LevelScenes {...scenes} ready passed replays={0} />); expect(title()).toBe('第一位客人的回信');
  press('跳过'); expect(title()).toBeNull();
  ui.rerender(<LevelScenes {...scenes} ready passed replays={1} />); expect(title()).toBe('第一关 · 开业第一天');
  press('跳过'); ui.unmount();
  // 演示里不再放刚看过的开场；感谢信各记各的，还会放一次。
  render(<LevelScenes {...scenes} ready passed={false} replays={0} storageKey="agent-learning-demo-story-seen" />); expect(title()).toBeNull(); cleanup();
  render(<LevelScenes {...scenes} ready passed replays={0} storageKey="agent-learning-demo-story-seen" />); expect(title()).toBe('第一位客人的回信');
});
