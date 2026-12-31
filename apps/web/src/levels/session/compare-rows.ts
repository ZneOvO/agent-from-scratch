// 对照：两次递给她的两叠消息，一段对一段排成一行一行（session-page-spec.md 第六节）。
// 纯函数。每一段用的说法和对话里一样；怎么画在 SessionCompare.tsx。
import { diffArrays } from 'diff';
import { reasoningText, SUMMARY_PREFIX } from '@agent-learning/contracts';
import type { Message } from '@agent-learning/contracts';
import { groupTools, toolLine } from './page/tool-lines';
import type { ToolLine } from './page/tool-lines';
import type { FormatOf } from './page/chat-items';

/** 递给她的一段：一句话、一份摘要，或者一对请求和结果。 */
export type RequestBlock =
  | { readonly id: string; readonly kind: 'system' | 'user' | 'summary' | 'said'; readonly text: string; readonly format: string; readonly reasoning: string; readonly raw: readonly Message[] }
  | { readonly id: string; readonly kind: 'tool'; readonly tool: ToolLine; readonly raw: readonly Message[] };

/** 一次递过去的消息，按先后变成一段一段。请求和它的结果是一段。 */
export function requestBlocks(messages: readonly Message[], formatOf?: FormatOf): RequestBlock[] {
  const results = new Map(messages.flatMap(message => message.role === 'tool' ? [[message.tool_call_id, message] as const] : [])), blocks: RequestBlock[] = [];
  for (const [index, message] of messages.entries()) {
    const id = String(index), raw = [message];
    if (message.role === 'system') blocks.push({ id, kind: 'system', text: message.content, format: '', reasoning: '', raw });
    else if (message.role === 'user') {
      if (message.content.startsWith(SUMMARY_PREFIX)) { blocks.push({ id, kind: 'summary', text: message.content.slice(SUMMARY_PREFIX.length).trim(), format: '', reasoning: '', raw }); continue; }
      const [text, format] = formatOf?.(message.content) ?? [message.content, ''];
      blocks.push({ id, kind: 'user', text: text.trim(), format: format.trim(), reasoning: '', raw });
    } else if (message.role === 'assistant') {
      if (message.content?.trim()) blocks.push({ id, kind: 'said', text: message.content.trim(), format: '', reasoning: reasoningText(message).trim(), raw });
      for (const call of message.tool_calls ?? []) { const result = results.get(call.id); blocks.push({ id: `${id}/${call.id}`, kind: 'tool', tool: toolLine(call, result?.content ?? null), raw: [{ ...message, content: null, tool_calls: [call] }, ...result ? [result] : []] }); }
    }
  }
  return blocks;
}

/** 一句话里的一截。differs：另一边没有这一截，标出来。 */
export interface Part { readonly text: string; readonly differs: boolean }
export type CompareRow =
  /** 两边一样的几段，收成一行。 */
  | { readonly kind: 'same'; readonly id: string; readonly blocks: readonly RequestBlock[] }
  /** 只有一边有。连着读的几份资料是一行，blocks 有好几段。 */
  | { readonly kind: 'left' | 'right'; readonly id: string; readonly blocks: readonly RequestBlock[]; /** 收成一行的那句，只有工具才有。 */ readonly line: string | null }
  | { readonly kind: 'both'; readonly timeOnly: boolean; readonly id: string; readonly left: RequestBlock; readonly right: RequestBlock; readonly leftParts: readonly Part[]; readonly rightParts: readonly Part[] };
export interface Comparison { readonly rows: readonly CompareRow[]; readonly left: number; readonly right: number; readonly changed: number }

