// @vitest-environment jsdom
// 第十关任务 1 的“对照”：她手里的东西。每一种情形都用真的本地后端跑出记录，只有模型是假线路，意见簿读课程网页库里的快照。
// 看的是：条数、哪几本、各占多少照不照记录，那几句总结成不成立，帮手手里的打不打得开。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { Message, SolutionSpec } from '@agent-learning/contracts';
import { createFetchTransport } from '../../../packages/integrations/src/fetch-transport';
import { createHost } from '../../../packages/integrations/src/host';
import { createSnapshotWebpageSource } from '../../../packages/integrations/src/webpage-library';
import { wireFetch } from '../../../packages/integrations/testing';
import { codingReference } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { HELPER_EXAMPLES, rosterPlacement, withRosterSettings } from '../../../packages/levels/src/roster-settings';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { SUBAGENTS_INPUTS, subagentsReference } from '../../../packages/levels/src/subagents-level';
import { YEAR_END_BOOKS, YEAR_END_MATERIALS, YEAR_END_SLUGS } from '../../../packages/levels/src/year-end';
import type { YearEndSlug } from '../../../packages/levels/src/year-end';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { WireStep } from '../../../tests/fixtures/level05/page';
import { diskLibrary } from './demo-fixture';
import type { SessionGuideNow, SessionRunRef } from '../src/levels/session/guide';
import { handsCompare, peekEntries, saidText } from '../src/levels/session/level-10/hands';
import { HandsCompareDialog } from '../src/levels/session/level-10/HandsCompare';
import { runWorkbench } from '../src/levels/session/level-10/helper-runs';
import { levelTenGuide } from '../src/levels/session/level-10/tasks';

beforeAll(async () => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute('open'); };
  post = await open(); alone = await post.run('导入', aloneFull); together = await post.run('任务 1', hired);
}, 60_000);
afterEach(() => { cleanup(); helper = threeRows; });
afterAll(() => post.close());

const MATOU: YearEndSlug = 'matou-book', SHANJIAO: YearEndSlug = 'shanjiao-book', HEWAN: YearEndSlug = 'hewan-book', READER = HELPER_EXAMPLES.reader;
const url = (slug: YearEndSlug) => YEAR_END_MATERIALS[slug].url, size = (slug: YearEndSlug) => YEAR_END_BOOKS[slug].entries.length;
/** 第九关通过的方案，走到第十关第 1 轮：一张读书的卡，同时 1 个。without 是导入时的：还没有帮手。 */
const passed = (): SolutionSpec => codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5);
const hiring = () => subagentsReference(passed(), 1);

const say = (text: string, input: number, extra: Partial<WireStep> = {}): WireStep => ({ text, usage: { input, output: 100 }, ...extra });
const read = (input: number, ...slugs: YearEndSlug[]): WireStep => ({ tools: slugs.map(slug => ({ name: 'read_webpage', arguments: { url: url(slug) } })), usage: { input, output: 60 } });
const slip = (...slugs: YearEndSlug[]) => ({ name: 'delegate', arguments: { helper: READER.name, task: `读${slugs.map(slug => `《${YEAR_END_MATERIALS[slug].name}》：${url(slug)} `).join('、')}。每本挑出客人提得最多的三件事，写上提了几次。` } });
const send = (input: number, ...slips: ReturnType<typeof slip>[]): WireStep => ({ tools: slips, usage: { input, output: 90 } });
/** 帮手交回的三行。 */
const rows = (...slugs: YearEndSlug[]) => slugs.flatMap(slug => YEAR_END_MATERIALS[slug].topics.map((topic, index) => `${index + 1}. ${topic.label}，${topic.count} 次`)).join('\n');

