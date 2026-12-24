// 记忆（第八关起用）：员工记下的站长的工作习惯。存在浏览器里，一个工作区一份，后面几关用的是同一份。
// 这里只放格式和规则：一条记录长什么样、三个工具的参数和错误、原话怎么核对、怎样算像密码，以及改动怎么算。
// 存储在 apps/web/src/workspace/memory-store.ts，工具的执行在 packages/integrations/src/memory.ts。
// 细案见 docs/plans/browser-only/level-08-spec.md 第五、九节。
import { z } from 'zod';

/** 有效记录最多 20 条；一条内容 1–100 个字；原话 4–100 个字。history 和全部记录的上限只是防止越存越多。 */
export const MEMORY_LIMITS = Object.freeze({ maxActive: 20, maxContentCharacters: 100, minQuoteCharacters: 4, maxQuoteCharacters: 100, maxHistory: 20, maxEntries: 200, maxLog: 200 });
const count = (text: string): number => [...text].length;

export const MEMORY_TOOLS = Object.freeze({ remember: 'remember', revise: 'revise', forget: 'forget' });
export type MemoryTool = typeof MEMORY_TOOLS[keyof typeof MEMORY_TOOLS];
export const MEMORY_TOOL_NAMES: readonly MemoryTool[] = Object.freeze([MEMORY_TOOLS.remember, MEMORY_TOOLS.revise, MEMORY_TOOLS.forget]);
export const isMemoryTool = (name: string): name is MemoryTool => (MEMORY_TOOL_NAMES as readonly string[]).includes(name);

/**
 * 一处改动从哪来。
 * run：运行里模型用工具改的，带着对话、运行和站长的原话。
 * panel：站长在记忆页改的。
 */
export const MemorySourceSchema = z.discriminatedUnion('by', [
  z.strictObject({ by: z.literal('run'), sessionId: z.string().min(1), runId: z.string().min(1), quote: z.string().min(1), at: z.string().min(1) }),
  z.strictObject({ by: z.literal('panel'), at: z.string().min(1) })
]);
export type MemorySource = z.infer<typeof MemorySourceSchema>;
const IdPattern = /^m[1-9]\d*$/;
export const MemoryIdSchema = z.string().regex(IdPattern);
/** 被代替的一版：当时的内容和来源，什么时候被代替。 */
export const MemoryVersionSchema = z.strictObject({ content: z.string(), source: MemorySourceSchema, replacedAt: z.string().min(1) });
export type MemoryVersion = z.infer<typeof MemoryVersionSchema>;
/**
 * 一条记录。id 是平台编的，改过以后不变。status 是有效（active）或已划掉（forgotten）；
 * 改过的旧版本收在 history 里，在记忆页显示为“已改”。forgottenBy 是谁划掉的。
 */
export const MemoryEntrySchema = z.strictObject({
  id: MemoryIdSchema, content: z.string().min(1), source: MemorySourceSchema,
  status: z.enum(['active', 'forgotten']), history: z.array(MemoryVersionSchema).max(MEMORY_LIMITS.maxHistory),
  forgottenBy: MemorySourceSchema.nullable()
});
export type MemoryEntry = z.infer<typeof MemoryEntrySchema>;
/** 改动记录里的一笔。清空也记一笔，count 是清掉了几条。 */
export const MemoryLogLineSchema = z.strictObject({ action: z.enum(['remember', 'revise', 'forget', 'clear']), id: MemoryIdSchema.nullable(), source: MemorySourceSchema, count: z.number().int().min(0).optional() });
export type MemoryLogLine = z.infer<typeof MemoryLogLineSchema>;
/** 整个本子。next 是下一个编号，清空也不回到 1，免得旧的运行记录里的编号指错。 */
export const MemoryBookSchema = z.strictObject({
  version: z.literal(1), next: z.number().int().min(1),
  entries: z.array(MemoryEntrySchema).max(MEMORY_LIMITS.maxEntries), log: z.array(MemoryLogLineSchema).max(MEMORY_LIMITS.maxLog)
});
export type MemoryBook = z.infer<typeof MemoryBookSchema>;
export const emptyMemoryBook = (): MemoryBook => ({ version: 1, next: 1, entries: [], log: [] });
export const activeMemories = (book: Pick<MemoryBook, 'entries'>): MemoryEntry[] => book.entries.filter(entry => entry.status === 'active');