/** 两段是不是一模一样。没做成的请求比显示出来的那句：原文里带着每次都不一样的编号。 */
const whole = (block: RequestBlock): string => block.kind === 'tool' ? `tool|${block.tool.tool}|${block.tool.raw.args}|${block.tool.failed ? block.tool.line : block.tool.raw.result ?? ''}` : `${block.kind}|${block.text}|${block.format}`;
/** 不一样的两段算不算一对：同一个请求，或者同一种话。 */
const pairKey = (block: RequestBlock): string => block.kind === 'tool' ? `tool|${block.tool.tool}|${block.tool.raw.args}` : block.kind;
/** 改同一路径不止一次时，单凭文件名认不出哪两次是一对。 */
function singleEdits(blocks: readonly RequestBlock[]) {
  const edits = new Map<string, number>();
  blocks.forEach((block, index) => {
    if (block.kind !== 'tool' || block.tool.tool !== 'edit_file' || !block.tool.title || block.tool.failed || block.tool.raw.result === null) return;
    const path = block.tool.title;
    edits.set(path, edits.has(path) ? -1 : index);
  });
  return edits;
}

/** 配对后单独认出 unittest 的用时。只认标准汇总行，其他输出和结果字段都得完全一样。 */
function onlyTestTime(left: RequestBlock, right: RequestBlock): boolean {
  if (left.kind !== 'tool' || right.kind !== 'tool' || left.tool.tool !== 'run_tests' || left.tool.failed || right.tool.failed) return false;
  const a = left.tool, b = right.tool;
  const duration = /^(Ran \d+ tests? in )\d+(?:\.\d+)?s(?=\r?\n\r?\n(?:OK|FAILED)\b)/m;
  return a.body !== b.body && duration.test(a.body) && duration.test(b.body)
    && a.body.replace(duration, '$1') === b.body.replace(duration, '$1')
    && a.raw.result?.replace(JSON.stringify(a.body), () => JSON.stringify(b.body)) === b.raw.result;
}
/** 照句子切开，标点和换行跟着前一句。 */
export const sentences = (text: string): string[] => text.match(/[^。！？!?\n]*[。！？!?\n]+|[^。！？!?\n]+$/g) ?? [];
/** 比的时候不看句子后面的换行：后面少了一行，这一行自己没变。写出来的还是两边各自的原样。 */
function sentenceDiff(before: string, after: string): { left: Part[]; right: Part[] } {
  const lefts = sentences(before), rights = sentences(after), left: Part[] = [], right: Part[] = [], plain = (text: string) => text.trimEnd();
  let l = 0, r = 0;
  for (const { count, added, removed } of diffArrays(lefts.map(plain), rights.map(plain))) {
    if (!added) { left.push({ text: lefts.slice(l, l + count).join(''), differs: removed }); l += count; }
    if (!removed) { right.push({ text: rights.slice(r, r + count).join(''), differs: added }); r += count; }
  }
  return { left, right };
}
/** 一段拿来比的字。 */
export const blockText = (block: RequestBlock): string => block.kind === 'tool' ? block.tool.line : block.text;

/** 只有一边有的几段：连着读的几份资料收成一行，别的一段一行。 */
function oneSided(kind: 'left' | 'right', blocks: readonly RequestBlock[]): CompareRow[] {
  const rows: CompareRow[] = [];
  let tools: (RequestBlock & { kind: 'tool' })[] = [];
  const flush = () => {
    for (const group of groupTools(tools.map(block => block.tool))) { const inside = tools.filter(block => group.items.includes(block.tool)); rows.push({ kind, id: `${kind}-${inside[0]!.id}`, blocks: inside, line: group.line }); }
    tools = [];
  };
  for (const block of blocks) if (block.kind === 'tool') tools.push(block); else { flush(); rows.push({ kind, id: `${kind}-${block.id}`, blocks: [block], line: null }); }
  flush();
  return rows;
}

/** 最后一封派活的信以前可能还有问目录的对话。只在各自读了一份手册时把两次读手册也对齐。 */
function taskStart(blocks: readonly RequestBlock[]) {
  const letter = blocks.findLastIndex(block => block.kind === 'user');
  const reads = blocks.flatMap((block, index) => index > letter && block.kind === 'tool' && block.tool.tool === 'read_skill' ? [index] : []);
  return { letter, skill: reads.length === 1 ? reads[0] : undefined };
}

