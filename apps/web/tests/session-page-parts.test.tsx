// @vitest-environment jsdom
// 会话页的零件：“看完了”的气泡指着谁、名单里收起来的几个、右边一栏的标签、“这次动了什么”和“判定”还空着时说什么、对照缺一边时说什么。
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionArchive } from '@agent-learning/contracts';
import type { SessionBubble, SessionCompare, SessionGuideNow } from '../src/levels/session/guide';
import { SessionChanges } from '../src/levels/session/level-09/SessionChanges';
import { NoContext } from '../src/levels/session/ContextPanel';
import { AnniversaryVerdict } from '../src/levels/session/level-11/AnniversaryLesson';
import type { AnniversaryHost, SessionSideTab } from '../src/levels/session/page';
import { levelNineGuide } from '../src/levels/session/level-09/tasks';
import { LookBubble, lookPlace } from '../src/levels/session/page/LookBubble';
import { SessionList } from '../src/levels/session/page/SessionList';
import { SessionSide, SideOpenButton, useSideTab } from '../src/levels/session/page/SessionSide';
import { SessionCompareDialog } from '../src/levels/session/SessionCompare';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
/** jsdom 不排版：给一个大小，气泡才肯出来。 */
const sized = () => { vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 30, 600, 400)); };
const archive = (parts: object = {}) => ({ session: { agentSessionId: 's', name: 'A', topic: 'practice' }, inputs: [], reports: [], evidence: [], consumptions: [], history: { groups: [], messages: [] }, ...parts }) as unknown as SessionArchive;
const named = (name: string) => screen.queryByRole('button', { name });

describe('“看完了”的气泡', () => {
  const bubble: SessionBubble = { at: 'trials', title: '两张表', lines: ['左边省得多，右边记得全。'], first: '先把两种设置都试一次。' };
  it('要看的在就指着它；还没打开，指着能打开它的按钮；在右边一栏里、栏收着，指着栏的按钮；都没有就指着整块', () => {
    const { rerender } = render(<main className="session-tab-content"><button data-look-open="trials">试两种设置</button><button data-look-open="side">上下文</button><section data-look="trials" /></main>); expect(lookPlace('trials')).toBe('here');
    rerender(<main className="session-tab-content"><button data-look-open="trials">试两种设置</button><button data-look-open="side">上下文</button></main>); expect(lookPlace('trials')).toBe('open'); expect(lookPlace('files')).toBe('around');
    rerender(<main className="session-tab-content"><button data-look-open="side">上下文</button></main>); expect(lookPlace('trials')).toBe('side'); expect(lookPlace('files')).toBe('around');
  });
  it('上一关的页面还留着、藏在底下：同名的几处里只认看得见的那一处，不拿藏着的当“在”', async () => {
    // jsdom 不排版，看不看得见照有没有 hidden 算。
    const real = Element.prototype.checkVisibility; Element.prototype.checkVisibility = function visible(this: Element) { return !this.closest('[hidden]'); };
    try {
      sized(); const level = (name: string, at: string, hidden = false) => <div hidden={hidden}><main className="session-tab-content" data-level={name}>{at === 'open' && <button data-look-open="trials">试两种设置</button>}<button data-look-open="side">上下文</button><aside className="session-side" />{at === 'here' && <section data-look="trials" />}</main></div>;
      const read = vi.fn(), scene = (before: string, now: string) => <>{level('上一关', before, true)}{level('这一关', now)}<LookBubble key={`${before}-${now}`} bubble={bubble} ready read={read} /></>, lit = () => document.querySelector('[data-coached]');
      const { rerender } = render(scene('here', 'here')); expect(lookPlace('trials')).toBe('here'); expect(await screen.findByRole('button', { name: '看完了' })).toBeTruthy(); expect(lit()!.closest('main')!.dataset.level).toBe('这一关');
      rerender(scene('here', 'open')); expect(lookPlace('trials')).toBe('open'); expect(await screen.findByText('打开“试两种设置”。')).toBeTruthy(); expect(lit()!.closest('main')!.dataset.level).toBe('这一关');
      rerender(scene('open', '')); expect(lookPlace('trials')).toBe('side'); expect(await screen.findByText('要看的在右边那一栏。')).toBeTruthy(); expect(lit()!.closest('main')!.dataset.level).toBe('这一关');
      expect(lookPlace('files')).toBe('around'); rerender(<>{level('上一关', '', true)}{level('这一关', '')}<LookBubble key="around" bubble={{ ...bubble, at: 'files' }} ready read={read} /></>); await screen.findByRole('button', { name: '看完了' }); expect((lit() as HTMLElement).dataset.level).toBe('这一关');
    } finally { if (real) Element.prototype.checkVisibility = real; else delete (Element.prototype as Partial<Element>).checkVisibility; }
  });
  it('没打开先说点哪里；要先试的没试，说先试什么，没有“看完了”；试过了才有，点它或者按 Esc 都算看过', async () => {
    sized(); const read = vi.fn(), scene = (open: boolean, ready: boolean) => <><main className="session-tab-content"><button data-look-open="trials">试两种设置</button>{open && <section data-look="trials" />}</main><LookBubble bubble={bubble} ready={ready} read={read} /></>;
    const { rerender } = render(scene(false, false)); expect(await screen.findByText('打开“试两种设置”。')).toBeTruthy(); expect(named('看完了')).toBeNull();
    rerender(scene(true, false)); expect(await screen.findByText('先把两种设置都试一次。')).toBeTruthy(); expect(named('看完了')).toBeNull();
    rerender(scene(true, true)); fireEvent.click(await screen.findByRole('button', { name: '看完了' })); expect(screen.getByText('左边省得多，右边记得全。')).toBeTruthy(); expect(read).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'Escape' }); expect(read).toHaveBeenCalledTimes(2);
  });
  it('气泡叫他点页面上的按钮：点了就算看完，气泡自己收掉；没写要点哪个的，点了还留着', async () => {
    sized(); const read = vi.fn(), scene = (until: SessionBubble['until']) => <><main className="session-tab-content"><button data-look-done="tests"><span>跑测试</span></button><button>别的</button><section data-look="files" /></main><LookBubble bubble={{ at: 'files', title: '这就是派件程序', lines: ['点“跑测试”。'], ...until ? { until } : {} }} ready read={read} /></>;
    const { rerender } = render(scene(undefined)); await screen.findByRole('button', { name: '看完了' }); fireEvent.click(screen.getByText('跑测试')); expect(read).not.toHaveBeenCalled();
    rerender(scene('tests')); fireEvent.click(screen.getByText('别的')); expect(read).not.toHaveBeenCalled(); fireEvent.click(screen.getByText('跑测试')); expect(read).toHaveBeenCalledTimes(1);
    expect(levelNineGuide.tasks[0]!.steps[0]!.bubble!.until).toBe('tests');
  });
});