/** 每本一个帮手，读完交回三行。 */
const threeRows = (task: string, turn: number): WireStep => { const slug = YEAR_END_SLUGS.find(item => task.includes(url(item)))!; return turn ? say(rows(slug), 6800) : read(500, slug); };
/** 帮手怎么答：收到派活单，和它已经答过几次。有的情形换一套，用完换回来。 */
let helper = threeRows;
/** 整份测试共用一个后端：导入那次、任务 1 那次各只跑一遍，每种情形只跑自己不一样的那次。 */
let post: Awaited<ReturnType<typeof open>>, alone: SessionRunRef, together: SessionRunRef;
/** 她按 her 的顺序答，帮手照 helper 答。 */
async function open() {
  const queue: WireStep[] = [], browser = sessionBrowser();
  const route = (messages: Message[]): WireStep => {
    if (messages[0]?.role === 'system' && messages[0].content === READER.badge) return helper(messages[1]!.content ?? '', messages.filter(message => message.role === 'assistant').length);
    return queue.shift() ?? say('（她的剧本用完了）', 1000);
  };
  // 模型是假线路，网页读课程网页库里的快照：和正式的页面一样。
  const wire = sessionWire({ route }), page = await sessionPage({ wire, browser, backend: { host: credentials => createHost('test', credentials, createFetchTransport(wireFetch(wire.dispatch)), createSnapshotWebpageSource(diskLibrary())) }, levelId: 'subagents', solution: hiring(), skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() });
  /** 新开一个会话跑一次。 */
  const run = async (title: string, her: WireStep[], value: SolutionSpec = hiring(), letter: string = SUBAGENTS_INPUTS.books) => {
    queue.splice(0, queue.length, ...her);
    await page.control.select((await page.control.create(title, 'year-end')).agentSessionId);
    const runId = await page.runTask(await page.configure(value, { maxModelCalls: 30 }), letter);
    return { agentSessionId: page.archive().session.agentSessionId, runId };
  };
  const archives = () => page.control.getSnapshot().archives, report = (ref: { runId: string }) => archives().flatMap(archive => archive.reports).find(item => item.runId === ref.runId)!;
  return { run, report, archives, close: () => page.close() };
}
const ALL = size(MATOU) + size(SHANJIAO) + size(HEWAN);
/** 导入那次：一本一本读，第三本一进来就放不下。 */
const aloneFull = [read(2000, MATOU), read(8300, SHANJIAO), read(14_600, HEWAN), say('会被丢掉', 21_102)];
/** 任务 1 那次：三张派活单一起派，三个帮手都交回了。 */
const hired = [send(1500, slip(MATOU), slip(SHANJIAO), slip(HEWAN)), say('三本都读完了。', 1984)];
const compareOf = (before: SessionRunRef | null, after: SessionRunRef | null) => { const value = handsCompare(post.archives(), { before, after }); return { ...value, words: saidText(value.said), went: value.where && saidText(value.where) }; };

/** 画出窗口：两次是指定的这两次。 */
function show(before: SessionRunRef | null, after: SessionRunRef | null) {
  render(<HandsCompareDialog compare={{ ...levelTenGuide.tasks[1]!.compare!, runs: () => ({ before, after }) }} now={{ archives: post.archives() } as unknown as SessionGuideNow} close={() => {}} />);
  return screen.getByRole('dialog', { name: '她手里的东西：导入那次 和 这次' });
}
const titles = (value: ReturnType<typeof handsCompare>['before']) => value!.pieces.map(piece => piece.title);

