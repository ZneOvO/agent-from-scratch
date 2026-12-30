// 右侧一栏：引导、组件详情、运行结果怎么让位。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { demoGraph } from '../src/demo/graphs';
import { guidedLevel } from '../src/levels/canvas';
import { GuestLetterText } from '../src/levels/canvas/GuestLetterText';
import { GuideRail } from '../src/levels/canvas/GuideRail';
import type { GuideRailProps } from '../src/levels/canvas/GuideRail';
import { guideView } from '../src/levels/canvas/guide';
import type { GuideProgress, GuideSituation } from '../src/levels/canvas/guide';
import { API_DOCS, SHORT_LETTER_TOKENS } from '../src/levels/canvas/lookup';
import { runTrouble } from '../src/levels/canvas/trouble';
import { BeforeAfter } from '../src/levels/guide/BeforeAfter';

const level = guidedLevel('connect-model')!, node = (kind: string) => ({ id: kind, kind, version: '2.0.0' as const, config: {} });
const situation: GuideSituation = { graph: { version: '2.0.0', nodes: [node('llm.call')], edges: [], entryNodeId: null, bindings: [] }, connected: false, hired: false, inspected: 'llm.call', passed: false, finished: false, system: '', staff: '', history: 0, tried: [], tool: false, groups: [] };
const view = (task = 1, change: Partial<GuideSituation> = {}, progress: Partial<GuideProgress> = {}) => guideView(level, { task, finished: false, ...progress }, { ...situation, ...change });
const spies = () => ({ act: vi.fn(), onward: vi.fn(), showCard: vi.fn(), fix: vi.fn(), replayOpening: vi.fn(), onHidden: vi.fn() });
const props = (change: Partial<GuideRailProps> = {}): GuideRailProps => ({ level, view: view(), trouble: null, model: null, service: 'DeepSeek', reaction: null, running: false, panel: null, nextLevel: '进入第二关', ...spies(), ...change });
const details = <aside data-testid="details"><input aria-label="API key" /></aside>;
const strip = () => document.querySelector<HTMLElement>('.guide-strip'), toggle = () => document.querySelector<HTMLElement>('.guide-strip-toggle'), overlay = () => document.querySelector('.guide-over'), press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const bad = runTrouble([{ code: 'CREDENTIAL_INVALID', message: '', severity: 'error', source: 'provider', path: [], retryable: false }], 'DeepSeek', false, String);