describe('会话名单', () => {
  const show = (selected: string, running: string | null = null, onSelect = vi.fn()) => { render(<SessionList sessions={[{ id: 'a', name: '练习', note: '整理笔记' }, { id: 'b', name: '空的', note: '' }]} folded={{ label: count => `展开彩排和评测的 ${count} 个`, sessions: [{ id: 'r', name: '彩排', note: '上午' }] }} selected={selected} running={running} onSelect={onSelect} />); return onSelect; };
  it('名字一行、说了什么一行；一句没说的写“还是空的”；彩排和评测的平时收成一行，点开才有', () => {
    const onSelect = show('a'); expect(screen.getByRole('button', { name: /^练习/ }).textContent).toBe('练习整理笔记'); expect(screen.getByRole('button', { name: /^空的/ }).textContent).toBe('空的还是空的'); expect(named('新建会话')).toBeNull();
    expect(screen.queryByRole('button', { name: /^彩排/ })).toBeNull(); fireEvent.click(screen.getByRole('button', { name: '展开彩排和评测的 1 个' })); fireEvent.click(screen.getByRole('button', { name: /^彩排/ })); expect(onSelect).toHaveBeenCalledWith('r');
  });
  it('选中的、正在跑的在收起来的那几个里，就一直开着', () => { show('a', 'r'); expect(within(screen.getByRole('button', { name: /^彩排/ })).getByRole('img', { name: '正在运行' })).toBeTruthy(); expect((screen.getByRole('button', { name: '收起来' }) as HTMLButtonElement).disabled).toBe(true); });
});