/** 工具结果里的错误。除了 unavailable（这一关没有记忆，运行停下），都回传给模型，运行继续。 */
export const MEMORY_ERROR = Object.freeze({
  notQuoted: 'MEMORY_NOT_QUOTED', credential: 'MEMORY_CREDENTIAL', full: 'MEMORY_FULL', notFound: 'MEMORY_NOT_FOUND',
  invalid: 'MEMORY_INVALID', storage: 'MEMORY_STORAGE', unavailable: 'MEMORY_UNAVAILABLE'
});
export const MEMORY_RECOVERABLE_ERRORS: readonly string[] = Object.freeze([MEMORY_ERROR.notQuoted, MEMORY_ERROR.credential, MEMORY_ERROR.full, MEMORY_ERROR.notFound, MEMORY_ERROR.invalid, MEMORY_ERROR.storage]);
export interface MemoryIssue { code: string; message: string }

/** 回话里模型写的东西太长时，只留开头一段。 */
export const shownText = (text: string, limit = 20): string => { const letters = [...text.trim()]; return letters.length > limit ? `${letters.slice(0, limit).join('')}…` : letters.join(''); };
/** 核对原话时不看空格和标点（符号也不看）。 */
export const quoteKey = (text: string): string => text.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '');
/** 原话是不是站长这条消息里连着的一段。不看空格和标点。 */
export function quoteInMessage(message: string, quote: string): boolean { const key = quoteKey(quote); return key !== '' && quoteKey(message).includes(key); }
/** 像密码或 key：以 sk- 开头的一串，24 个以上连着的字母和数字，或者有“密码”“口令”。宁可多拦。 */
export function looksLikeCredential(text: string): boolean { return /(?:^|[^A-Za-z0-9])sk-/i.test(text) || /[A-Za-z0-9]{24,}/.test(text) || /密码|口令/.test(text); }

/** 三个工具的参数。 */
export const RememberArgumentsSchema = z.strictObject({ content: z.string(), quote: z.string() });
export const ReviseArgumentsSchema = z.strictObject({ id: z.string(), content: z.string(), quote: z.string() });
export const ForgetArgumentsSchema = z.strictObject({ id: z.string(), quote: z.string() });

/** 工具结果：一句话加记录的 id。模型只看到 message。 */
export const MemoryToolResultSchema = z.strictObject({ memory: z.enum(['remember', 'revise', 'forget']), outcome: z.enum(['added', 'duplicate', 'revised', 'forgotten']), id: MemoryIdSchema, message: z.string().min(1), callId: z.string().min(1) });
export type MemoryToolResult = z.infer<typeof MemoryToolResultSchema>;

/**
 * 一次改动。remember、revise、forget 来自运行（source.by = run）或记忆页（edit 是 revise，strike 是 forget，source.by = panel）。
 * clear 只来自记忆页。原话核对不在这里做，要站长那条消息，由执行工具的地方先核对。
 */
export type MemoryAction =
  | { kind: 'remember'; content: string; source: MemorySource }
  | { kind: 'revise'; id: string; content: string; source: MemorySource }
  | { kind: 'forget'; id: string; source: MemorySource }
  | { kind: 'clear'; source: MemorySource };
export type MemoryOutcome =
  | { ok: true; outcome: 'added' | 'duplicate' | 'revised' | 'forgotten'; id: string; message: string }
  | { ok: true; outcome: 'cleared'; id: null; message: string; count: number }
  | { ok: false; issue: MemoryIssue };

