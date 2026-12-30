// 访谈记录意见 5、6：通用的中心弹窗、新组件的介绍页、任务完成页、运行结果的“放大看”。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CANVAS_COMPONENTS } from '../../../packages/capabilities/src';
import { CenterDialog } from '../src/ui/CenterDialog';
import { ComponentIntroPage, teachingIntroPorts, useComponentIntros } from '../src/levels/guide/ComponentIntro';
import { COMPONENT_INTROS, COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { guidedLevel } from '../src/levels/canvas';
import { AgentProgress } from '../src/levels/guide/AgentMap';
import { stampLines, TaskDoneDialog } from '../src/levels/guide/TaskDone';
import { LetterResults } from '../src/levels/canvas/LetterResults';
import type { CanvasRunView } from '../src/workspace/canvas-api';
import { levelOne } from '../src/levels/canvas/level-01';
import { levelTwo } from '../src/levels/canvas/level-02';
import { levelThree } from '../src/levels/canvas/level-03';
import { levelFour } from '../src/levels/canvas/level-04';
import { sessionGuidedLevels } from '../src/levels/session/levels';

beforeEach(() => { localStorage.clear(); HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(cleanup);

const dialog = () => document.querySelector<HTMLDialogElement>('dialog[open]');

it('中心弹窗：挂上就打开，标题上面有小字，关闭按钮和 Esc 都走 close，先给写了 data-autofocus 的按钮焦点', () => {
  const close = vi.fn();
  render(<CenterDialog kicker="新组件" title="LLM Call" close={close} actions={<button type="button" data-autofocus>知道了</button>}><p>正文</p></CenterDialog>);
  expect(screen.getByRole('dialog', { name: 'LLM Call' }).textContent).toContain('新组件');
  expect(document.activeElement?.textContent).toBe('知道了');
  fireEvent.click(screen.getByRole('button', { name: '关闭' })); expect(close).toHaveBeenCalledTimes(1);
  fireEvent(dialog()!, new Event('cancel', { cancelable: true })); expect(close).toHaveBeenCalledTimes(2);
});

it('每个任务新出现的组件都有介绍页；介绍里说的端口，组件上都有', () => {
  const canvasKinds = [levelOne, levelTwo, levelThree, levelFour].flatMap(level => level.tasks.flatMap(task => task.meet ?? task.fresh));
  const sessionKinds = sessionGuidedLevels().flatMap(level => level.tasks.flatMap(task => task.opens));
  expect(canvasKinds.length).toBeGreaterThan(5); expect(sessionKinds.length).toBeGreaterThan(5);
  for (const kind of [...canvasKinds, ...sessionKinds]) expect(INTRODUCED_KINDS, kind).toContain(kind);
  for (const [kind, intro] of Object.entries(COMPONENT_INTROS)) {
    // 介绍页照画布画得出来的那张表列口（teachingIntroPorts），这里也照它查：会话关的几种、第九关起 Tool Use 多出来的“权限”都在里面。
    const component = CANVAS_COMPONENTS.find(item => item.kind === kind); expect(component, `画布上没有 ${kind}`).toBeDefined();
    const names = (direction: 'input' | 'output') => component!.ports.filter(port => port.direction === direction).map(port => port.name), inputs = names('input'), outputs = names('output');
    for (const item of intro.takes) expect(inputs, `${kind} 收 ${item.port}`).toContain(item.port);
    for (const item of intro.gives) expect(outputs, `${kind} 给 ${item.port}`).toContain(item.port);
  }
});

it('第六关介绍“检查用量”时区分执行线和数据线', () => {
  render(<ComponentIntroPage kind="context.check" ports={teachingIntroPorts('context.check', 6)} />);
  expect(document.body.textContent).toContain('只接执行线。它自己看上一次的用量，不用接数据线。');
});

it('第三、四关的 Tool Use 介绍页上没有“权限”：示意图和“收什么”都不提，第九关才有', () => {
  const page = (level: number) => { render(<ComponentIntroPage kind="tools.execute" ports={teachingIntroPorts('tools.execute', level)} />); const text = document.body.textContent!; cleanup(); return text; };
  for (const level of [3, 4]) { expect(page(level), `第 ${level} 关`).toContain('工具请求'); expect(page(level), `第 ${level} 关`).not.toContain('权限'); }
  expect(page(9)).toContain('权限：规则和档位，从权限策略来');
});

it('介绍页的端口：去掉“进入”“继续”和还没教的；别的出口标成执行线', () => {
  const tools = teachingIntroPorts('tools.execute', 4);
  expect([...tools.inputs, ...tools.outputs].map(port => port.name)).not.toContain('enter');
  expect([...tools.inputs, ...tools.outputs].map(port => port.name)).not.toContain('next');
  expect(teachingIntroPorts('llm.call', 1).inputs.length).toBeLessThan(teachingIntroPorts('llm.call', 4).inputs.length);
  expect(teachingIntroPorts('session.nextTask', 5).outputs).toEqual([{ name: 'task', control: true }, { name: 'empty', control: true }]);
});

function Intros({ due, agent = false, ready = true }: { due: readonly string[]; agent?: boolean; ready?: boolean }) {
  const intros = useComponentIntros({ due, agent, ready, ports: kind => teachingIntroPorts(kind, 4) });
  return <>{intros.dialog}<output data-testid="flash">{intros.flash.join(' ')}</output><button type="button" onClick={() => intros.show('tools.define')}>再看</button><button type="button" onClick={intros.flashed}>闪完</button></>;
}

it('第一关一开头：“Agent 是什么”和 LLM Call 的介绍合在一个弹窗里翻两页；看过一次就不再放', () => {
  const view = render(<Intros due={['llm.call']} agent />);
  expect(dialog()?.textContent).toContain('开始之前 1 / 2'); expect(screen.getByRole('heading', { name: 'Agent 是什么' })).toBeTruthy(); expect(dialog()?.textContent).toContain('Agent 是能把一件事办完的 AI');
  expect([...document.querySelectorAll('.agent-map li')].map(item => (item as HTMLElement).dataset.lit)).toEqual(['true', 'false', 'false', 'false']);
  fireEvent.click(screen.getByRole('button', { name: '下一个' })); expect(dialog()?.textContent).toContain('新组件 2 / 2'); expect(screen.getByRole('heading', { name: 'LLM Call' })).toBeTruthy(); fireEvent.click(screen.getByRole('button', { name: '知道了' }));
  expect(dialog()).toBeNull(); expect(screen.getByTestId('flash').textContent).toBe('llm.call'); view.unmount(); render(<Intros due={['llm.call']} agent />); expect(dialog()).toBeNull();
});
it('通关的弹窗里同一张图，搭好几块亮几块；第五关起没有', () => {
  const lit = (level: number) => { cleanup(); render(<AgentProgress level={level} />); return document.querySelectorAll('.agent-map li[data-lit=true]').length; };
  expect([1, 2, 3, 4, 5].map(lit)).toEqual([1, 2, 3, 4, 0]); lit(4); expect(document.body.textContent).toContain('四块都齐了'); expect(document.body.textContent).toContain('这就是 Agent');
});
it('新组件一个一页地介绍：能前后翻，看完记成看过、交出要闪的组件；看过的不再自动放，能再看一页', () => {
  const view = render(<Intros due={['tools.define', 'tools.execute']} ready={false} />);
  expect(dialog()).toBeNull();
  view.rerender(<Intros due={['tools.define', 'tools.execute']} />);
  expect(dialog()?.textContent).toContain('新组件 1 / 2');
  // 和画布上一个样子：只给数据的画成折角纸，做事的是矩形。
  const role = () => dialog()?.querySelector<HTMLElement>('.intro-specimen')?.dataset.role; expect(role()).toBe('data');
  fireEvent.click(screen.getByRole('button', { name: '下一个' })); expect(dialog()?.textContent).toContain('新组件 2 / 2'); expect(role()).toBe('act');
  fireEvent.click(screen.getByRole('button', { name: '上一个' })); expect(dialog()?.textContent).toContain('新组件 1 / 2'); expect(role()).toBe('data');
  fireEvent.click(screen.getByRole('button', { name: '下一个' })); fireEvent.click(screen.getByRole('button', { name: '知道了' }));
  expect(dialog()).toBeNull(); expect(screen.getByTestId('flash').textContent).toBe('tools.define tools.execute');
  expect(JSON.parse(localStorage.getItem(COMPONENTS_MET_KEY)!)).toEqual(['tools.define', 'tools.execute']);
  fireEvent.click(screen.getByRole('button', { name: '闪完' })); expect(screen.getByTestId('flash').textContent).toBe('');
  view.unmount(); render(<Intros due={['tools.define', 'tools.execute']} />); expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '再看' })); expect(dialog()?.textContent).toContain('组件介绍');
  fireEvent.click(screen.getByRole('button', { name: '看好了' })); expect(dialog()).toBeNull(); expect(screen.getByTestId('flash').textContent).toBe('');
});