describe('右边一栏', () => {
  function Side({ tabs, wanted, step }: { tabs: SessionSideTab[]; wanted: SessionSideTab | null; step: string }) { const side = useSideTab(tabs, wanted, step); return side.tab && <><SideOpenButton tab={side.tab} open={false} toggle={() => {}} /><SessionSide tabs={tabs} tab={side.tab} pick={side.pick} open={false} close={() => {}}>{side.tab}</SessionSide></>; }
  const on = () => screen.getByRole('tab', { selected: true }).textContent;
  it('只有一样写标题，几样排成标签；引导要看哪样就翻到哪样，学习者翻回来以后不再抢，换一步才再翻', () => {
    const { rerender } = render(<Side tabs={['context']} wanted={null} step="1" />); expect(screen.getByRole('heading', { name: '上下文' })).toBeTruthy(); expect(screen.queryByRole('tab')).toBeNull();
    rerender(<Side tabs={['changes', 'helpers', 'context']} wanted={null} step="1" />); expect(on()).toBe('这次动了什么');
    rerender(<Side tabs={['changes', 'helpers', 'context']} wanted="helpers" step="2" />); expect(on()).toBe('帮手'); fireEvent.click(screen.getByRole('tab', { name: '上下文' }));
    rerender(<Side tabs={['changes', 'helpers', 'context']} wanted="helpers" step="2" />); expect(on()).toBe('上下文'); expect(screen.getByRole('button', { name: '上下文' }).getAttribute('data-look-open')).toBe('side');
    rerender(<Side tabs={['changes', 'helpers', 'context']} wanted="helpers" step="3" />); expect(on()).toBe('帮手');
  });
  it('同一个会话又开始跑，“这次动了什么”不能继续拿上一次的改动和测试当作答案', () => {
    render(<SessionChanges archive={archive({ reports: [{ runId: 'previous' }] })} now={{} as SessionGuideNow} running />);
    expect(screen.getByText('跑完，这里就写着她动了哪些文件。')).toBeTruthy();
    expect(screen.queryByText('最后一次测试')).toBeNull();
  });
  it('还没跑过：“这次动了什么”“判定”都说怎么才会有', () => {
    render(<SessionChanges archive={archive()} now={{} as SessionGuideNow} />); expect(screen.getByText('还没跑过。跑一次，这里就写着她动了哪些文件。')).toBeTruthy(); cleanup();
    // 她正在跑头一次：不说“还没跑过”。
    render(<SessionChanges archive={archive()} now={{} as SessionGuideNow} running />); expect(screen.getByText('跑完，这里就写着她动了哪些文件。')).toBeTruthy(); expect(document.body.textContent).not.toContain('还没跑过'); cleanup();
    const { rerender } = render(<NoContext running={false} />); expect(screen.getByText('还没叫过她。跑一次，这里就写着她手里有什么、各占多少。')).toBeTruthy(); rerender(<NoContext running />); expect(screen.getByText('跑完，这里就写着她手里有什么、各占多少。')).toBeTruthy(); cleanup();
    const go = vi.fn(), host = { go, now: { setId: 'home', judging: [], practice: [], rehearsals: [], rehearsing: null } } as unknown as AnniversaryHost;
    render(<AnniversaryVerdict host={host} archive={null} />); expect(screen.getByRole('region', { name: '判定' }).textContent).toContain('还没跑完过。'); expect(screen.getByRole('region', { name: '判定' }).textContent).toContain('还没彩排过。'); cleanup();
    render(<AnniversaryVerdict host={host} archive={archive({ session: { agentSessionId: 's', name: '评测', topic: 'evaluation' } })} />); fireEvent.click(screen.getByRole('button', { name: '去“交付”' })); expect(go).toHaveBeenCalledWith('delivery');
  });
});

it('对照少一边：左边写没试过的说法，右边写还没有跑完的一次，不出错', () => {
  const compare = { before: '不压缩', after: '压缩以后', missing: '没有试过不压缩', runs: () => ({ before: null, after: null }) } as unknown as SessionCompare;
  render(<SessionCompareDialog compare={compare} now={{ archives: [] } as unknown as SessionGuideNow} close={() => {}} />);
  const dialog = screen.getByRole('dialog', { name: '对照：不压缩 和 压缩以后' }); expect(within(dialog).getByText('没有试过不压缩')).toBeTruthy(); expect(within(dialog).getByText('还没有跑完的一次')).toBeTruthy();
});