/** 只改变分段的位置，两栏都按原来的先后读。 */
export function compareRows(before: readonly RequestBlock[], after: readonly RequestBlock[], align?: 'skill-task'): Comparison {
  if (!align) return comparePart(before, after);
  const a = taskStart(before), b = taskStart(after);
  if (a.letter < 0 || b.letter < 0) return comparePart(before, after);
  const parts = [comparePart(before.slice(0, a.letter), after.slice(0, b.letter))];
  if (a.skill !== undefined && b.skill !== undefined) {
    parts.push(comparePart(before.slice(a.letter, a.skill), after.slice(b.letter, b.skill)));
    parts.push(comparePart(before.slice(a.skill), after.slice(b.skill), true));
  } else parts.push(comparePart(before.slice(a.letter), after.slice(b.letter)));
  return parts.reduce((x, y) => ({ rows: [...x.rows, ...y.rows], left: x.left + y.left, right: x.right + y.right, changed: x.changed + y.changed }));
}

function comparePart(before: readonly RequestBlock[], after: readonly RequestBlock[], alignSkill = false): Comparison {
  const changes = diffArrays(before.map(whole), after.map(whole)), rows: CompareRow[] = [];
  let l = 0, r = 0, left = 0, right = 0, changed = 0;
  for (let index = 0; index < changes.length; index += 1) {
    const change = changes[index]!, size = change.value.length;
    if (!change.added && !change.removed) { rows.push({ kind: 'same', id: `same-${after[r]!.id}`, blocks: after.slice(r, r + size) }); l += size; r += size; continue; }
    // 一段不一样的地方，两边各有几段：先凑成对，剩下的是只有一边有的。
    const other = changes[index + 1], both = !!other && (change.removed ? other.added : other.removed);
    const mine = change.removed ? size : both ? other.value.length : 0, theirs = change.added ? size : both ? other.value.length : 0;
    if (both) index += 1;
    const lefts = before.slice(l, l + mine), rights = after.slice(r, r + theirs);
    l += mine; r += theirs;
    const leftEdits = singleEdits(lefts), rightEdits = singleEdits(rights);
    let at = 0, from = 0;
    const alone = (to: number, next: number) => { const only = lefts.slice(from, to), extra = rights.slice(at, next); left += only.length; right += extra.length; rows.push(...oneSided('left', only), ...oneSided('right', extra)); };
    for (const [place, block] of lefts.entries()) {
      const path = block.kind === 'tool' && block.tool.title;
      const edit = path && leftEdits.get(path) === place ? rightEdits.get(path) : undefined;
      const found = rights.findIndex((item, i) => i >= at && (
        pairKey(item) === pairKey(block) || i === edit || (alignSkill && block === before[0] && item === after[0])
      ));
      if (found < 0) continue;
      alone(place, found);
      const pair = rights[found]!, parts = sentenceDiff(blockText(block), blockText(pair));
      const timeOnly = onlyTestTime(block, pair);
      rows.push({ kind: 'both', timeOnly, id: `both-${block.id}-${pair.id}`, left: block, right: pair, leftParts: parts.left, rightParts: parts.right });
      if (!timeOnly) changed += 1;
      from = place + 1; at = found + 1;
    }
    alone(lefts.length, rights.length);
  }
  return { rows, left, right, changed };
}
/** 窗口顶上那句：“左边多出 4 段，2 段写得不一样。” */
export function comparisonSaid({ left, right, changed, rows }: Comparison): string {
  const timings = rows.filter(row => row.kind === 'both' && row.timeOnly).length;
  const parts = [left ? `左边多出 ${left} 段` : '', right ? `右边多出 ${right} 段` : '', changed ? `${changed} 段写得不一样` : '', timings ? `${timings} 处只有测试用时不同` : ''].filter(Boolean);
  return parts.length ? `${parts.join('，')}。` : '两边一样。';
}
