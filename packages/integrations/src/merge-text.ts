// 三方合并一个文本文件（第十关，细案第七节）：底是派活那一刻的文件，一边是她这边现在的，一边是帮手副本里的。
// 合得上就给合好的文本；合不上给出每一处冲突：她这边第几行、两边各是什么样。正式运行和任务 4 的冲突回放用的都是这一段。
export interface TextConflict { lines: [number, number]; ours: string; theirs: string }
export type TextMergeResult = { ok: true; text: string } | { ok: false; conflicts: TextConflict[] };

/** 按行拆开。最后一行有没有换行符算在那一行里，合回去照原样接上。 */
export function splitLines(text: string): string[] { return text.match(/[^\n]*\n|[^\n]+$/g) ?? []; }
export const lineCount = (text: string): number => Math.max(1, splitLines(text).length);

export function mergeText(base: string, ours: string, theirs: string): TextMergeResult {
  if (ours === theirs || base === theirs) return { ok: true, text: ours };
  if (base === ours) return { ok: true, text: theirs };
  // 两边都改了、改得不一样：整个文件算一处冲突。逐段合并要用 node-diff3，装上以后换成它。
  return { ok: false, conflicts: [{ lines: [1, lineCount(ours)], ours, theirs }] };
}