it('本轮新增上下文和更新它的组件在同一页讲：画两张卡，从哪一张点“看介绍”都是这一页；看完两样都闪', () => {
  function Pair() { const intros = useComponentIntros({ due: ['round.append'], ready: true, ports: kind => teachingIntroPorts(kind, 4) }); return <>{intros.dialog}<output data-testid="flash">{intros.flash.join(' ')}</output><output data-testid="met">{String(intros.met('round.context'))}</output><button type="button" onClick={() => intros.show('round.context')}>看收件夹</button></>; }
  render(<Pair />); const cards = () => [...dialog()!.querySelectorAll<HTMLElement>('.intro-specimen')].map(card => [card.getAttribute('aria-label'), card.dataset.role]);
  expect(cards()).toEqual([['本轮新增上下文的样子', 'data'], ['更新本轮上下文的样子', 'act']]); expect(screen.getByRole('heading', { name: '本轮新增上下文，和更新它的组件' })).toBeTruthy(); expect(dialog()!.querySelectorAll('.intro-like p')).toHaveLength(3);
  fireEvent.click(screen.getByRole('button', { name: '知道了' })); expect(screen.getByTestId('flash').textContent).toBe('round.append round.context'); expect(screen.getByTestId('met').textContent).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: '看收件夹' })); expect(cards()).toHaveLength(2);
});

