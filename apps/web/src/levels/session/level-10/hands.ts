// 第十关任务 1 的“对照”：她手里的东西（docs/plans/learner-experience/real-products-and-level-10-spec.md 第一节）。
// 两次运行，各看最后一次递给她的：一共多少 token、一段一段是什么；再看帮手手里拿着什么。画在 HandsCompare.tsx。
// 数字、条数、哪几本都照运行记录算，那几句总结跟着记录变，不成立的不说。只读存档，不发请求。
import { DELEGATE_TOOL, isHelperAgent, ModelResponseSchema, ModelRequestSchema, reasoningText, SUMMARY_PREFIX } from '@agent-learning/contracts';
import type { HelperRun, Message, ModelRequest, ModelResponse, RunReport, SessionArchive } from '@agent-learning/contracts';
import { YEAR_END_BOOKS, YEAR_END_MATERIALS, YEAR_END_SLUGS } from '../../../../../../packages/levels/src/year-end';
import type { YearEndSlug } from '../../../../../../packages/levels/src/year-end';
import { contextUsage, formatTokens, messageTokens, withoutReasoning } from '../../../context/context-usage';
import type { ContextPartId } from '../../../context/context-usage';
import type { SessionRunRef } from '../guide';
import { toolLine } from '../page/tool-lines';
import { sessionContextCalls } from '../presentation';
import { readUrlOf } from '../run-steps';
import { archiveOf } from '../level-09/records';
import { delegateReturn, helperRequestContent, helperRequests, helperRowNames, runLimits } from './helper-runs';
import type { DelegateReturn } from './helper-runs';
import { bookNames, overflowed, reportOf, usedBooksLetter } from './records';

/** 意见簿里的一条。marked：说的是那本提得最多的三件事之一。 */
export interface HandEntry { readonly who: string; readonly text: string; readonly marked: boolean }
/** 她手里的一段。tokens 是照课程估的 token 分到的，约数。 */
export type HandPiece = { readonly id: string; readonly title: string; readonly tokens: number } & (
  /** 工牌、工具定义、信、她自己说的，合成一段。 */
  | { readonly kind: 'rest' }
  | { readonly kind: 'book'; readonly slug: YearEndSlug; readonly entries: readonly HandEntry[] }
  | { readonly kind: 'summary'; readonly text: string }
  | { readonly kind: 'return'; readonly back: DelegateReturn; /** 是这次派的，不是同一个会话里以前派的。 */ readonly fresh: boolean }
  | { readonly kind: 'tool'; readonly text: string; readonly code: boolean });
type BookPiece = Extract<HandPiece, { kind: 'book' }>;
type ReturnPiece = Extract<HandPiece, { kind: 'return' }>;
/** 一个人最后一次被叫到时，手里的东西。 */
export interface Hand {
  readonly total: number; readonly estimated: boolean;
  /** 最多能放多少。旧记录读不到是 null。 */
  readonly window: number | null;
  /** 放不下，停在这一次。 */
  readonly over: boolean;
  /** 这次运行半路自动压缩了几次。 */
  readonly tidied: number;
  readonly pieces: readonly HandPiece[];
}
/** 一个帮手手里的东西。hand 是 null：还没叫过它。 */
export interface HelperHand { readonly id: string; readonly name: string; /** 读的是哪几本，写成书名。 */ readonly books: string; readonly run: HelperRun; readonly hand: Hand | null; readonly back: DelegateReturn | null }
/** 总结里的一截。strong 的加粗。 */
export type Said = string | { readonly strong: string };
export interface HandsCompare {
  readonly before: Hand | null; readonly after: Hand | null;
  /** 条上写的是谁读的。 */
  readonly who: { readonly before: string; readonly after: string };
  readonly said: readonly Said[];
  /** 那些原文去哪了。这次没派帮手是 null。 */
  readonly where: readonly Said[] | null;
  readonly helpers: readonly HelperHand[];
  /** “看帮手手里的”先看谁：办完了、手里拿着书的那个。 */
  readonly first: string | null;
}

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 十以内写成字：九行、两本。 */
const few = (value: number, unit: string) => `${value === 2 ? '两' : DIGITS[value] ?? `${value} `}${unit}`;
/** 约数：四舍五入到十。 */
export const about = (value: number) => formatTokens(value < 10 ? value : Math.round(value / 10) * 10);
export const saidText = (parts: readonly Said[]) => parts.map(part => typeof part === 'string' ? part : part.strong).join('');
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const slugsIn = (text: string) => YEAR_END_SLUGS.filter(slug => text.includes(YEAR_END_MATERIALS[slug].url));

