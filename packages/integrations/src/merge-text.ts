// 三方合并一个文本文件（第十关，细案第七节）：底是派活那一刻的文件，一边是她这边现在的，一边是帮手副本里的。
// 合得上就给合好的文本；合不上给出每一处冲突：她这边第几行、两边各是什么样。正式运行和任务 4 的冲突回放用的都是这一段。
// 逐段合并用 node-diff3：两边改的不是同一处，就各自合进来；改到同一处、改得不一样，那一处算冲突。两边改得一模一样不算冲突。
import { diff3Merge } from 'node-diff3';

export interface TextConflict { lines: [number, number]; ours: string; theirs: string }
export type TextMergeResult = { ok: true; text: string } | { ok: false; conflicts: TextConflict[] };

/** 按行拆开。最后一行有没有换行符算在那一行里，合回去照原样接上。 */
export function splitLines(text: string): string[] { return text.match(/[^\n]*\n|[^\n]+$/g) ?? []; }
export const lineCount = (text: string): number => Math.max(1, splitLines(text).length);

export function mergeText(base: string, ours: string, theirs: string): TextMergeResult {
  if (ours === theirs || base === theirs) return { ok: true, text: ours };
  if (base === ours) return { ok: true, text: theirs };
  const regions = diff3Merge(splitLines(ours), splitLines(base), splitLines(theirs), { excludeFalseConflicts: true });
  const total = lineCount(ours), conflicts: TextConflict[] = [];
  let text = '';
  for (const region of regions) {
    if (region.ok) { text += region.ok.join(''); continue; }
    // 冲突那一处在她这边从第几行到第几行；她这边那一处是删掉的，就指在删掉的位置上。
    const { a, aIndex, b } = region.conflict, start = Math.min(aIndex + 1, total);
    conflicts.push({ lines: [start, Math.min(Math.max(start, aIndex + a.length), total)], ours: a.join(''), theirs: b.join('') });
  }
  return conflicts.length ? { ok: false, conflicts } : { ok: true, text };
}
