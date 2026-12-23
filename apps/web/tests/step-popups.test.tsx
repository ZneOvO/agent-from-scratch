// @vitest-environment jsdom
// 步骤上的弹窗：讲概念的卡片、“看这里”的气泡、填工牌的气泡、演示里替人写进组件以后的反馈（docs/plans/browser-only/guide-popups-spec.md）。
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { guidedLevel } from '../src/levels/canvas';
import type { GuideStep } from '../src/levels/canvas/guide';
import { ToolTour } from '../src/levels/canvas/ToolTour';
import { useStepPopups, useWritten } from '../src/levels/canvas/use-step-popups';
import { coachSeen } from '../src/ui/coach-tour';

beforeEach(() => { localStorage.clear(); HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const steps = guidedLevel('compose-messages')!.tasks[3]!.steps, step = (id: string) => steps.find(item => item.id === id)!;
const seen = vi.fn();
function Page({ step, ready = true, reply = true, shown = reply ? 'ready' : null, turn = null, children }: { step: GuideStep; ready?: boolean; reply?: boolean; shown?: 'ready' | 'unread' | null; turn?: number | null; children?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), popups = useStepPopups({ step, ready, root, shown, turn, staff: '小白', seen });
  return <div ref={root} data-open={popups.open} data-read={popups.read !== null}>{children}{reply && <div className="letter-results"><div className="letter-answer">{'{"地址":"码头镇"}'}</div></div>}<button type="button" onClick={() => popups.showCard('json')}>JSON 是什么</button>{popups.popup}</div>;
}
const title = () => screen.queryByRole('dialog')?.querySelector('h2, h4')?.textContent ?? null, press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('登记单刚跑出来先看她写的，点“看完了”才讲 JSON；看过一次不再自动出，能再打开', async () => {
  const view = render(<Page step={step('read-form')} />);
  await waitFor(() => expect(title()).toBe('她自己编的格式')); expect(document.querySelector('.letter-answer')?.hasAttribute('data-coached')).toBe(true); expect(document.querySelector('[data-open]')?.getAttribute('data-open')).toBe('false');
  press('看完了'); expect(seen).toHaveBeenCalledExactlyOnceWith('form');
  view.rerender(<Page step={step('format')} />); expect(title()).toBe('JSON 是什么'); expect(document.querySelector('[data-open]')?.getAttribute('data-open')).toBe('true');
  for (const word of ['给程序看的登记单', '程序照着名字去取，不会认错', '程序分不清哪句是地址', '每周：3 次', '"timesPerWeek": 3', '三条寄信提醒']) expect(screen.getByRole('dialog').textContent).toContain(word);
  press('知道了'); expect(title()).toBeNull(); press('JSON 是什么'); expect(title()).toBe('JSON 是什么'); press('知道了');
  view.unmount(); render(<Page step={step('format')} />); expect(title()).toBeNull();
});
it('Esc 也算看完，不会收了就叫不回来；结果没开着、正在运行就不出', async () => {
  seen.mockClear(); const view = render(<Page step={step('read-form')} />); await waitFor(() => expect(title()).toBe('她自己编的格式')); fireEvent.keyDown(document.body, { key: 'Escape' }); expect(seen).toHaveBeenCalledExactlyOnceWith('form');
  view.unmount(); const closed = render(<Page step={step('read-form')} reply={false} />); expect(title()).toBeNull();
  closed.rerender(<Page step={step('format')} ready={false} />); expect(title()).toBeNull();
});
const of = (levelId: string, task: number, id: string) => guidedLevel(levelId)!.tasks[task - 1]!.steps.find(item => item.id === id)!;
/** 藏着的配置页和开着的“本轮详情”，跟真页面一样都在。 */
const details = (body: ReactNode) => <><section className="detail-body" hidden><ol className="detail-messages"><li>配置页里的</li></ol></section><section className="detail-body">{body}</section></>;
const coached = () => document.querySelector('[data-coached]');

it('“本轮详情”打开就指着要看的那一块；记录没读到、画法不一样，也能点“看完了”往下走', async () => {
  seen.mockClear(); const look = of('compose-messages', 2, 'look'), view = render(<Page step={look} reply={false} shown="ready">{details(<ol className="detail-messages"><li>系统提示</li></ol>)}</Page>);
  await waitFor(() => expect(title()).toBe('这回是两条消息')); expect(coached()?.textContent).toBe('系统提示'); expect(document.querySelector('[data-read]')?.getAttribute('data-read')).toBe('true');
  press('看完了'); expect(seen).toHaveBeenCalledExactlyOnceWith('look');
  view.unmount(); const unread = render(<Page step={look} reply={false} shown="unread">{details('读不到运行记录')}</Page>); await waitFor(() => expect(title()).toBe('没读到这次的记录')); expect(coached()?.className).toBe('detail-body'); expect(screen.getByRole('button', { name: '看完了' })).toBeTruthy();
  unread.unmount(); render(<Page step={look} reply={false} shown="ready">{details('开发信息')}</Page>); await waitFor(() => expect(title()).toBe('这回是两条消息')); expect(coached()?.className).toBe('detail-body');
});
it('第四关要看第 2 次：没切过去先指着那个按钮，没有“看完了”；切过去才指着她请求的网址', async () => {
  const step = of('build-loop', 3, 'see-second'), turns = <><div className="detail-activations"><button type="button">第 1 次</button><button type="button">第 2 次</button></div><section><ol className="detail-messages"><li>信</li></ol><ol className="detail-messages"><li><p className="detail-tool-request">请求工具</p></li></ol></section></>;
  const view = render(<Page step={step} reply={false} shown="ready" turn={1}>{details(turns)}</Page>);
  await waitFor(() => expect(title()).toBe('先点这里')); expect(coached()?.textContent).toBe('第 2 次'); expect(screen.queryByRole('button', { name: '看完了' })).toBeNull(); expect(document.querySelector('[data-read]')?.getAttribute('data-read')).toBe('false');
  view.rerender(<Page step={step} reply={false} shown="ready" turn={2}>{details(turns)}</Page>); await waitFor(() => expect(title()).toBe('第二次请求的网址')); await waitFor(() => expect(coached()?.className).toBe('detail-tool-request'));
});
it('第四关任务 1 最后一步：切到“第 2 次”才算看，说清后面多了哪两条', async () => {
  const step = of('build-loop', 2, 'see-seen'), turns = <><div className="detail-activations"><button type="button">第 1 次</button><button type="button">第 2 次</button></div><section><ol className="detail-messages"><li>信</li><li>工具请求</li><li>寄信须知</li></ol></section></>;
  const view = render(<Page step={step} reply={false} shown="ready" turn={1}>{details(turns)}</Page>); await waitFor(() => expect(title()).toBe('先点这里')); expect(coached()?.textContent).toBe('第 2 次');
  view.rerender(<Page step={step} reply={false} shown="ready" turn={2}>{details(turns)}</Page>); await waitFor(() => expect(title()).toBe('后面多了两条')); expect(screen.getByRole('dialog').textContent).toContain('她的工具请求，和工具结果，也就是取回的《寄信须知》');
  seen.mockClear(); press('看完了'); expect(seen).toHaveBeenCalledExactlyOnceWith('second-seen');
});
it('写工牌时旁边放着要照抄的那句，能复制；写好了自己收；点“知道了”先收着，关掉再打开又提醒', async () => {
  const writeText = vi.fn(async () => {}); vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
  const step = of('compose-messages', 2, 'name'), field = <textarea aria-label="系统提示" defaultValue="" />, view = render(<Page step={step} reply={false}>{field}</Page>);
  await waitFor(() => expect(title()).toBe('写一句她是谁')); expect(screen.getByRole('dialog').textContent).toContain('你叫小白，在 AI 驿站接待客人。');
  press('复制'); await screen.findByRole('button', { name: '已复制' }); expect(writeText).toHaveBeenCalledWith('你叫小白，在 AI 驿站接待客人。');
  press('知道了'); await waitFor(() => expect(title()).toBeNull()); view.rerender(<Page step={step} reply={false} />); await new Promise(resolve => setTimeout(resolve, 60)); view.rerender(<Page step={step} reply={false}>{field}</Page>); await waitFor(() => expect(title()).toBe('写一句她是谁'));
  fireEvent.change(screen.getByLabelText('系统提示'), { target: { value: '你叫小白' } }); await waitFor(() => expect(title()).toBeNull()); vi.unstubAllGlobals();
});
it.each([
  ['compose-messages', 4, 'format', '把格式接在后面', '接在原来的话后面，另起一行。原来写的都留着。', '你叫小白。说话客气一点。'],
  ['call-tools', 1, 'clear-format', '换掉登记单的格式', '您自己加过别的规矩，就留着', '你叫小白。只输出一个 JSON 对象。说话客气一点。'],
] as const)('%s 的格式由学习者自己改：气泡贴着那一栏，写着怎么改、整段话和“复制”；字一个没动，改对了自己收', async (levelId, task, id, heading, how, old) => {
  const writeText = vi.fn(async () => {}); vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } })); localStorage.setItem('agent-learning-coach', '{}');
  const step = of(levelId, task, id), copy = step.tip!.copy!.replaceAll('{员工}', '小白'); render(<Page step={{ ...step, card: undefined } as unknown as GuideStep} reply={false}><textarea aria-label="系统提示" defaultValue={old} /></Page>);
  const field = screen.getByLabelText('系统提示') as HTMLTextAreaElement;
  await waitFor(() => expect(title()).toBe(heading)); expect(coached()).toBe(field); for (const word of [how, copy]) expect(screen.getByRole('dialog').textContent).toContain(word);
  press('复制'); await screen.findByRole('button', { name: '已复制' }); expect(writeText).toHaveBeenCalledWith(copy); expect(field.value).toBe(old);
  // 自己写的那句留着，格式改对了，气泡就收。
  fireEvent.change(field, { target: { value: id === 'format' ? `${old}\n${copy}` : `${copy}说话客气一点。` } }); await waitFor(() => expect(title()).toBeNull()); expect(field.value).toContain('说话客气一点。'); vi.unstubAllGlobals();
});
it('“能提出工具请求”那一项：没勾提醒，勾上就收', async () => {
  render(<Page step={of('call-tools', 2, 'capability')} reply={false}><label data-coach="toolCalls"><input type="checkbox" />能提出工具请求</label></Page>);
  await waitFor(() => expect(title()).toBe('勾上这一项')); fireEvent.click(screen.getByRole('checkbox')); await waitFor(() => expect(title()).toBeNull());
});
it.each([['call-tools', 5, 'chain-tool'], ['build-loop', 2, 'chain-loop']] as const)('%s 接执行线之前先讲两种线：没看过才弹，关掉就记下，第二次不再弹', (levelId, task, id) => {
  const step = of(levelId, task, id), view = render(<Page step={step} reply={false} />); expect(title()).toBe('数据线和执行线');
  const words = screen.getByRole('dialog').textContent!; for (const line of ['管“接下来轮到谁”', '以前先后是系统看着数据线替您排的', '只有做事的组件接执行线']) expect(words).toContain(line);
  expect(coachSeen('card-wires', false)).toBe(false); press('知道了'); expect(title()).toBeNull(); expect(coachSeen('card-wires', false)).toBe(true);
  view.unmount(); render(<Page step={step} reply={false} />); expect(title()).toBeNull();
});
it('工具定义窗口：没确认过第一次打开自动逐栏介绍，确认过就不出，能重看', async () => {
  function Window({ confirmed }: { confirmed: boolean }) { const dialog = useRef<HTMLDivElement>(null); return <div ref={dialog}><ToolTour dialog={dialog} confirmed={confirmed} />{['tool-description', 'tool-type', 'tool-required', 'tool-parameter'].map(key => <label key={key} data-coach={key}>{key}</label>)}</div>; }
  const view = render(<Window confirmed={false} />); await waitFor(() => expect(title()).toBe('工具用途')); expect(screen.getByRole('dialog').textContent).toContain('1 / 4');
  for (const name of ['网址参数的类型', '网址必须填写', '网址参数说明']) { press('下一栏'); expect(title()).toBe(name); } press('知道了'); expect(title()).toBeNull(); view.unmount();
  localStorage.clear(); render(<Window confirmed />); expect(title()).toBeNull(); press('逐栏介绍'); await waitFor(() => expect(title()).toBe('工具用途'));
});
it('写进组件以后说一句，圈三秒就收', () => {
  vi.useFakeTimers();
  function Written() { const written = useWritten(); return <><button type="button" onClick={() => written.show('badge')}>帮我做这一步</button><i data-spot={written.spot?.nodeId ?? ''}>{written.spot?.label}</i>{written.toast(372)}</>; }
  render(<Written />); const spot = () => document.querySelector('i')!, said = () => screen.getByRole('status').textContent;
  expect([spot().dataset.spot, said()]).toEqual(['', '']); press('帮我做这一步'); expect([spot().dataset.spot, spot().textContent, said()]).toEqual(['badge', '已写进这里，双击能看', '已写进工牌']);
  act(() => { vi.advanceTimersByTime(3000); }); expect([spot().dataset.spot, said()]).toEqual(['', '']);
});