// ---- 一段一段 ----

/** 这一页是哪本意见簿、里面有几条：一条一条到交回来的正文里去找，找得到的才算。不是意见簿是 null。 */
function bookIn(content: string, body: string): { slug: YearEndSlug; entries: HandEntry[]; whole: boolean } | null {
  const url = readUrlOf(content), slug = url === null ? undefined : slugsIn(url)[0];
  if (!slug) return null;
  const top = new Set(YEAR_END_MATERIALS[slug].topics.map(topic => topic.topic)), all = YEAR_END_BOOKS[slug].entries, found = all.filter(entry => body.includes(entry.text));
  return { slug, whole: found.length === all.length, entries: found.map(entry => ({ who: entry.who, text: entry.text, marked: top.has(entry.topic) })) };
}
/** 帮手的这一趟和哪几本有关：先看平台照记录写的“做过”，没有再看派活单上写的。 */
function helperBooks(run: HelperRun): YearEndSlug[] {
  const read = slugsIn(run.done.join('\n'));
  return read.length ? read : YEAR_END_SLUGS.filter(slug => { const { url, name, line } = YEAR_END_MATERIALS[slug]; return run.task.includes(url) || run.task.includes(name) || run.task.includes(line); });
}
const PIECES: readonly ContextPartId[] = ['summary', 'toolResult', 'skillBody', 'memoryTool'];
interface Sent { readonly request: Pick<ModelRequest, 'messages' | 'tools'>; readonly usage: ModelResponse['usage']; readonly firstRequest: Pick<ModelRequest, 'messages'> }
/** 递过去的一次，变成一段一段：各占多少照“上下文”面板的算法分。 */
function piecesOf(sent: Sent, rest: (messages: readonly Message[]) => string, fresh: readonly HelperRun[] = [], older: readonly HelperRun[] = []): Pick<Hand, 'total' | 'estimated' | 'pieces'> {
  const { request, usage, firstRequest } = sent, used = contextUsage(request, usage, firstRequest), shares = new Map<Message, number>();
  for (const part of used.parts) if (PIECES.includes(part.id)) messageTokens(part).forEach((tokens, index) => shares.set(part.messages[index]!, tokens));
  const calls = new Map(request.messages.flatMap(message => message.role === 'assistant' ? (message.tool_calls ?? []).map(call => [call.id, call] as const) : []));
  const pieces = request.messages.flatMap((message, index): HandPiece[] => {
    const tokens = shares.get(message), id = String(index);
    if (tokens === undefined) return [];
    if (message.role !== 'tool') return [{ kind: 'summary', id, title: '摘要，压缩过的', tokens, text: (message.content ?? '').slice(SUMMARY_PREFIX.length).trim() }];
    const call = calls.get(message.tool_call_id), line = call && toolLine(call, message.content), back = line?.slip?.back ?? (line ? null : delegateReturn(message.content));
    if (back) {
      const mine = (runs: readonly HelperRun[]) => runs.find(item => item.toolCallId === message.tool_call_id && item.result === message.content), now = mine(fresh), run = now ?? mine(older), books = run ? bookNames(helperBooks(run)) : '';
      return [{ kind: 'return', id, title: `「${back.helper}」${back.done ? '交回' : '没办成'}${books && `：${books}`}`, tokens, back, fresh: !!now }];
    }
    const book = line?.failed ? null : bookIn(message.content, line?.body ?? message.content);
    if (book) return [{ kind: 'book', id, title: `工具结果：${bookNames([book.slug])}${book.whole ? `全文，${book.entries.length} 条` : `，读到 ${book.entries.length} 条`}`, tokens, slug: book.slug, entries: book.entries }];
    return [{ kind: 'tool', id, title: `工具结果：${line?.line ?? '没有对应的请求'}`, tokens, text: line?.body ?? message.content, code: line?.code ?? false }];
  });
  const left = sum(used.parts.filter(part => !PIECES.includes(part.id)).map(part => part.tokens));
  return { total: used.inputTokens, estimated: used.estimated, pieces: [...left ? [{ kind: 'rest' as const, id: 'rest', title: rest(request.messages), tokens: left }] : [], ...pieces] };
}
const says = (messages: readonly Message[], test: (tool: string) => boolean) => messages.some(message => message.role === 'assistant' && (message.tool_calls ?? []).some(call => test(call.function.name)));
const talks = (messages: readonly Message[]) => says(messages, tool => tool !== DELEGATE_TOOL) || messages.some(message => message.role === 'assistant' && !!message.content?.trim());
const herRest = (messages: readonly Message[]) => ['系统提示', '工具定义', '您的信', ...says(messages, tool => tool === DELEGATE_TOOL) ? ['她写的派活单'] : [], ...talks(messages) ? ['她说的话'] : [], ...messages.some(message => message.role === 'assistant' && reasoningText(message)) ? ['她的思考'] : []].join('、');
const helperRest = (messages: readonly Message[]) => ['工牌', '工具定义', '派活单', ...talks(messages) ? ['它说的话'] : []].join('、');