beforeEach(() => { localStorage.clear(); HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(cleanup);

it('第四关来信直接写明给模型的查阅要求，展开能看完整原文，自己的信保持原样', () => {
  const { text, format } = guidedLevel('build-loop')!.tasks.at(-1)!.letter!; expect(text.startsWith(format!)).toBe(true);
  const ui = render(<GuestLetterText label="来信" text={text} format={format} />), fold = () => document.querySelector('details');
  expect(document.querySelector('.letter-asked')?.textContent).toBe(`来信：${text.slice(format!.length).trimStart()}`); expect(document.querySelector('.letter-asked')?.textContent).toContain('我下个月搬家');
  expect(fold()!.open).toBe(false); expect(fold()!.querySelector('summary')?.textContent).toContain('沿新网址查到没有新的为止'); expect(fold()!.querySelector('p')?.textContent).toBe(format);
  ui.rerender(<GuestLetterText label="您的信" text="你好" format={format} />); expect(document.querySelector('.letter-asked')?.textContent).toBe('您的信：你好'); expect(fold()).toBeNull();
});
it('第四关一次只看当前这段的步骤、图和标题。第一段看不到判断和循环', () => {
  const four = guidedLevel('build-loop')!, steps = () => [...document.querySelectorAll<HTMLElement>('.guide-steps > li')];
  const ui = render(<GuideRail {...props({ level: four, view: guideView(four, { task: 2, finished: false }, { ...situation, graph: demoGraph('call-tools'), connected: true, hired: true, tool: true }) })} />);
  expect(steps()).toHaveLength(4); expect(document.querySelector('.guide-part')?.textContent).toContain('第 1 / 4 段 先记下她要查什么');
  expect(document.querySelector('.guide-announce')?.textContent).toContain('第 1 段 · 第 1 / 4 步');
  expect(document.querySelector('.guide-rail')?.textContent).toContain('“更新”会直接写进收件夹，两张卡之间不用接线');
  expect(document.querySelector('.guide-steps')?.textContent).not.toMatch(/是否有工具请求|循环历史/);
  ui.rerender(<GuideRail {...props()} />); expect(document.querySelector('.guide-part')).toBeNull();
});
it('引导展开着盖住详情时点“帮我做这一步”，先收回去：不然详情在底下打开了也看不见', () => {
  const run = vi.fn(); render(<GuideRail {...props({ panel: details, help: { run, busy: false } })} />); fireEvent.click(toggle()!); expect(overlay()).toBeTruthy();
  fireEvent.click(within(overlay() as HTMLElement).getByRole('button', { name: '帮我做这一步' })); expect(run).toHaveBeenCalledOnce(); expect(overlay()).toBeNull();
});
it('平时整栏是引导；打开详情就让成一条，写着当前这一步的整句话；关掉又回来', () => {
  const ui = render(<GuideRail {...props()} />);
  expect(screen.getByRole('heading', { name: '接通电话线' })).toBeTruthy(); expect(strip()).toBeNull(); expect(document.querySelector('li[aria-current=step] strong')?.textContent).toBe('填好模型连接，点“保存并连接”');
  // 这一步要填的几栏一栏一条，不单独打勾。
  expect([...document.querySelectorAll('li[aria-current=step] .guide-parts li')].map(item => item.textContent!.split('：')[0])).toEqual(['模型服务', '模型名称', '服务地址', 'API key']);
  ui.rerender(<GuideRail {...props({ panel: details })} />);
  expect(strip()?.textContent).toContain('任务 1 · 第 3 / 4 步填好模型连接，点“保存并连接”选服务、核对型号、贴 key。点下去会打一次招呼，花一点点话费。'); expect(screen.queryByRole('heading', { name: '接通电话线' })).toBeNull(); expect(screen.getByTestId('details')).toBeTruthy();
  ui.rerender(<GuideRail {...props()} />); expect(strip()).toBeNull(); expect(screen.getByRole('heading', { name: '接通电话线' })).toBeTruthy();
});
it('做到带开场白的那一步，开场白写在这一步最上面；做过去了就收起来', () => {
  const first = level.tasks[0]!, led = { ...level, tasks: [{ ...first, steps: first.steps.map((step, at) => at === 2 ? { ...step, lead: '先说一句为什么要这一步。' } : step) }, ...level.tasks.slice(1)] };
  const ui = render(<GuideRail {...props({ level: led, view: guideView(led, { task: 1, finished: false }, situation) })} />);
  expect(document.querySelector('li[aria-current=step] p.guide-step-lead')?.textContent).toBe('先说一句为什么要这一步。');
  ui.rerender(<GuideRail {...props({ level: led, view: guideView(led, { task: 1, finished: false }, { ...situation, connected: true }) })} />);
  expect(document.querySelector('p.guide-step-lead')).toBeNull();
});
it('点顶条，完整的引导盖在上面，详情没有重新挂载，填了一半的东西还在；Esc、点别处、再点一下都收回去', () => {
  const ui = render(<><button>画布</button><GuideRail {...props({ panel: details })} /></>), field = screen.getByLabelText('API key') as HTMLInputElement;
  fireEvent.change(field, { target: { value: '填了一半' } }); fireEvent.click(strip()!);
  expect(overlay()?.textContent).toContain('接通电话线'); expect(toggle()?.getAttribute('aria-expanded')).toBe('true'); expect(screen.getByLabelText('API key')).toBe(field); expect(field.value).toBe('填了一半');
  const escaped = vi.fn(); document.body.addEventListener('keydown', escaped); fireEvent.keyDown(field, { key: 'Escape' }); expect(overlay()).toBeNull(); expect(escaped).not.toHaveBeenCalled(); expect(document.activeElement).toBe(toggle()); document.body.removeEventListener('keydown', escaped);
  fireEvent.click(strip()!); fireEvent.pointerDown(screen.getByRole('button', { name: '画布' })); expect(overlay()).toBeNull();
  fireEvent.click(strip()!); fireEvent.click(strip()!); expect(overlay()).toBeNull(); ui.unmount();
});
it('展开引导时，下面的详情整个藏起来，收回再出现；藏着的时候不卸载，填了一半的还在', () => {
  render(<GuideRail {...props({ panel: details })} />); const field = screen.getByLabelText('API key') as HTMLInputElement, under = () => document.querySelector<HTMLElement>('.guide-under')!;
  fireEvent.change(field, { target: { value: '填了一半' } }); expect(under().dataset.over).toBe('false');
  fireEvent.click(strip()!); expect(under().dataset.over).toBe('true'); expect(screen.getByLabelText('API key')).toBe(field);
  fireEvent.click(strip()!); expect(under().dataset.over).toBe('false'); expect(screen.getByLabelText('API key')).toBe(field); expect(field.value).toBe('填了一半');
});
it('随手查在引导头部：点开是分好组的目录，点一条翻到那一条，“全部条目”翻回来；Esc、点别处都收起来', () => {
  render(<><button>画布</button><GuideRail {...props()} /></>);
  const toggle = screen.getByRole('button', { name: '随手查' }), panel = () => screen.queryByRole('region', { name: '随手查' });
  const groups = () => [...panel()!.querySelectorAll('.guide-lookup-group')].map(group => [group.querySelector('h3')!.textContent, ...[...group.querySelectorAll('li > button')].map(row => row.textContent)]);
  expect(toggle.closest('.guide-head')).toBeTruthy(); expect(panel()).toBeNull();
  fireEvent.click(toggle); expect(toggle.getAttribute('aria-expanded')).toBe('true'); expect(toggle.getAttribute('aria-controls')).toBe(panel()!.id); expect(panel()!.dataset.page).toBe('list');
  const contents = groups();
  expect(contents).toEqual([
    ['常见的词', 'Agent 是什么'],
    ['接上模型', '申请 API key', 'API 文档在哪看', '电话打不通怎么办', '换别家模型', '记住连接和凭据文件'],
    ['花钱和 token', '花多少钱', '信很短，怎么算几十个 token'],
    ['画布和组件', '画布怎么用', '只给数据的组件', '执行线', '什么是模块'],
  ]);
  // 翻过去以后只有这一条，键盘的焦点在“全部条目”上；翻回来停在刚才那一行。
  press('申请 API key'); expect(panel()!.dataset.page).toBe('entry'); expect(panel()!.querySelector('h3')!.textContent).toBe('申请 API key'); expect(panel()!.textContent).toContain('platform.deepseek.com');
  expect(panel()!.querySelectorAll('.guide-lookup-row')).toHaveLength(0); expect(document.activeElement).toBe(screen.getByRole('button', { name: '全部条目' }));
  press('全部条目'); expect(groups()).toEqual(contents); expect(document.activeElement).toBe(screen.getByRole('button', { name: '申请 API key' }));
  press('花多少钱'); expect(panel()!.textContent).toContain('按 token 收费'); expect(panel()!.textContent).not.toContain('platform.deepseek.com');
  fireEvent.keyDown(document.body, { key: 'Escape' }); expect(panel()).toBeNull(); expect(document.activeElement).toBe(toggle);
  // 再打开从目录开始，不停在上次那一条。
  fireEvent.click(toggle); expect(groups()).toEqual(contents); fireEvent.pointerDown(screen.getByRole('button', { name: '画布' })); expect(panel()).toBeNull();
  fireEvent.click(toggle); fireEvent.click(toggle); expect(panel()).toBeNull();
});
it('随手查能搜标题、正文和文档名，翻回来保留搜索词和焦点，清空后可以继续搜', () => {
  render(<GuideRail {...props()} />); press('随手查');
  const panel = within(screen.getByRole('region', { name: '随手查' }));
  const field = () => panel.getByRole('textbox', { name: '搜索随手查' }) as HTMLInputElement;
  const search = (value: string) => fireEvent.change(field(), { target: { value } });
  search('  ToKeN ');
  expect(panel.getByRole('button', { name: SHORT_LETTER_TOKENS.title }).querySelector('mark')?.textContent).toBe('token');
  search('固定的部分'); press(SHORT_LETTER_TOKENS.title);
  expect(panel.getByText('固定的部分', { selector: 'mark' })).toBeTruthy();
  press('全部条目');
  expect(field().value).toBe('固定的部分');
  expect(document.activeElement).toBe(panel.getByRole('button', { name: SHORT_LETTER_TOKENS.title }));
  search('command code'); expect(panel.getByRole('status').textContent).toBe('1 条');
  press('API 文档在哪看'); expect(panel.getByRole('link', { name: /Command Code/ }).querySelector('mark')?.textContent).toBe('Command Code');
  press('全部条目'); search('没收录的词[.*');
  expect(panel.getByText('没有找到相关条目')).toBeTruthy();
  press('清空搜索');
  expect(field().value).toBe(''); expect(document.activeElement).toBe(field());
  expect(panel.getByRole('button', { name: 'Agent 是什么' })).toBeTruthy();
});
it('随手查翻回目录时，还停在刚才滚到的地方；翻到一条从头看起', () => {
  render(<GuideRail {...props()} />); fireEvent.click(screen.getByRole('button', { name: '随手查' })); const panel = screen.getByRole('region', { name: '随手查' });
  panel.scrollTop = 120; press('执行线'); expect(panel.scrollTop).toBe(0); press('全部条目'); expect(panel.scrollTop).toBe(120);
});
it('随手查里的“API 文档在哪看”：每家一个网址，在新标签页打开，英文的标出来；点了网址，这一页还开着', () => {
  render(<GuideRail {...props()} />); fireEvent.click(screen.getByRole('button', { name: '随手查' })); press('API 文档在哪看');
  const panel = screen.getByRole('region', { name: '随手查' }), links = within(panel).getAllByRole('link') as HTMLAnchorElement[];
  expect(links.map(link => [link.querySelector('span')!.textContent, link.getAttribute('href')])).toEqual(API_DOCS.map(link => [link.name, link.href]));
  expect(links.every(link => link.target === '_blank' && link.rel === 'noreferrer')).toBe(true);
  expect(links.filter(link => link.querySelector('small')?.textContent === '英文').map(link => link.querySelector('span')!.textContent)).toEqual(API_DOCS.filter(link => link.english).map(link => link.name));
  expect(panel.textContent).toContain('点一家，会在新标签页打开它的那一页');
  links[0]!.addEventListener('click', event => event.preventDefault()); fireEvent.pointerDown(links[0]!); fireEvent.click(links[0]!); expect(screen.getByRole('region', { name: '随手查' })).toBe(panel); expect(panel.dataset.page).toBe('entry');
});
it('随手查里说得长的一条分几段写', () => {
  render(<GuideRail {...props()} />); fireEvent.click(screen.getByRole('button', { name: '随手查' })); press(SHORT_LETTER_TOKENS.title);
  expect([...screen.getByRole('region', { name: '随手查' }).querySelectorAll('article > p')].map(words => words.textContent)).toEqual([SHORT_LETTER_TOKENS.text, ...SHORT_LETTER_TOKENS.more!]);
});
it('“重看开场”是引导头部单独一个按钮，和随手查并排，不用先打开随手查；随手查开着就先收起来', () => {
  const given = props(), ui = render(<GuideRail {...given} />), replay = () => screen.getByRole('button', { name: '重看开场' }), lookup = () => screen.getByRole('button', { name: '随手查' });
  expect(replay().closest('.guide-head')).toBeTruthy(); expect(lookup().parentElement!.nextElementSibling).toBe(replay()); expect(document.querySelector('.guide-body')?.textContent).not.toContain('重看开场');
  fireEvent.click(replay()); expect(given.replayOpening).toHaveBeenCalledTimes(1);
  fireEvent.click(lookup()); const panel = screen.getByRole('region', { name: '随手查' }); expect(panel.textContent).not.toContain('重看开场');
  fireEvent.click(replay()); expect(given.replayOpening).toHaveBeenCalledTimes(2); expect(screen.queryByRole('region', { name: '随手查' })).toBeNull();
  // 详情开着时，展开的引导里也有；点了先收起引导，再放开场。
  ui.rerender(<GuideRail {...given} panel={details} />); expect(screen.queryByRole('button', { name: '重看开场' })).toBeNull();
  fireEvent.click(strip()!); fireEvent.click(within(overlay() as HTMLElement).getByRole('button', { name: '重看开场' })); expect(given.replayOpening).toHaveBeenCalledTimes(3); expect(overlay()).toBeNull();
});
it('详情开着时展开的引导也有头部和随手查；Esc 一次退一层：先收随手查，再收引导', () => {
  render(<GuideRail {...props({ panel: details })} />); fireEvent.click(strip()!);
  fireEvent.click(within(overlay() as HTMLElement).getByRole('button', { name: '随手查' })); expect(screen.getByRole('region', { name: '随手查' })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: 'Escape' }); expect(screen.queryByRole('region', { name: '随手查' })).toBeNull(); expect(overlay()).toBeTruthy();
  fireEvent.keyDown(document.body, { key: 'Escape' }); expect(overlay()).toBeNull(); expect(document.activeElement).toBe(toggle());
});
it('打不通时顶条变红，引导最上面是卡住了的卡片；按钮去改设置', () => {
  localStorage.setItem('agent-learning-staff', '{"id":"dragon","name":""}');
  const given = props({ view: view(2, { connected: true }), trouble: bad, reaction: 'level-01/card', model: 'deepseek-flash' }), ui = render(<GuideRail {...given} panel={details} />);
  expect(strip()?.dataset.tone).toBe('bad'); expect(strip()?.textContent).toContain('401：API key 不对'); expect(strip()?.textContent).toContain('是不是电话卡不对');
  ui.rerender(<GuideRail {...given} />); expect(screen.getByRole('alert').textContent).toContain('这通没打通：401，API key 不对'); press('打开 LLM Call 的设置'); expect(given.fix).toHaveBeenCalledWith('connection');
});
it('跑到一半停下时，卡片说停在哪个组件，按钮直接打开它的本轮详情', () => {
  const stopped = runTrouble([{ code: 'MODEL_CALL_LIMIT', message: '', severity: 'error', source: 'limit', path: [], retryable: false }], 'DeepSeek', false, String, 'LLM Call');
  const given = props({ view: view(2, { connected: true }), trouble: stopped }); render(<GuideRail {...given} />);
  const card = screen.getByRole('alert').textContent ?? ''; expect(card).toContain('这次没跑完'); expect(card).toContain('停在了“LLM Call”'); expect(card).toContain('画布上标红的“LLM Call”');
  press('打开“LLM Call”的本轮详情'); expect(given.fix).toHaveBeenCalledWith('component');
});
it('做完一个任务：顶条变绿，展开有学到了什么、再看完成页和下一个任务；邮戳在完成页里；最后一个任务去下一关', () => {
  const done = props({ view: view(1, { connected: true, hired: true }), reopenDone: vi.fn() }), ui = render(<GuideRail {...done} panel={details} />);
  expect(strip()?.dataset.tone).toBe('done'); expect(strip()?.textContent).toBe('任务 1 完成接通电话线下一个任务：回第一封信'); press('下一个任务：回第一封信'); expect(done.onward).toHaveBeenCalledTimes(1); expect(overlay()).toBeNull(); fireEvent.click(strip()!); expect(overlay()?.textContent).toContain('学到了：LLM Call 把您的话交给模型'); expect(document.querySelector('.guide-stamp')).toBeNull();
  expect(screen.getByRole('button', { name: '下一个任务：回第一封信' }).parentElement?.className).toBe('guide-finished-actions');
  press('再看一遍完成页'); expect(done.reopenDone).toHaveBeenCalledTimes(1); expect(overlay()).toBeNull(); fireEvent.click(strip()!);
  press('下一个任务：回第一封信'); expect(done.onward).toHaveBeenCalledTimes(2); expect(overlay()).toBeNull();
  const last = props({ view: view(3, { connected: true, hired: true, passed: true, finished: true }) }); ui.rerender(<GuideRail {...last} />); expect(screen.getByText('这一关通关了')).toBeTruthy(); expect(screen.queryByRole('button', { name: '再看一遍完成页' })).toBeNull(); press('进入第二关'); expect(last.onward).toHaveBeenCalledTimes(1);
});
it('缩成顶条时，这一步的按钮就在条上，点了不展开；点条上别处才展开，展开以后按钮只在引导里', () => {
  const letters = guidedLevel('compose-messages')!, at = (task: number, change: Partial<GuideSituation> = {}) => guideView(letters, { task, finished: false }, { ...situation, graph: demoGraph('compose-messages'), connected: true, hired: true, history: 4, ...change });
  const given = props({ level: letters, view: at(1, { tried: ['badge'] }), panel: details }), ui = render(<GuideRail {...given} />);
  expect(strip()?.textContent).toBe('导入 · 第 2 / 3 步换下一封，再点“运行”小满接着来了第二封信，先换上。换下一封');
  press('换下一封'); expect(given.act).toHaveBeenCalledWith('letter'); expect(overlay()).toBeNull();
  fireEvent.click(document.querySelector('.guide-strip-hint')!); expect(overlay()).toBeTruthy(); expect(strip()?.textContent).not.toContain('小满'); expect(screen.getAllByRole('button', { name: '换下一封' })).toHaveLength(1); fireEvent.click(strip()!);
  // 换好了：按钮收掉，原地写“已换好”，提示说新来的是哪封。
  const second = letters.tasks[0]!.steps[1]!.trial!.letter!.text;
  ui.rerender(<GuideRail {...given} view={at(1, { tried: ['badge'], letter: second })} />); expect(strip()?.textContent).toBe(`导入 · 第 2 / 3 步点“运行”，看她怎么答这一封新来的信：“${second}”已换好`); expect(screen.queryByRole('button', { name: '换下一封' })).toBeNull();
  ui.rerender(<GuideRail {...given} view={at(1, { tried: ['badge'], letter: second })} panel={null} />); expect(document.querySelector('.guide-letter')?.textContent).toContain(second); expect(document.querySelector('li[aria-current=step]')?.textContent).toContain('已换好');
  ui.rerender(<GuideRail {...given} view={at(1, { tried: ['badge'] })} panel={null} />); expect(document.querySelector('.guide-letter')?.textContent).not.toContain(second); expect(document.querySelector('.guide-swapped')).toBeNull();
  // 写格式这一步：自己打开设置写，没有替他填的按钮；再看一眼 JSON 是什么，演示里还有“帮我做这一步”。
  const run = vi.fn(), format = props({ level: letters, view: guideView(letters, { task: 4, finished: false, seen: ['form'] }, { ...situation, graph: demoGraph('compose-messages'), connected: true, hired: true, history: 4, tried: ['form'], seen: ['form'] }), panel: details, help: { busy: false, run } });
  ui.rerender(<GuideRail {...format} />); expect([...strip()!.querySelectorAll('.guide-step-actions button')].map(item => item.textContent)).toEqual(['JSON 是什么', '帮我做这一步']);
  press('JSON 是什么'); expect(format.showCard).toHaveBeenCalledWith('json'); press('帮我做这一步'); expect(run).toHaveBeenCalledOnce();
  // 要存聊天记录的任务，做完只有一个按钮。
  ui.rerender(<GuideRail {...props({ level: letters, view: at(2, { passed: true, seen: ['look'] }), panel: details })} />); expect([...strip()!.querySelectorAll('.guide-step-actions button')].map(item => item.textContent)).toEqual(['放进聊天记录，去下一个任务']);
});
it('先讲的一段分成几小段，一段一个 p，全都展开着；翻回去看也一样', () => {
  const letters = guidedLevel('compose-messages')!, now = { ...situation, graph: demoGraph('compose-messages'), connected: true, hired: true, history: 4 };
  const said = () => [...document.querySelectorAll('.guide-teach')[0]!.querySelectorAll('p')].map(item => item.textContent), written = (task: number) => letters.tasks[task - 1]!.teach.split('\n');
  render(<GuideRail {...props({ level: letters, view: guideView(letters, { task: 3, finished: false }, now) })} />);
  expect(said()).toEqual(written(3)); expect(said().length).toBeGreaterThan(2); expect(document.querySelector('.guide-teach details')).toBeNull();
  press('1 工牌'); expect(said()).toEqual(written(2));
});
it('卡住了，要点的按钮也在顶条上', () => {
  const given = props({ trouble: bad, panel: details }); render(<GuideRail {...given} />); press('打开 LLM Call 的设置'); expect(given.fix).toHaveBeenCalledWith('connection'); expect(overlay()).toBeNull();
});
it('LLM Call 的设置已经开着，就不放“打开 LLM Call 的设置”，顶条和卡片都一样，说明照旧；没开着照旧放；别的按钮不受影响', () => {
  const button = () => screen.queryByRole('button', { name: '打开 LLM Call 的设置' }), given = props({ trouble: bad, panel: details, settingsOpen: true }), ui = render(<GuideRail {...given} />);
  expect(strip()?.textContent).toContain('401：API key 不对'); expect(button()).toBeNull();
  fireEvent.click(strip()!); const card = within(overlay() as HTMLElement).getByRole('alert'); expect(card.textContent).toContain('这通没打通：401，API key 不对'); expect(card.textContent).toContain('重新粘贴 key'); expect(button()).toBeNull();
  // 换到“本轮详情”，或者关掉了设置：按钮又回来，顶条和卡片上都有。
  ui.rerender(<GuideRail {...given} settingsOpen={false} />); expect(within(overlay() as HTMLElement).getByRole('button', { name: '打开 LLM Call 的设置' })).toBeTruthy(); fireEvent.click(strip()!); press('打开 LLM Call 的设置'); expect(given.fix).toHaveBeenCalledWith('connection');
  const stopped = runTrouble([{ code: 'MODEL_CALL_LIMIT', message: '', severity: 'error', source: 'limit', path: [], retryable: false }], 'DeepSeek', false, String, 'LLM Call');
  ui.rerender(<GuideRail {...given} trouble={stopped} />); expect(screen.getByRole('button', { name: '打开“LLM Call”的本轮详情' })).toBeTruthy();
});
it('最后一个任务的讲解里写着运行设置里现在的次数，改了设置跟着变', () => {
  const four = guidedLevel('build-loop')!, at = (maxModelCalls: number) => props({ level: four, view: guideView(four, { task: 4, finished: false }, { ...situation, graph: demoGraph('build-loop'), connected: true, hired: true, tool: true, maxModelCalls }) });
  const last = () => [...document.querySelectorAll('.guide-teach')[0]!.querySelectorAll('p')].at(-1)!.textContent, ui = render(<GuideRail {...at(4)} />);
  expect(last()).toContain('现在最多叫她 4 次，正好够'); ui.rerender(<GuideRail {...at(3)} />); expect(last()).toContain('现在最多叫她 3 次，不够'); ui.rerender(<GuideRail {...at(6)} />); expect(last()).toContain('现在最多叫她 6 次，够了');
});
it('步骤上的按钮：接电话；最后一个任务能跳过不看', () => {
  const first = props({ view: view(1, { connected: true }) }), ui = render(<GuideRail {...first} />); press('接电话'); expect(first.act).toHaveBeenCalledWith('ring');
  const last = props({ view: view(3, { connected: true, hired: true, passed: true }) }); ui.rerender(<GuideRail {...last} />); press('不看了，收好信'); expect(last.act).toHaveBeenCalledWith('finish');
});
it('收起以后只留一个小标签，打开详情也不出顶条；出了错亮一个点；记得住', () => {
  const given = props(), ui = render(<GuideRail {...given} />); press('收起引导');
  expect(given.onHidden).toHaveBeenLastCalledWith(true); expect(document.querySelector('.guide-tab')?.textContent).toBe('引导 1/3'); expect(document.querySelector('.guide-dot')).toBeNull();
  ui.rerender(<GuideRail {...given} panel={details} />); expect(strip()).toBeNull(); expect(screen.getByTestId('details')).toBeTruthy();
  ui.rerender(<GuideRail {...given} trouble={bad} />); expect(document.querySelector('.guide-dot')).toBeTruthy();
  ui.unmount(); render(<GuideRail {...props()} />); expect(document.querySelector('.guide-tab')).toBeTruthy(); press(/展开引导/); expect(screen.getByRole('heading', { name: '接通电话线' })).toBeTruthy();
});
it('做完的任务能翻回去看，不影响现在做到哪', () => {
  render(<GuideRail {...props({ view: view(2, { connected: true }) })} />); press('1 接通电话线'); expect(screen.getByRole('heading', { name: '接通电话线' })).toBeTruthy(); press('回到现在的任务'); expect(screen.getByRole('heading', { name: '回第一封信' })).toBeTruthy();
});

it('有导入的关：第一个叫“导入”，后面从任务 1 数；导入没有跳过；问题清单在最上面，划掉的打线', () => {
  localStorage.setItem('agent-learning-staff', '{"id":"dragon","name":"小龙"}');
  const run = (key: string) => ({ id: `try-${key}`, text: `跑一次 ${key}`, hint: '', trial: { key }, help: { does: 'run' as const }, done: ({ tried }: GuideSituation) => tried.includes(key) });
  const intro = { ...level.tasks[0]!, title: '先听听她怎么答', stamp: [], learned: '', intro: true as const, steps: [run('a')] };
  const withIntro = { ...level, tasks: [intro, ...level.tasks], problems: [{ id: 'who', text: '{员工}不知道自己是谁', appears: { after: 1 }, solvedBy: 2 }] };
  const first = guideView(withIntro, { task: 1, finished: false }, situation);
  const ui = render(<GuideRail {...props({ level: withIntro, view: first })} />);
  expect(document.querySelector('.guide-trail')?.textContent).toBe('导入1 接通电话线2 回第一封信3 再来一封');
  expect(document.querySelector('.problem-list')).toBeNull();
  expect(screen.queryAllByRole('button', { name: /跳过/ })).toEqual([]);
  const later = guideView(withIntro, { task: 2, finished: false }, situation);
  ui.rerender(<GuideRail {...props({ level: withIntro, view: later, panel: details })} />);
  expect(strip()?.textContent).toContain('任务 1 · 第');
  ui.rerender(<GuideRail {...props({ level: withIntro, view: later })} />);
  expect(document.querySelector('.problem-list')?.textContent).toBe('问题清单 还有 1 件①小龙不知道自己是谁');
  ui.rerender(<GuideRail {...props({ level: withIntro, view: guideView(withIntro, { task: 3, finished: false }, situation) })} />);
  expect(document.querySelector('.problem-list s')?.textContent).toBe('小龙不知道自己是谁'); expect(document.querySelector('.problem-list h3')?.textContent).toBe('问题清单 都解决了');
});

it('前后对照：两栏并排，先前没试就写没试', () => {
  render(<BeforeAfter before={{ label: '加工牌之前', content: null, missing: '导入时没试' }} after={{ label: '加工牌之后', content: <pre>我叫小龙</pre> }} />);
  expect(screen.getByRole('region', { name: '前后对照' }).textContent).toBe('加工牌之前导入时没试加工牌之后我叫小龙');
});
it('做完的一步底下留着从运行记录里摘出来的话；次数用完的卡片按钮去运行设置', () => {
  const four = guidedLevel('build-loop')!, graph = demoGraph('call-tools');
  const record = { version: '1', runId: 'r', activations: [], controlEdges: [], modelCalls: [], toolCalls: [{ activationId: 't', invocation: { request: { id: 'c', type: 'function', function: { name: 'read_webpage', arguments: '{}' } } }, result: { status: 'success', tool_call_id: 'c', callId: 'c', value: { textContent: '头一回办转寄不收钱。\n\n单子怎么填，写在《转寄单填写说明》里，网址是 https://yizhan.example/notice/h4w8t3bn' } } }] } as unknown as NonNullable<GuideSituation['record']>;
  const now = { ...situation, graph, connected: true, hired: true, tool: true, tried: ['moving'], seen: ['output'], record };
  const spy = spies(), trouble = runTrouble([{ code: 'MODEL_CALL_LIMIT', message: '', severity: 'error', source: 'limit', path: [], retryable: false }], 'DeepSeek', false, String, '', four.failures!(5, 4));
  render(<GuideRail {...props({ level: four, view: guideView(four, { task: 1, finished: false, seen: ['output'] }, now), trouble, ...spy })} />);
  const note = document.querySelector('li[data-state=done] .guide-note')!;
  expect(note.querySelector('blockquote')?.textContent).toBe('单子怎么填，写在《转寄单填写说明》里，网址是 https://yizhan.example/notice/h4w8t3bn'); expect(note.textContent).toContain('可是没有人去取');
  const current = document.querySelector('li[aria-current=step]')!;
  expect(current.querySelector('strong')?.textContent).toBe('看看她被叫了几次');
  expect(current.textContent).toContain('找找刚取回的资料');
  expect(current.textContent).not.toContain('只有一问一答');
  expect(screen.getByText('圈数用完了，信还没回')).toBeTruthy(); press('打开运行设置'); expect(spy.fix).toHaveBeenCalledWith('limits');
});