it('任务完成页：盖章（通关盖大的）、这次的回信、学到了什么；主按钮点一下就往下走，也能先留下；还进不去就写原因', () => {
  const close = vi.fn(), run = vi.fn(), next = () => screen.getByRole('button', { name: '下一个任务：回第一封信' });
  const view = render(<TaskDoneDialog title="任务 1 完成" stamp={['线通了']} last={false} reply={<pre>您好</pre>} learned="LLM Call 把您的话交给模型" onward={{ label: '下一个任务：回第一封信', run }} close={close} />);
  expect(screen.getByRole('dialog', { name: '任务 1 完成' }).textContent).toContain('任务完成');
  expect(document.querySelector<HTMLElement>('.done-stamp')?.dataset.big).toBe('false');
  const stamp = () => dialog()!.querySelector<SVGSVGElement>('.done-stamp > .postmark')!;
  expect(stamp().textContent).toBe('线通了');
  expect(stamp().getAttribute('aria-hidden')).toBe('true');
  expect(stamp().getAttribute('focusable')).toBe('false');
  expect(dialog()?.textContent).toContain('这次的回信'); expect(dialog()?.textContent).toContain('LLM Call 把您的话交给模型'); expect(document.activeElement).toBe(next());
  fireEvent.click(screen.getByRole('button', { name: '先留在这里看看' })); expect([close.mock.calls.length, run.mock.calls.length]).toEqual([1, 0]);
  fireEvent.click(next()); expect([close.mock.calls.length, run.mock.calls.length]).toEqual([2, 1]);
  view.rerender(<TaskDoneDialog title="任务 1 完成" stamp={['线通了']} last={false} onward={{ label: '下一个任务：回第一封信', run, blocked: '方案还有要改的地方' }} close={close} />);
  expect(next().hasAttribute('disabled')).toBe(true); expect(dialog()?.textContent).toContain('方案还有要改的地方');
  view.rerender(<TaskDoneDialog title="这一关通关了" stamp={stampLines('一件没落')} last onward={{ label: '进入第二关', run }} close={close} />);
  expect(document.querySelector<HTMLElement>('.done-stamp')?.dataset.big).toBe('true'); expect(dialog()?.textContent).not.toContain('学到了');
  expect([...stamp().querySelectorAll('text')].map(line => line.textContent)).toEqual(['一件', '没落']);
  // 后面没有关卡了：不放往下走的按钮，还能留下看看。
  view.rerender(<TaskDoneDialog title="这一关通关了" stamp={['毕业']} last onward={null} close={close} />); expect([...document.querySelectorAll('footer button')].map(button => button.textContent)).toEqual(['先留在这里看看']);
  expect(stampLines('')).toEqual([]);
  expect(stampLines('留下要紧的')).toEqual(['留下', '要紧的']);
  expect(stampLines('各办各的事情')).toEqual(['各办各', '的事情']);
});