// ---- 谁手里有什么 ----

/** 这次运行最后一次递给她的，数和右边“上下文”面板、引导那句是同一个（带着思考）。放不下停掉的那次也算。会话删了、一次都没叫到她是 null。 */
export function herHand(archives: readonly SessionArchive[], ref: SessionRunRef | null): Hand | null {
  const archive = archiveOf(archives, ref), report = reportOf(archives, ref);
  if (!archive || !report) return null;
  const order = archive.reports.indexOf(report) + 1, sent = sessionContextCalls(archive).findLast(call => call.run === order)?.read();
  if (!sent) return null;
  const window = runLimits(archive, report.runId)?.contextWindowTokens ?? null, laid = piecesOf(sent, herRest, report.helpers, archive.reports.flatMap(item => item === report ? [] : item.helpers ?? []));
  return { ...laid, window, over: overflowed(report) || window !== null && laid.total > window, tidied: (archive.context?.compactions ?? []).filter(item => item.runId === report.runId && item.trigger === 'automatic').length };
}
/** 每个帮手最后一次被叫到时手里的东西。一共多少用平台记下的“上下文最多”（思考不算），和“各人的上下文”对得上：帮手不压缩，最后一次就是最多的一次。 */
export function helperHands(archive: SessionArchive, report: RunReport): HelperHand[] {
  const helpers = report.helpers ?? [], names = helperRowNames(helpers);
  return helpers.map((run, index) => {
    const requests = isHelperAgent(run.agentId) ? helperRequests(archive, run.agentId).filter(item => item.envelope.payload.runId === report.runId) : [], last = requests.at(-1);
    const request = ModelRequestSchema.safeParse(last && helperRequestContent(last).request), response = ModelResponseSchema.safeParse(last?.content.response);
    const plain = request.success ? withoutReasoning({ request: request.data, usage: response.success ? response.data.usage : null, firstRequest: request.data }) : null;
    const laid = plain && piecesOf({ ...plain, usage: plain.usage && { ...plain.usage, inputTokens: run.maxInputTokens ?? plain.usage.inputTokens } }, helperRest);
    return { id: run.agentId, name: names[index]!, books: bookNames(helperBooks(run)), run, back: run.result ? delegateReturn(run.result) : null, hand: laid && { ...laid, window: run.windowTokens, over: run.windowTokens !== null && laid.total > run.windowTokens, tidied: 0 } };
  });
}

// ---- 那几句总结 ----

/** 交回来超过这么多字，就算写得长：四五条意见的原文也就这么多字。 */
export const LONG_RETURN = 400;
const isLong = (back: DelegateReturn) => [...back.text].length > LONG_RETURN;
/** 交回的话里写了几件：一条一条列着的几行。没列就数有几行字。 */
function rowsOf(back: DelegateReturn): number {
  const lines = back.text.split('\n').filter(line => line.trim()), listed = lines.filter(line => /^\s*(?:\*\*)?(?:\d+\s*[.、．)）]|[-*•·])\s*\S/.test(line));
  return (listed.length ? listed : lines).length;
}
/** 几段里一共有哪几本、几条。同一本读了两遍只算一遍。 */
function booksOf(pieces: readonly HandPiece[]): { slugs: YearEndSlug[]; entries: number } {
  const most = new Map<YearEndSlug, number>();
  for (const piece of pieces) if (piece.kind === 'book') most.set(piece.slug, Math.max(most.get(piece.slug) ?? 0, piece.entries.length));
  return { slugs: YEAR_END_SLUGS.filter(slug => most.has(slug)), entries: sum([...most.values()]) };
}
/** 客人要的一共几行：三条线，每条三件事。 */
const WANTED = sum(YEAR_END_SLUGS.map(slug => YEAR_END_MATERIALS[slug].topics.length));