const issue = (code: string, message: string): MemoryOutcome => ({ ok: false, issue: { code, message } });
const notFound = (id: string) => issue(MEMORY_ERROR.notFound, `没有这一条：${shownText(id)}。`);
/** 内容的检查：不能空，不超过 100 个字，不像密码。 */
export function checkMemoryContent(content: string): MemoryIssue | null {
  const text = content.trim();
  if (looksLikeCredential(text)) return { code: MEMORY_ERROR.credential, message: '这像是密码或 key，不记。' };
  if (text === '') return { code: MEMORY_ERROR.invalid, message: '内容是空的，没记。' };
  if (count(text) > MEMORY_LIMITS.maxContentCharacters) return { code: MEMORY_ERROR.invalid, message: `一条最多 ${MEMORY_LIMITS.maxContentCharacters} 个字，现在是 ${count(text)} 个字。` };
  return null;
}
/** 原话的检查（只看长度和像不像密码；在不在站长那条消息里，另用 quoteInMessage）。 */
export function checkMemoryQuote(quote: string): MemoryIssue | null {
  const text = quote.trim();
  if (looksLikeCredential(text)) return { code: MEMORY_ERROR.credential, message: '这像是密码或 key，不记。' };
  const length = count(text);
  if (length < MEMORY_LIMITS.minQuoteCharacters || length > MEMORY_LIMITS.maxQuoteCharacters) return { code: MEMORY_ERROR.invalid, message: `原话要照抄站长的 ${MEMORY_LIMITS.minQuoteCharacters} 到 ${MEMORY_LIMITS.maxQuoteCharacters} 个字。` };
  return null;
}
const logged = (book: MemoryBook, line: MemoryLogLine): MemoryLogLine[] => [...book.log, line].slice(-MEMORY_LIMITS.maxLog);
/** 全部记录超过上限时，先丢最早划掉的。有效的不丢。 */
function trimmed(entries: MemoryEntry[]): MemoryEntry[] {
  let next = entries;
  while (next.length > MEMORY_LIMITS.maxEntries) { const index = next.findIndex(entry => entry.status === 'forgotten'); if (index < 0) break; next = next.filter((_, position) => position !== index); }
  return next;
}

/** 算一次改动。不改传进来的本子；不收的时候 book 原样返回。 */
export function applyMemoryAction(input: MemoryBook, action: MemoryAction): { book: MemoryBook; outcome: MemoryOutcome } {
  const book = MemoryBookSchema.parse(structuredClone(input)), refuse = (outcome: MemoryOutcome) => ({ book: input, outcome });
  const source = MemorySourceSchema.parse(action.source);
  if (action.kind === 'clear') {
    const cleared = book.entries.length;
    return { book: { ...book, entries: [], log: logged(book, { action: 'clear', id: null, source, count: cleared }) }, outcome: { ok: true, outcome: 'cleared', id: null, message: `清空了，原来有 ${cleared} 条。`, count: cleared } };
  }
  if (source.by === 'run') { const problem = checkMemoryQuote(source.quote); if (problem) return refuse({ ok: false, issue: problem }); }
  if (action.kind === 'forget') {
    const target = book.entries.find(entry => entry.id === action.id && entry.status === 'active');
    if (!target) return refuse(notFound(action.id));
    const entries = book.entries.map(entry => entry === target ? { ...entry, status: 'forgotten' as const, forgottenBy: source } : entry);
    return { book: { ...book, entries, log: logged(book, { action: 'forget', id: target.id, source }) }, outcome: { ok: true, outcome: 'forgotten', id: target.id, message: `划掉了：${target.id}` } };
  }
  const problem = checkMemoryContent(action.content);
  if (problem) return refuse({ ok: false, issue: problem });
  const content = action.content.trim(), active = activeMemories(book);
  if (action.kind === 'revise') {
    const target = active.find(entry => entry.id === action.id);
    if (!target) return refuse(notFound(action.id));
    // 改成和某条有效记录一模一样的内容：不改，告诉模型那一条已经有了。
    const same = active.find(entry => entry.content === content);
    if (same) return refuse({ ok: true, outcome: 'duplicate', id: same.id, message: `已经记过了：${same.id}` });
    const version: MemoryVersion = { content: target.content, source: target.source, replacedAt: source.at };
    const entries = book.entries.map(entry => entry === target ? { ...entry, content, source, history: [...entry.history, version].slice(-MEMORY_LIMITS.maxHistory) } : entry);
    return { book: { ...book, entries, log: logged(book, { action: 'revise', id: target.id, source }) }, outcome: { ok: true, outcome: 'revised', id: target.id, message: `改好了：${target.id}` } };
  }
  const same = active.find(entry => entry.content === content);
  if (same) return refuse({ ok: true, outcome: 'duplicate', id: same.id, message: `已经记过了：${same.id}` });
  if (active.length >= MEMORY_LIMITS.maxActive) return refuse(issue(MEMORY_ERROR.full, '记忆满了，先划掉不用的。'));
  const id = `m${book.next}`, entry: MemoryEntry = { id, content, source, status: 'active', history: [], forgottenBy: null };
  return { book: { ...book, next: book.next + 1, entries: trimmed([...book.entries, entry]), log: logged(book, { action: 'remember', id, source }) }, outcome: { ok: true, outcome: 'added', id, message: `记好了：${id}` } };
}