it('回信按格式显示，不露出星号；登记单这类带 JSON 的照原样，一个字都不动', () => {
  const show = (text: string, compare?: { before: string; after: string; was: string | null; missing: string }) => {
    cleanup();
    render(<LetterResults run={{ runId: 'run-1', report: { outputs: { text } } } as unknown as CanvasRunView} label="来信" letter="怎么寄？" model={null} running={false} explainTokens={false} inspectModel={vi.fn()} {...(compare ? { compare } : {})}><span /></LetterResults>);
    return document.querySelector<HTMLElement>('.letter-results')!;
  };
  const letter = show('您好！\n\n1. **信封**：写好地址\n2. **邮票：**20 克以内 **1 元**\n\n每周 2~3 次，每次 1~2 封。');
  expect(letter.textContent).not.toContain('*'); expect([...letter.querySelectorAll('strong')].map(item => item.textContent)).toEqual(['信封', '邮票：', '1 元']);
  expect(letter.querySelectorAll('ol > li')).toHaveLength(2); expect(letter.querySelector('del')).toBeNull(); expect(letter.textContent).toContain('每周 2~3 次，每次 1~2 封。');
  // 对照的两栏也一样。
  const both = show('现在：**20 克**', { before: '之前', after: '之后', was: '大概 **20 克**', missing: '没试' });
  expect(both.textContent).not.toContain('*'); expect(both.querySelectorAll('.before-after-side strong')).toHaveLength(2);
  // 前后多了字、多了 ``` 都算错，所以要原样看得见；写坏了、被截断的也是。
  const form = '{\n  "destination": "码头镇",\n  "reminders": ["**别超重**"]\n}';
  for (const text of [form, `好的，登记单如下：\n${form}`, `\`\`\`json\n${form}\n\`\`\``, `登记单：${JSON.stringify(JSON.parse(form))}，请收好。`, form.slice(0, 30)]) expect(show(text).querySelector('.letter-answer > pre')?.textContent).toBe(text);
});

it('换了信、还没运行：结果里先摆出新来的这封，说已经换好了；没换的时候没有这一块', () => {
  const ui = (arrived: boolean) => <LetterResults run={null} label="来信" letter="每次寄两封。" model={null} running={false} arrived={arrived} explainTokens={false} inspectModel={vi.fn()}><span /></LetterResults>;
  const view = render(ui(false)); expect(screen.queryByRole('region', { name: '新来的信' })).toBeNull();
  view.rerender(ui(true)); const said = screen.getByRole('region', { name: '新来的信' }).textContent; expect(said).toContain('已换成新来的信'); expect(said).toContain('每次寄两封。');
});
it('运行结果能“放大看”：同一份回信放到屏幕中间', () => {
  const run = { runId: 'run-1', report: { outputs: { text: '您好，第一天开业顺利！' } } } as unknown as CanvasRunView;
  render(<LetterResults run={run} label="来信" letter="开业第一天" model="deepseek-chat" running={false} explainTokens={false} inspectModel={vi.fn()}><span /></LetterResults>);
  expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '放大看' }));
  expect(screen.getByRole('dialog', { name: '这次的回信' }).textContent).toContain('您好，第一天开业顺利！');
  expect(dialog()?.textContent).toContain('来信：开业第一天');
  expect(document.querySelector('.guide-letter-format')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '关闭' })); expect(dialog()).toBeNull();
});
it('来信开头有格式要求：运行结果和“放大看”里都折起来，各自能点开', () => {
  const { text, format } = guidedLevel('build-loop')!.tasks.at(-1)!.letter!, run = { runId: 'run-1', report: { outputs: { text: '{"cards":[]}' } } } as unknown as CanvasRunView;
  render(<LetterResults run={run} label="来信" letter={text} format={format} model={null} running={false} explainTokens={false} inspectModel={vi.fn()}><span /></LetterResults>);
  fireEvent.click(screen.getByRole('button', { name: '放大看' })); const folds = [...document.querySelectorAll<HTMLDetailsElement>('.guide-letter-format')];
  expect(folds).toHaveLength(2); expect(dialog()?.contains(folds[1]!)).toBe(true); expect(folds.map(item => item.open)).toEqual([false, false]); expect(folds.map(item => item.querySelector('p')?.textContent)).toEqual([format, format]);
  expect([...document.querySelectorAll('.letter-asked')].map(item => item.textContent)).toEqual(Array(2).fill(`来信：${text.slice(format!.length).trimStart()}`));
});