/** 之前那次：她自己读，手里堆了什么。 */
function beforeSaid(hand: Hand): Said[] {
  const { slugs, entries } = booksOf(hand.pieces), summary = hand.pieces.some(piece => piece.kind === 'summary');
  if (summary) return [`她自己读，${hand.tidied ? `读到快满，自动压缩了 ${hand.tidied} 次，` : ''}原文换成了一份`, { strong: '摘要' }, ...entries ? ['，手里还有 ', { strong: `${entries} 条` }, '意见'] : []];
  if (!entries) return ['她自己一本也没读'];
  return [slugs.length < YEAR_END_SLUGS.length ? `她自己只读了${few(slugs.length, '本')}，手里堆了 ` : '她自己读，手里堆了 ', { strong: `${entries} 条` }, '意见'];
}
/** 同一个帮手派了不止一次：说几次，不说几个帮手。 */
const repeated = (names: readonly string[]) => new Set(names).size < names.length;
/** 这次：帮手读，她手里多了什么。asked：信里要的就是那九行。 */
function afterSaid(hand: Hand, helpers: readonly HelperHand[], asked: boolean): Said[] {
  const mine = booksOf(hand.pieces), returns = hand.pieces.filter((piece): piece is ReturnPiece => piece.kind === 'return' && piece.fresh), done = returns.filter(piece => piece.back.done), failed = returns.length - done.length, again = repeated(returns.map(piece => piece.back.helper));
  const read = booksOf(helpers.flatMap(item => item.hand?.pieces ?? [])).slugs.length, who = read ? '帮手读' : '帮手去办', tokens = `约 ${about(sum(done.map(piece => piece.tokens)))} token`;
  // 她手里还有别的工具结果，就不说“只”。
  const only = hand.pieces.some(piece => piece.kind === 'tool') ? '' : '只';
  const got: Said[] = !done.length ? [`${who}，一${again ? '次' : '个'}也没办成`]
    : done.some(piece => isLong(piece.back)) ? [`${who}，可${done.every(piece => isLong(piece.back)) ? '' : '有的'}交回得长，她手里多了`, { strong: tokens }]
      : asked && sum(done.map(piece => rowsOf(piece.back))) === WANTED ? [`${who}，她手里${only}多了`, { strong: `这${few(WANTED, '行')}` }]
        : [`${who}，她手里${only}多了交回的`, { strong: few(done.length, '份结果') }, `，${tokens}`];
  return [...got, '。',
    ...mine.entries ? [`${bookNames(mine.slugs)}是她自己读的，那 `, { strong: `${mine.entries} 条` }, '还堆在她手里。'] : [],
    ...hand.pieces.some(piece => piece.kind === 'summary') ? ['她手里还有一份压缩过的摘要。'] : [],
    ...failed && done.length ? [`有${again ? few(failed, '次') : `${few(failed, '个')}帮手`}没办成，交回的是原因。`] : []];
}
/** 几个帮手手里一共多少：差不多就写平均的“约 6,800”，差过一成写“约 4,500 到 6,900”。 */
function range(values: readonly number[]): string {
  const low = Math.min(...values), high = Math.max(...values), near = (value: number) => formatTokens(Math.round(value / 100) * 100);
  return `约 ${high - low > high / 10 ? `${near(low)} 到 ${near(high)}` : near(sum(values) / values.length)} token`;
}
/** 那些原文去哪了：在帮手那边，她只拿结果。entries 是之前那次她手里堆了几条。 */
function whereSaid(helpers: readonly HelperHand[], entries: number): Said[] {
  const holders = helpers.flatMap(item => { const books = booksOf(item.hand?.pieces ?? []); return books.entries ? [{ ...item, books, whole: item.hand!.pieces.filter((piece): piece is BookPiece => piece.kind === 'book').every(piece => piece.entries.length === YEAR_END_BOOKS[piece.slug].entries.length) }] : []; });
  if (!holders.length) return [{ strong: '这次帮手一本意见簿也没读到。' }, '它们手里有什么，点右边看。'];
  const read = booksOf(holders.flatMap(item => item.hand!.pieces)), size = range(holders.map(item => item.hand!.total)), one = holders.length === 1, each = holders.every(item => item.books.slugs.length === 1 && item.whole);
  // 同一个帮手派了三次，说三次，不说三个帮手。
  const again = repeated(holders.map(item => item.run.helper)), times = holders.length === helpers.length ? `她派了${few(holders.length, '次')}帮手` : `有${few(holders.length, '次')}派的帮手读到了`;
  // 这是帮手手里的总数，比那本书多出工牌和派活单这些：写明，不然和左边那本书的数对不上（第九轮走查）。
  const all = `连工牌、派活单一共${size}`;
  const held = one ? `${holders[0]!.name}一个拿着${each ? '一整本' : few(read.slugs.length, '本')}，${all}` : each ? `${again ? `${times}，每次` : '每个帮手'}拿着一整本，${all}` : `${again ? `${times}，` : `${few(holders.length, '个')}帮手`}一共拿着${few(read.slugs.length, '本')}，每${again ? '次' : '个'}连工牌、派活单${size}`;
  const backs = holders.flatMap(item => item.back ? [item.back] : []), done = backs.filter(back => back.done), rows = new Set(done.map(rowsOf)), long = done.some(isLong), allLong = done.every(isLong), lost = holders.length - done.length;
  const gave = !done.length ? '没办成，只交回了原因' : long && allLong ? '交回一大段就散了' : rows.size === 1 && !lost && !long ? `交回${few([...rows][0]!, '行')}就散了` : '交回结果就散了';
  return [{ strong: `${read.entries === entries ? '那' : '帮手读的'} ${read.entries} 条去哪了？` }, `在帮手那边。${held}，自己读、自己数，${gave}。`,
    ...lost && done.length ? [`没办成的${few(lost, again ? '次' : '个')}，只交回原因。`] : [], `过程留在它那儿，她只拿结果。${long ? `可${allLong ? '' : '有的'}结果写得长，她也得全收下。` : ''}`];
}