describe('第十关任务 1 的“对照”：她手里的东西', () => {
  it('她自己读到放不下，帮手读完各交回三行：左边三本原文一条一条，右边九行；数都照记录，加起来就是那次的总数', async () => {
    const before = alone, after = together, { report } = post;
    expect(report(before).status).toBe('failed'); expect(report(after).helpers!.map(item => item.status)).toEqual(['done', 'done', 'done']);
    const value = compareOf(before, after);
    expect(value.words).toBe(`同一封信，要的都是九行。她自己读，手里堆了 ${ALL} 条意见；帮手读，她手里只多了这九行。`);
    expect(value.went).toBe(`那 ${ALL} 条去哪了？在帮手那边。她派了三次帮手，每次拿着一整本，连工牌、派活单一共约 6,800 token，自己读、自己数，交回三行就散了。过程留在它那儿，她只拿结果。`);
    expect(titles(value.before)).toEqual(['系统提示、工具定义、您的信、她说的话', ...YEAR_END_SLUGS.map(slug => `工具结果：《${YEAR_END_MATERIALS[slug].name}》全文，${size(slug)} 条`)]);
    expect(titles(value.after)).toEqual(['系统提示、工具定义、您的信、她写的派活单', ...YEAR_END_SLUGS.map(slug => `「${READER.name}」交回：《${YEAR_END_MATERIALS[slug].name}》`)]);
    expect([value.before!.total, value.before!.over, value.before!.window, value.after!.total, value.after!.over]).toEqual([21_102, true, 20_000, 1984, false]);
    for (const hand of [value.before!, value.after!]) expect(hand.pieces.reduce((sum, piece) => sum + piece.tokens, 0)).toBe(hand.total);
    for (const piece of value.before!.pieces) if (piece.kind === 'book') expect(piece.entries.filter(entry => entry.marked)).toHaveLength(YEAR_END_MATERIALS[piece.slug].topics.reduce((sum, topic) => sum + topic.count, 0));

    const dialog = show(before, after), left = within(dialog).getByRole('region', { name: '导入那次，最后一次递给她的' }), right = within(dialog).getByRole('region', { name: '这次，最后一次递给她的' });
    expect(dialog.textContent).toContain('21,102 token，放不下（最多 20,000）'); expect(dialog.textContent).toContain('1,984 token');
    // 先露五条，标黄两条；点开看全。猫晒太阳那条也在里头。
    const first = left.querySelector('details')!; expect(first.open).toBe(true); expect([...left.querySelectorAll('details')].map(item => item.open)).toEqual([true, false, false]);
    expect(first.querySelectorAll('li')).toHaveLength(5); expect(first.querySelectorAll('mark')).toHaveLength(2); expect(first.textContent).toContain('花猫天天蹲在登记台上晒太阳'); expect(first.textContent).toContain('标黄的 22 条都提到这三件事中的一件'); expect(first.textContent).toContain('亲眼见到');
    fireEvent.click(within(first).getByRole('button', { name: `还有 ${size(MATOU) - 5} 条，看全` })); expect(first.querySelectorAll('li')).toHaveLength(size(MATOU)); expect(first.querySelectorAll('mark')).toHaveLength(22);
    fireEvent.click(within(first).getByRole('button', { name: '收起' })); expect(first.querySelectorAll('li')).toHaveLength(5);
    expect(right.querySelectorAll('li')).toHaveLength(9); expect(right.textContent).toContain('下雨天包裹受潮，9 次');
    // 时间线、次数条、各人的上下文留给任务 2。
    expect(within(dialog).queryByText('时间线')).toBeNull(); expect(within(dialog).queryByText('次数条')).toBeNull(); expect(within(dialog).queryByText('各人的上下文')).toBeNull();

    // 看帮手手里的：一整本在它那儿，交回的只有三行；换一个看另一本。
    fireEvent.click(within(dialog).getByRole('button', { name: '看帮手手里的' })); const helper = screen.getByRole('dialog', { name: '帮手手里的东西' });
    expect(helper.textContent).toContain('6,800 token（最多 20,000）'); expect(helper.textContent).toContain('工牌、工具定义、派活单、它说的话'); expect(helper.textContent).toContain(`工具结果：《码头线意见簿》全文，${size(MATOU)} 条`);
    expect(within(helper).getByRole('region', { name: '它交回的' }).querySelectorAll('li')).toHaveLength(3);
    fireEvent.click(within(helper).getByRole('button', { name: '「读书的」第 3 次：《河湾线意见簿》' })); expect(helper.textContent).toContain('《河湾线意见簿》全文'); expect(helper.textContent).not.toContain('《码头线意见簿》全文');
  }, 30_000);

  it('她只读了两本就交差：有几本写几本，不说三本，也不说放不下；帮手多读的那本，不冒充是她手里那些', async () => {
    const before = await post.run('只读两本', [read(2000, MATOU), read(8300, SHANJIAO), say('先读了两本。', 14_600)]), after = together, value = compareOf(before, after);
    expect(value.words).toBe(`同一封信，要的都是九行。她自己只读了两本，手里堆了 ${size(MATOU) + size(SHANJIAO)} 条意见；帮手读，她手里只多了这九行。`);
    expect(value.went).toMatch(new RegExp(`^帮手读的 ${ALL} 条去哪了？在帮手那边。`)); expect(value.before!.over).toBe(false); expect(titles(value.before)).toHaveLength(3);
    const text = show(before, after).textContent!; expect(text).toContain('14,600 token（最多 20,000）'); expect(text).not.toContain('放不下');
  }, 30_000);

  it('她读到一半自动压缩过：左边放那份摘要，写明是压缩过的，不说手里堆着三百多条', async () => {
    const summary = '码头线：受潮 9 次，取件条被吹走 7 次。山脚线：周日不派件 8 次。';
    const before = await post.run('压缩过', [read(2000, MATOU), read(8300, SHANJIAO), read(17_000, HEWAN), say(summary, 17_500), say('三本都看过了。', 9100)]), after = together;
    expect(post.report(before).status).toBe('completed'); const value = compareOf(before, after), kept = value.before!.pieces.filter(piece => piece.kind === 'book').reduce((sum, piece) => sum + (piece.kind === 'book' ? piece.entries.length : 0), 0);
    expect(value.before!.tidied).toBe(1); expect(value.before!.pieces.find(piece => piece.kind === 'summary')).toMatchObject({ title: '摘要，压缩过的', text: summary }); expect(kept).toBeLessThan(ALL);
    expect(value.words).toContain(`她自己读，读到快满，自动压缩了 1 次，原文换成了一份摘要${kept ? `，手里还有 ${kept} 条意见` : ''}；`); expect(value.words).not.toContain('堆了');
    const dialog = show(before, after); expect(dialog.textContent).toContain('压缩过 1 次'); expect(dialog.textContent).toContain('这是压缩过的：前面的原文换成了这一份。'); expect(dialog.textContent).toContain(summary);
  }, 30_000);

  it('没有放不下：三本都读完了，照实写用了多少，哪儿都不说放不下', async () => {
    const before = await post.run('放得下', [read(1500, MATOU), read(5200, SHANJIAO), read(8900, HEWAN), say('三本都读完了。', 12_600)]), after = together, value = compareOf(before, after);
    expect(value.words).toContain(`她自己读，手里堆了 ${ALL} 条意见；`); expect(value.before!.over).toBe(false);
    const text = show(before, after).textContent!; expect(text).toContain('12,600 token（最多 20,000）'); expect(text).not.toContain('放不下');
  }, 30_000);

  it('帮手交回一大段：全文照样放出来，不说“只多了这九行”，写她手里多了多少', async () => {
    const long = `${rows(MATOU)}\n\n${'客人说得很细，我把原话也抄在这里，免得漏了哪一条。'.repeat(30)}`;
    helper = (task, turn) => turn && task.includes(url(MATOU)) ? say(long, 6800) : threeRows(task, turn);
    const before = alone, after = await post.run('交回一大段', [hired[0]!, say('三本都读完了。', 3000)]), value = compareOf(before, after);
    // 三个里只有一个写得长：说“有的”。
    expect(value.words).toMatch(/；帮手读，可有的交回得长，她手里多了约 [\d,]+ token。$/); expect(value.words).not.toContain('只多了');
    expect(value.went).toContain('交回结果就散了。过程留在它那儿，她只拿结果。可有的结果写得长，她也得全收下。'); expect(value.went).not.toContain('交回三行');
    // 只派了一个，它写得长：不说“有的”。
    const lone = compareOf(alone, await post.run('一个帮手一大段', [send(1500, slip(MATOU)), say('先读了一本。', 2000)])); expect(lone.words).toMatch(/；帮手读，可交回得长，她手里多了约 [\d,]+ token。$/);
    expect(lone.went).toBe(`帮手读的 ${size(MATOU)} 条去哪了？在帮手那边。「${READER.name}」一个拿着一整本，连工牌、派活单一共约 6,800 token，自己读、自己数，交回一大段就散了。过程留在它那儿，她只拿结果。可结果写得长，她也得全收下。`);
    expect(within(show(before, after)).getByRole('region', { name: '这次，最后一次递给她的' }).textContent).toContain('免得漏了哪一条。'.repeat(1));
  }, 30_000);

  it('有一本是她自己读的：右边那本原文照样算在她手里，说清是哪本、几条', async () => {
    const before = alone, after = await post.run('自己读一本', [{ ...send(1500, slip(MATOU), slip(SHANJIAO)), tools: [slip(MATOU), slip(SHANJIAO), ...read(0, HEWAN).tools!] }, say('三本都读完了。', 8200)]), value = compareOf(before, after);
    expect(value.words).toMatch(new RegExp(`；帮手读，她手里只多了交回的两份结果，约 [\\d,]+ token。《河湾线意见簿》是她自己读的，那 ${size(HEWAN)} 条还堆在她手里。$`));
    expect(value.who.after).toBe('帮手和她一起读'); expect(titles(value.after)).toContain(`工具结果：《河湾线意见簿》全文，${size(HEWAN)} 条`);
    expect(value.went).toContain(`帮手读的 ${size(MATOU) + size(SHANJIAO)} 条去哪了？`);
  }, 30_000);

  it('几个帮手用得差很多：写从多少到多少，不拿一个数代表', async () => {
    helper = (task, turn) => ({ ...threeRows(task, turn), ...turn ? { usage: { input: task.includes(url(MATOU)) ? 4520 : 6880, output: 50 } } : {} });
    expect(compareOf(alone, await post.run('差得多', hired)).went).toContain('她派了三次帮手，每次拿着一整本，连工牌、派活单一共约 4,500 到 6,900 token，');
  }, 30_000);

  it('开着思考的模型：她手里的总数和“各人的上下文”、引导那句一样，写明里面有她的思考；帮手的也对得上', async () => {
    helper = (task, turn) => ({ ...threeRows(task, turn), reasoning: '先看单子上写的是哪一本，再一条一条数。' });
    const after = await post.run('开着思考', [{ ...hired[0]!, reasoning: '三本互不相干，一起派出去。' }, { ...hired[1]!, reasoning: '都交回了，汇总。' }]), archive = post.archives().find(item => item.session.agentSessionId === after.agentSessionId)!, report = post.report(after), table = runWorkbench(archive, report, 20_000);
    const value = compareOf(alone, after); expect(titles(value.after)[0]).toBe('系统提示、工具定义、您的信、她写的派活单、她的思考');
    expect(value.after!.total).toBe(1984); expect([value.after!.total, ...value.helpers.map(item => item.hand!.total)]).toEqual(table.map(row => row.maxInputTokens)); expect(value.after!.pieces.reduce((sum, piece) => sum + piece.tokens, 0)).toBe(1984);
  }, 30_000);

  it('有帮手没办成：写没办成和原因，不说九行都到手了', async () => {
    helper = (task, turn) => turn && task.includes(url(HEWAN)) ? read(6800, HEWAN) : threeRows(task, turn);
    const { report } = post, before = alone, after = await post.run('一个没办成', hired), value = compareOf(before, after);
    expect(report(after).helpers!.map(item => item.status)).toEqual(['done', 'done', 'failed']);
    expect(value.words).toMatch(/；帮手读，她手里只多了交回的两份结果，约 [\d,]+ token。有一次没办成，交回的是原因。$/); expect(value.words).not.toContain('这九行');
    expect(titles(value.after)).toContain(`「${READER.name}」没办成：《河湾线意见簿》`); expect(value.went).toContain('没办成的一次，只交回原因。');
    expect(show(before, after).textContent).toContain(`原因：${report(after).helpers![2]!.reason}`);
  }, 30_000);

  it('一次派了一个帮手读三本：不说“每个帮手拿着一整本”，写一个帮手拿着几本、交回几行', async () => {
    helper = (_task, turn) => turn ? say(rows(...YEAR_END_SLUGS), 16_900) : read(600, ...YEAR_END_SLUGS);
    const { report } = post, before = alone, after = await post.run('一个帮手三本', [send(1500, slip(...YEAR_END_SLUGS)), say('三本都读完了。', 1700)]), value = compareOf(before, after);
    expect(report(after).helpers).toHaveLength(1); expect(value.words).toContain('帮手读，她手里只多了这九行。');
    expect(titles(value.after)).toContain(`「${READER.name}」交回：《码头线意见簿》《山脚线意见簿》《河湾线意见簿》`);
    expect(value.went).toBe(`那 ${ALL} 条去哪了？在帮手那边。「${READER.name}」一个拿着三本，连工牌、派活单一共约 16,900 token，自己读、自己数，交回九行就散了。过程留在它那儿，她只拿结果。`);
    fireEvent.click(within(show(before, after)).getByRole('button', { name: '看帮手手里的' })); expect(screen.getByRole('dialog', { name: '帮手手里的东西' }).querySelectorAll('details')).toHaveLength(3);
  }, 30_000);

  it('写的不是给好的那封信、有一边没有记录：不说同一封信，不说九行，缺的那边照实说', async () => {
    const before = alone, after = await post.run('自己写的信', hired, hiring(), '三本意见簿替我读读看。'), value = compareOf(before, after);
    expect(value.words).toMatch(new RegExp(`^她自己读，手里堆了 ${ALL} 条意见；帮手读，她手里只多了交回的三份结果，约 [\\d,]+ token。$`));
    const lone = compareOf(null, after); expect(lone.words).toMatch(/^帮手读，她手里只多了交回的三份结果/); expect(lone.went).toMatch(new RegExp(`^帮手读的 ${ALL} 条去哪了？`));
    const dialog = show(null, after); expect(within(dialog).getByText('那次的记录没有了')).toBeTruthy(); cleanup();
    expect(within(show(before, null)).getByText('还没有跑完的一次')).toBeTruthy(); expect(screen.queryByRole('button', { name: '看帮手手里的' })).toBeNull();
  }, 30_000);

  it('先露的几条：每本都有闲话、有算数的，照原来的先后', () => {
    for (const slug of YEAR_END_SLUGS) {
      const top = new Set(YEAR_END_MATERIALS[slug].topics.map(topic => topic.topic)), entries = YEAR_END_BOOKS[slug].entries.map(entry => ({ who: entry.who, text: entry.text, marked: top.has(entry.topic) })), shown = peekEntries(entries);
      expect(shown).toHaveLength(5); expect(shown.filter(entry => entry.marked)).toHaveLength(2); expect(shown.map(entry => entries.indexOf(entry))).toEqual(shown.map(entry => entries.indexOf(entry)).sort((a, b) => a - b));
    }
    expect(rosterPlacement(withRosterSettings(hiring(), { helpers: [READER], concurrency: 1 })).roster.concurrency).toBe(1);
  });

  it('三张不一样的卡各派一次：才说几个帮手；派了三次、有一次没读到的，说有两次', async () => {
    const other = (name: string, slug: YearEndSlug) => { const { arguments: args } = slip(slug); return { name: 'delegate', arguments: { ...args, helper: name } }; }, cards = ['读书的', '数数的', '抄写的'].map(name => ({ ...READER, name }));
    const after = await post.run('三张卡', [send(1500, ...YEAR_END_SLUGS.map((slug, index) => other(cards[index]!.name, slug))), say('三本都读完了。', 1984)], withRosterSettings(hiring(), { concurrency: 1, helpers: cards })); expect(post.report(after).helpers!.map(item => item.helper)).toEqual(cards.map(card => card.name));
    expect(compareOf(alone, after).went).toContain('在帮手那边。每个帮手拿着一整本，连工牌、派活单一共约 6,800 token，自己读、自己数，');
    helper = (task, turn) => turn || !task.includes(url(HEWAN)) ? threeRows(task, turn) : say('没读到。', 500); const two = compareOf(alone, await post.run('有一次没读到', hired)); expect(two.went).toContain('在帮手那边。有两次派的帮手读到了，每次拿着一整本，连工牌、派活单一共约 6,800 token，');
  }, 30_000);
});