// ---- 运行时用的部分：一次运行开始时存下的有效记录，“长期记忆”组件接在系统提示后面的写法 ----

/** 发给模型的一条：只有 id 和内容。来源太长，不发。 */
export const MemoryNoteSchema = z.strictObject({ id: MemoryIdSchema, content: z.string().min(1) });
export type MemoryNote = z.infer<typeof MemoryNoteSchema>;
/** 一次读到的全部有效记录。 */
export const MemoryNotesSchema = z.array(MemoryNoteSchema).max(MEMORY_LIMITS.maxActive);
export const memoryNotes = (book: Pick<MemoryBook, 'entries'>): MemoryNote[] => activeMemories(book).map(({ id, content }) => ({ id, content }));
/** 记忆接在系统提示后面时，开头固定的那一句。 */
export const MEMORY_INTRO = '下面是站长以前亲口交代的工作习惯，干活时照着做。和这次任务的要求冲突时，照这次任务的要求。';
/** “长期记忆”组件接上去的文字。一条也没有就什么都不接。每条占一行：内容里的换行换成空格。 */
export function memoryText(notes: readonly MemoryNote[]): string {
  return notes.length ? [MEMORY_INTRO, ...notes.map(note => `- [${note.id}] ${note.content.replace(/\s*\n\s*/g, ' ')}`)].join('\n') : '';
}
/**
 * 反过来：一次请求的系统提示里带了哪几条习惯（运行记录和判定用）。
 * 认的是 memoryText 的写法，接在系统提示最后；没有就是空的。
 */
export function memoryNotesIn(messages: readonly { role: string; content?: string | null }[]): MemoryNote[] {
  const system = messages.find(message => message.role === 'system')?.content ?? '', at = system.lastIndexOf(MEMORY_INTRO);
  if (at < 0 || (at > 0 && !system.slice(0, at).endsWith('\n\n'))) return [];
  const lines = system.slice(at + MEMORY_INTRO.length).split('\n');
  if (lines[0] !== '') return [];
  const notes = lines.slice(1).map(line => /^- \[(m[1-9]\d*)\] (.*)$/u.exec(line));
  return notes.length && notes.every(match => match !== null) ? notes.map(match => ({ id: match![1]!, content: match![2]! })) : [];
}

/**
 * 一次运行里三个工具用的记忆。message 是这次运行站长发的那条消息，核对原话用；
 * apply 读、算、存在同一个事务里做，存不进去就抛错（工具结果报“没存上”）。
 */
export interface MemoryAccess { readonly message: string; apply(action: MemoryAction): Promise<MemoryOutcome> }
/** 系统提示（可能已经接了 Skill 清单）和记忆之间空一行。没接系统提示时只有记忆；一条也没有就原样返回。 */
export function withMemory(system: string | undefined, notes: readonly MemoryNote[]): string {
  return [system ?? '', memoryText(notes)].filter(part => part !== '').join('\n\n');
}
