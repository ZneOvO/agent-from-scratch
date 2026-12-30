// 走查第二轮意见 2、4、6：没跑完不显示回信；取回的网页直接看得到标题和正文；第四关的答案画成资料卡。
// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FORWARDING, FORWARDING_CHAIN } from '../../../packages/levels/src/forwarding-chain';
import { QUESTIONS } from '../src/levels/canvas/AnswerCards';
import { letterOutcome, LetterReply, LetterResults } from '../src/levels/canvas/LetterResults';
import { levelFour } from '../src/levels/canvas/level-04';
import { levelThree } from '../src/levels/canvas/level-03';
import { outputText } from '../src/levels/guide/trials';
import type { CanvasRunView } from '../src/workspace/canvas-api';
import { MessageList, PortValues, ToolCallView } from '../src/workspace/component-details/learner-views';

beforeEach(() => { localStorage.clear(); HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(cleanup);

const LETTER = '怎么寄一封信？';
const runOf = (outputs: unknown, status = 'succeeded') => ({ runId: 'run-1', status, report: { outputs } }) as unknown as CanvasRunView;
type Shown = Partial<Parameters<typeof LetterResults>[0]>;
const ui = (props: Shown) => <LetterResults run={null} label="来信" letter={LETTER} model="deepseek-flash" running={false} explainTokens={false} inspectModel={vi.fn()} {...props}><span /></LetterResults>;
const results = () => document.querySelector<HTMLElement>('.letter-results')!;
const dialog = () => document.querySelector<HTMLDialogElement>('dialog[open]');

/** 课程网页库里的一份资料，和 Tool Use 取回来的样子一样。 */
const library = (name: string) => JSON.parse(readFileSync(`apps/web/public/webpage-library/${name}.json`, 'utf8')) as { url: string; title: string; textContent: string; blocks: unknown };
const page = (name: string) => { const saved = library(name); return { requestedUrl: saved.url, finalUrl: saved.url, redirectChain: [], title: saved.title, textContent: saved.textContent, blocks: saved.blocks, fetchedAt: '2026-12-16T00:00:00.000Z', contentDigest: 'digest-1', callId: 'call-1' }; };
const fetched = (value: unknown, id = 'request-1') => ({ status: 'success', tool_call_id: id, callId: 'call-1', value });
const failed = { status: 'error', tool_call_id: 'request-1', callId: 'call-1', error: { code: 'HTTP_404', message: '网页不存在' } };
const mailing = page('cabinet-mailing-rules');
it('标题按实际产物区分请求、取回的资料、工具报错和回信', () => {
  const calls = [{ response: { message: { tool_calls: [{ id: 'read' }] } } }] as never;
  expect(letterOutcome(runOf({ result: '' }), calls).status).toBe('已提出工具请求');
  expect(letterOutcome(runOf({ result: [fetched(mailing)] }), calls).status).toBe('已取回资料');
  expect(letterOutcome(runOf({ result: [failed] }), calls).status).toBe('有资料没取到');
  expect(letterOutcome(runOf({ result: '您好' })).status).toBe('回信到了');
  expect(letterOutcome(null).status).toBe('运行完成');
});
/** 学习者不展开任何东西时，这几个字段都不该出现。 */
const FIELDS = ['status', 'tool_call_id', 'callId', 'requestedUrl', 'finalUrl', 'redirectChain', 'contentDigest', 'fetchedAt'];
/** 一份网页：标题和开头直接看得到，点一下看全文，别的字段收在“技术细节”里。 */
function expectPage(area: HTMLElement) {
  const shown = area.querySelector<HTMLElement>('.fetched-page')!, body = () => shown.querySelector('.fetched-page-text')!.textContent!;
  expect(within(shown).getByRole('heading', { name: '寄信须知' })).toBeTruthy(); expect(body()).toContain('一封平信最重 20 克');
  for (const field of FIELDS) expect(shown.textContent, field).not.toContain(field);
  expect(body()).not.toContain('寄错了怎么办'); expect(body().length).toBeLessThan(mailing.textContent.length / 2);
  const more = within(shown).getByRole('button', { name: `看全文（共 ${mailing.textContent.length} 个字）` }); expect(more.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(more); expect(body()).toBe(mailing.textContent); expect(more.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(within(shown).getByRole('button', { name: '收起' })); expect(body()).not.toContain('寄错了怎么办');
  const details = shown.querySelector<HTMLDetailsElement>('.fetched-page-tech')!; expect(details.open).toBe(false); expect(details.querySelector('summary')!.textContent).toBe('技术细节');
  details.open = true; fireEvent(details, new Event('toggle')); expect(details.textContent).toContain('requestedUrl'); expect(details.textContent).toContain('redirectChain');
}

describe('没跑完不显示回信', () => {
  it.each(['queued', 'running'])('还在跑（%s）：跑完的组件先交了东西，也只说“正在等回信”，不拿客人的信当回信', status => {
    const view = render(ui({ run: runOf({ text: LETTER }, status), running: true }));
    for (const running of [true, false]) {
      view.rerender(ui({ run: runOf({ text: LETTER }, status), running }));
      expect(results().textContent).toBe('正在等回信回答到了就显示在这里。'); expect(results().querySelector('.letter-answer')).toBeNull(); expect(screen.queryByRole('button', { name: '放大看' })).toBeNull();
    }
    view.rerender(ui({ run: runOf({ result: '装进信封，写好地址。' }) })); expect(results().querySelector('.letter-answer')!.textContent).toContain('装进信封，写好地址。'); expect(results().textContent).not.toContain('正在等回信');
  });
  it('有前后对照的任务也一样：跑完才并排放', () => {
    const compare = { before: '之前', after: '之后', was: '上一次的回信', missing: '没试' }, view = render(ui({ run: runOf({ text: LETTER }, 'running'), running: true, compare }));
    expect(results().textContent).toContain('正在等回信'); expect(document.querySelector('.before-after')).toBeNull();
    view.rerender(ui({ run: runOf({ result: '这一次的回信' }), compare })); expect(document.querySelector('.before-after')!.textContent).toContain('这一次的回信');
  });
  it.each(['failed', 'cancelled', 'interrupted'])('半路停下（%s）：没走到出口就说没有得到回答；走到了出口的照样显示', status => {
    const view = render(ui({ run: runOf({ text: LETTER }, status) })); expect(results().textContent).toContain('这次运行没有得到回答。'); expect(results().querySelector('.letter-answer')).toBeNull();
    view.rerender(ui({ run: runOf({ result: '装进信封，写好地址。' }, status) })); expect(results().querySelector('.letter-answer')!.textContent).toContain('装进信封，写好地址。');
  });
  it('“放大看”开着时又运行一次：弹窗关掉，不留上一次的回信', () => {
    const view = render(ui({ run: runOf({ result: '上一次的回信' }) })); fireEvent.click(screen.getByRole('button', { name: '放大看' })); expect(dialog()!.textContent).toContain('上一次的回信');
    view.rerender(ui({ run: runOf({ text: LETTER }, 'running'), running: true })); expect(dialog()).toBeNull();
    view.rerender(ui({ run: runOf({ result: '这一次的回信' }) })); expect(dialog()).toBeNull(); expect(results().textContent).toContain('这一次的回信');
  });
});

describe('取回的资料直接看得到', () => {
  const run = runOf({ result: [fetched(mailing)] });
  it('运行结果和“放大看”：标题、正文直接显示，不说是模型的回复', () => {
    render(ui({ run })); expect(results().querySelector('.letter-answer > small')!.textContent).toBe('工具取回的资料'); expect(results().textContent).not.toContain('deepseek-flash'); expectPage(results());
    fireEvent.click(screen.getByRole('button', { name: '放大看' })); expectPage(dialog()!);
    expect(dialog()!.querySelector('h2')?.textContent).toBe('工具取回的资料');
  });
  it('第三关任务 3 的对照：栏头只写“没查资料时”“查到的原文”，不替她断定猜没猜；原文那边不标模型', () => {
    const { before, after } = levelThree.tasks[3]!.compare!, was = '一般信件在 50 克以内。';
    render(<LetterReply run={run} model="deepseek-flash" compare={{ before, after, was, missing: '没试' }} />);
    const [left, right] = [...document.querySelectorAll<HTMLElement>('.before-after-side')]; expect(document.querySelectorAll('.before-after-side')).toHaveLength(2);
    expect(left!.querySelector('small')!.textContent).toBe('没查资料时'); expect(left!.textContent).toContain(was); expect(right!.querySelector('small')!.textContent).toBe('查到的原文'); expect(document.body.textContent).not.toMatch(/猜/); expect(document.body.textContent).not.toContain('deepseek-flash'); expectPage(right!);
    // 她老实说打不开链接，栏头也说得通。导入那次跳过了，就写没跑。右边那一栏窄，顺序也不变：之前是她说的话，不是一长篇原文。
    cleanup(); render(<LetterReply narrow run={run} model={null} compare={{ before, after, was: '我打不开链接，没法告诉您。', missing: '没试' }} />); expect([...document.querySelectorAll('.before-after-side')].map(side => side.querySelector('small')?.textContent)).toEqual(['没查资料时', '查到的原文']); expect(document.querySelector('details.before-after-side')).toBeNull();
    cleanup(); render(<LetterReply run={run} model={null} compare={{ before, after, was: null, missing: '导入那次没跑' }} />); expect(document.body.textContent).toContain('导入那次没跑');
  });
  it('第四关任务 1 的对照：左边第三关没查那次，右边这一次，下面照抄资料里那一句；第三关没留下记录，左边就说没有', () => {
    const { before, after, missing, source } = levelFour.tasks[1]!.compare!, reply = runOf({ result: '一封平信最重 20 克。' }), quote = () => document.querySelector('.compare-source')!.textContent;
    const show = (was: string | null) => { cleanup(); render(<LetterReply run={reply} model="deepseek-flash" compare={{ before, after, was, missing: missing!, source: source! }} />); return [...document.querySelectorAll<HTMLElement>('.before-after-side')].map(side => side.textContent!); };
    const guessed = show('一般在 50 克以内。'); expect(guessed[0]).toContain('第三关没查那次'); expect(guessed[0]).toContain('一般在 50 克以内。'); expect(guessed[1]).toContain('这一次'); expect(guessed[1]).toContain('一封平信最重 20 克。');
    expect(quote()).toMatch(/《寄信须知》里写着：一封平信最重 20 克。.*超过 60 克.*按包裹寄/);
    const none = show(null); expect(none[0]).toContain('第三关那次没有留下记录'); expect(none[1]).toContain('一封平信最重 20 克。'); expect(quote()).toContain('寄信须知');
  });
  it('第四关最后的对照：导入那次存下来的是取回的资料，存的时候截断了也照样显示标题和正文', () => {
    const { before, after } = levelFour.tasks.at(-1)!.compare!, reply = { result: JSON.stringify({ cards: [{ title: '搬家转寄办法', sourceUrl: FORWARDING.move.url, notes: '头一回免费。', answers: { forwardMonths: 3 } }] }) };
    const show = (was: string) => { cleanup(); render(<LetterReply run={runOf(reply)} model="deepseek-flash" compare={{ before, after, was, missing: '没试' }} />); return [...document.querySelectorAll<HTMLElement>('.before-after-side')]; };
    const whole = show(outputText({ result: [fetched(mailing)] })!); expect(whole[0]!.querySelector('h4')!.textContent).toBe('寄信须知'); for (const field of FIELDS) expect(whole[0]!.textContent, field).not.toContain(field);
    expect(whole[0]!.querySelector('small')!.textContent).toBe('导入那次'); expect(whole[1]!.querySelector('.answer-cards')).toBeTruthy(); expect(whole[1]!.textContent).toContain('deepseek-flash');
    // 正文读到一半断了：读得出多少显示多少，不说有多少个字。
    const text = JSON.stringify({ result: [fetched(mailing)] }, null, 2), cut = show(text.slice(0, text.indexOf('什么时候交信')))[0]!;
    expect(cut.querySelector('h4')!.textContent).toBe('寄信须知'); expect(cut.textContent).toContain('一封平信最重 20 克'); fireEvent.click(within(cut).getByRole('button', { name: '看存下来的全部' })); expect(cut.querySelector('.fetched-page-text')!.textContent).toMatch(/送信员认得每一条街。\s*……$/);
    // 先前存的是她的回信：照原样当回信显示。
    expect(show('我猜要 3 个月。')[0]!.querySelector('.fetched-page')).toBeNull();
  });
  it('第四关最后的对照，右边那一栏：这一次的资料卡在上面，导入那次收成一行，点一下展开；“放大看”照旧左边之前、右边这一次', () => {
    const { before, after } = levelFour.tasks.at(-1)!.compare!, moving = page('notice-q7k2m9xd'), was = outputText({ result: [fetched(moving)] })!, reply = { result: JSON.stringify({ cards: [{ title: '搬家转寄办法', sourceUrl: FORWARDING.move.url, notes: '头一回免费。', answers: { forwardMonths: 3 } }] }) };
    render(ui({ run: runOf(reply), compare: { before, after, was, missing: '没试' } })); const sides = (area: Element) => [...area.querySelectorAll<HTMLElement>('.before-after-side')];
    const [now, earlier] = sides(results()); expect(now!.dataset.side).toBe('after'); expect(now!.querySelector('small')!.textContent).toBe('这一次（deepseek-flash）'); expect(now!.querySelector('.answer-cards')).toBeTruthy();
    const fold = earlier as HTMLDetailsElement; expect(fold.tagName).toBe('DETAILS'); expect(fold.dataset.side).toBe('before'); expect(fold.open).toBe(false); expect(fold.querySelector('summary')!.textContent).toBe('导入那次：只取回《搬家转寄办法》一份'); expect(fold.querySelector('.fetched-page h4')!.textContent).toBe('搬家转寄办法');
    fireEvent.click(screen.getByRole('button', { name: '放大看' })); expect(sides(dialog()!).map(side => [side.tagName, side.querySelector('small')!.textContent])).toEqual([['DIV', '导入那次'], ['DIV', '这一次（deepseek-flash）']]);
    // 存的时候截断了也认得出是哪一份；取回两份就都写上；没取到的说没取回。
    const line = (saved: string) => { cleanup(); render(ui({ run: runOf(reply), compare: { before, after, was: saved, missing: '没试' } })); return results().querySelector('details.before-after-side > summary')?.textContent; };
    expect(line(was.slice(0, was.length - 60))).toBe('导入那次：只取回《搬家转寄办法》一份'); expect(line(outputText({ result: [fetched(moving), fetched(mailing, 'request-2')] })!)).toBe('导入那次：取回《搬家转寄办法》《寄信须知》'); expect(line(outputText({ result: [fetched(moving), fetched(moving, 'request-2')] })!)).toBe('导入那次：只取回《搬家转寄办法》一份'); expect(line(outputText({ result: [failed] })!)).toBe('导入那次：没取回资料');
    // 之前那次是她的回信，不是原文：两栏照旧，之前的在前面。
    expect(line('我猜要 3 个月。')).toBeUndefined(); expect(sides(results()).map(side => side.dataset.side)).toEqual(['before', 'after']);
  });
  it('Tool Use 和实际输出的“本轮详情”、递给模型的工具结果，都一样显示', () => {
    const request = { id: 'request-1', type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url: mailing.requestedUrl }) } };
    type Call = Parameters<typeof ToolCallView>[0]['call'];
    const view = render(<ToolCallView call={{ invocation: { request }, result: fetched(mailing) } as unknown as Call} />); expect(view.container.textContent).toContain('工具请求：read_webpage'); expectPage(view.container);
    view.rerender(<ToolCallView call={{ invocation: { request }, result: failed } as unknown as Call} />); expect(screen.getByRole('alert').textContent).toBe('工具执行失败：网页不存在'); expect(view.container.textContent).not.toContain('读到的内容');
    cleanup(); expectPage(render(<PortValues values={{ toolResults: [fetched(mailing)] }} empty="没有" />).container);
    cleanup(); expectPage(render(<MessageList messages={[{ role: 'tool', tool_call_id: 'request-1', content: JSON.stringify(mailing) }]} />).container);
    cleanup(); render(<MessageList messages={[{ role: 'tool', tool_call_id: 'request-1', content: JSON.stringify({ error: failed.error }) }]} />); expect(screen.getByRole('alert').textContent).toBe('工具执行失败：网页不存在');
  });
  it('短的不折；没有取到的说明原因；取回的不是网页，照原样排开', () => {
    render(ui({ run: runOf({ result: [fetched({ ...mailing, title: '便条', textContent: '今天不开门。' }), { ...failed, tool_call_id: 'request-2' }, fetched({ count: 3 }, 'request-3')] }) }));
    const pages = [...document.querySelectorAll<HTMLElement>('.fetched-page')]; expect(pages).toHaveLength(3); expect(pages[0]!.textContent).toContain('今天不开门。'); expect(pages[0]!.querySelector('button')).toBeNull();
    expect(within(pages[1]!).getByRole('alert').textContent).toBe('工具执行失败：网页不存在'); expect(pages[2]!.textContent).toContain('count');
  });
});

describe('第四关的答案画成资料卡', () => {
  const cards = FORWARDING_CHAIN.map(item => ({ title: item.name, sourceUrl: item.url, notes: `《${item.name}》的摘要`, answers: Object.fromEntries(item.facts.map(fact => [fact.field, fact.answer])) }));
  const reply = JSON.stringify({ cards });
  it('一份资料一张卡：标题、摘要，一行一个答案，用人话问，真假写“可以／不可以”；原始的 JSON 收着', () => {
    render(ui({ run: runOf({ result: reply }) }));
    const list = [...screen.getByRole('list', { name: '资料卡' }).children]; expect(list.map(item => item.querySelector('h4')!.textContent)).toEqual(['搬家转寄办法', '转寄单填写说明', '转寄续办办法']); expect(list[0]!.textContent).toContain('《搬家转寄办法》的摘要');
    expect(list.map(item => [...item.querySelectorAll('dl > div')].map(row => row.textContent))).toEqual([
      ['转寄管几个月：3 个月', '头一回转寄能不能免费办：可以'],
      ['转寄单要在搬家前几天交：2 天', '转寄单能不能托人代交：不可以'],
      ['续办一次几元：2 元', '过了期还能不能续办：不可以'],
    ]);
    for (const item of list) for (const word of ['answers', 'true', 'false', 'sourceUrl', 'https://', '{']) expect(item.textContent, word).not.toContain(word);
    const raw = document.querySelector<HTMLDetailsElement>('.answer-cards details')!; expect(raw.open).toBe(false); expect(raw.querySelector('summary')!.textContent).toBe('看原始的 JSON'); expect(raw.querySelector('pre')!.textContent).toBe(reply);
    fireEvent.click(screen.getByRole('button', { name: '放大看' })); expect(within(dialog()!).getByRole('list', { name: '资料卡' }).children).toHaveLength(3);
  });
  it('信里问的每一项都写成了一句问话；她多写了没问的，照项名显示', () => {
    expect(Object.keys(QUESTIONS).sort()).toEqual(FORWARDING_CHAIN.flatMap(item => item.facts.map(fact => fact.field)).sort());
    render(ui({ run: runOf({ result: JSON.stringify({ cards: [{ title: '甲', notes: '乙', answers: { forwardMonths: '3 个月', other: 5 } }, { title: '丙', notes: '丁', answers: {} }] }) }) }));
    expect([...document.querySelectorAll('.answer-cards dl > div')].map(row => row.textContent)).toEqual(['转寄管几个月：3 个月', 'other：5']); expect(document.querySelector('.answer-cards')!.textContent).toContain('这张卡里没写答案。');
  });
  it('格式不对的照旧显示原文，一个字都不动；第二关的登记单还是 JSON', () => {
    const wrong = [`好的，资料卡如下：\n${reply}`, `\`\`\`json\n${reply}\n\`\`\``, reply.slice(0, -5), JSON.stringify({ cards: [] }), JSON.stringify({ cards: [{ ...cards[0], notes: '' }] }), JSON.stringify({ cards: [{ ...cards[0], answers: [3] }] }), JSON.stringify({ cards: [{ ...cards[0], answers: { forwardMonths: null } }] }), JSON.stringify({ destination: '码头镇', timesPerWeek: 3 })];
    for (const text of wrong) { cleanup(); render(ui({ run: runOf({ result: text }) })); expect(document.querySelector('.answer-cards'), text).toBeNull(); expect(document.querySelector('.letter-answer > pre')!.textContent).toBe(text); }
  });
});