/** 两次放在一起。before、after 是哪两次运行。 */
export function handsCompare(archives: readonly SessionArchive[], runs: { readonly before: SessionRunRef | null; readonly after: SessionRunRef | null }): HandsCompare {
  const before = herHand(archives, runs.before), after = herHand(archives, runs.after), archive = archiveOf(archives, runs.after), report = reportOf(archives, runs.after);
  const helpers = archive && report ? helperHands(archive, report) : [], letter = (ref: SessionRunRef | null) => archiveOf(archives, ref)?.inputs.filter(input => input.consumedByRunId === ref?.runId).map(input => input.text.trim()).join('\n') ?? null;
  const books = (ref: SessionRunRef | null) => { const found = archiveOf(archives, ref); return !!found && usedBooksLetter(found, ref!.runId); }, asked = books(runs.after), wanted: Said[] = ['要的都是', { strong: few(WANTED, '行') }, '。'];
  const same = before && after && letter(runs.before) === letter(runs.after), lead: Said[] = same ? ['同一封信', ...asked ? ['，', ...wanted] : ['。']] : before && after && asked && books(runs.before) ? ['两次', ...wanted] : [];
  const mine = !!after && booksOf(after.pieces).slugs.length > 0, theirs = booksOf(helpers.flatMap(item => item.hand?.pieces ?? [])).slugs.length > 0;
  const first = helpers.find(item => item.run.status === 'done' && item.hand?.pieces.some(piece => piece.kind === 'book')) ?? helpers.find(item => item.hand) ?? helpers[0];
  return {
    before, after, helpers, first: first?.id ?? null, who: { before: '她自己读', after: mine ? theirs ? '帮手和她一起读' : '她自己读' : theirs ? '帮手读' : '帮手去办' },
    said: [...lead, ...before ? [...beforeSaid(before), after ? '；' : '。'] : [], ...after ? afterSaid(after, helpers, asked) : []],
    where: helpers.length ? whereSaid(helpers, before ? booksOf(before.pieces).entries : 0) : null,
  };
}

/** 先露几条：头两条闲话、头两条算数的，再往后一条闲话。一眼看得出两样都有。 */
export function peekEntries(entries: readonly HandEntry[]): HandEntry[] {
  const plain = entries.filter(entry => !entry.marked).slice(0, 2), marked = entries.filter(entry => entry.marked).slice(0, 2), start = [...plain, ...marked].sort((a, b) => entries.indexOf(a) - entries.indexOf(b));
  const after = start.length ? entries.indexOf(start.at(-1)!) : -1, next = entries.find((entry, index) => index > after && !entry.marked);
  return next ? [...start, next] : start;
}
