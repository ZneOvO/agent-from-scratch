// 项目页上的大白话：程序改了哪些行，测试跑出来怎样。细案第八节（docs/plans/browser-only/level-09-spec.md）。
// 改动用 jsdiff 按行比；测试结果照沙箱回来的写，没过的每条用测试里写的那句话。“对照”里的“改了哪些行”也用这里的。
import { diffLines } from 'diff';
import { PROJECT_LIMITS, testCounts } from '@agent-learning/contracts';
import type { ProjectFiles, SandboxTestProblem, SandboxTestResult } from '@agent-learning/contracts';

/** 一行改动。old 是底稿里的行号，new 是现在的行号；只在一边有的那一边是 null。 */
export interface ChangedLine { kind: 'removed' | 'added'; text: string; old: number | null; new: number | null }
/** 连着的一段改动：先是去掉的行，后是加上的行。 */
export interface ChangeBlock { lines: ChangedLine[] }
export type FileChange =
  | { path: string; kind: 'deleted'; summary: string }
  | { path: string; kind: 'added'; summary: string; blocks: ChangeBlock[] }
  | { path: string; kind: 'changed'; summary: string; blocks: ChangeBlock[] };

const split = (text: string): string[] => { const lines = text.split('\n'); if (lines.at(-1) === '') lines.pop(); return lines; };
const range = (from: number, count: number) => count <= 1 ? `第 ${from} 行` : `第 ${from}–${from + count - 1} 行`;
/** 片段太长就不在一句话里摆出来。 */
const FRAGMENT_LIMIT = 40;
// 往两边扩到一个完整的“词”：range(6) 而不是 6。遇到空格、逗号、冒号、等号就停。
const STOP = /[\s,:;=]/;
const OPENERS = '([{', CLOSERS = ')]}';
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', ')': '(', ']': '[', '}': '{' };

/** 一行里改了的那一段，扩到完整的词。显示前去掉两端的空白。 */
export function changedFragment(before: string, after: string): { before: string; after: string } {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
  let endBefore = before.length, endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) { endBefore -= 1; endAfter -= 1; }
  // 两边都只是加了或去掉一段时，不往外扩，免得把没改的词也算进来。
  if (endBefore > start && endAfter > start) {
    while (start > 0 && !STOP.test(before[start - 1]!)) start -= 1;
    while (endBefore < before.length && endAfter < after.length && before[endBefore] === after[endAfter] && !STOP.test(before[endBefore]!)) { endBefore += 1; endAfter += 1; }
    // 扩出去的括号配不上对就退回来：range(6) 而不是 range(6)}。
    const unbalanced = (text: string, mark: string) => { const pair = PAIRS[mark]!; return [...text].filter(c => c === mark).length > [...text].filter(c => c === pair).length; };
    while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1] && CLOSERS.includes(before[endBefore - 1]!)
      && unbalanced(before.slice(start, endBefore), before[endBefore - 1]!) && unbalanced(after.slice(start, endAfter), before[endBefore - 1]!)) { endBefore -= 1; endAfter -= 1; }
    while (start < endBefore && start < endAfter && before[start] === after[start] && OPENERS.includes(before[start]!)
      && unbalanced(before.slice(start, endBefore), before[start]!) && unbalanced(after.slice(start, endAfter), before[start]!)) start += 1;
  }
  return { before: before.slice(start, endBefore).trim(), after: after.slice(start, endAfter).trim() };
}

/** 只改了一行时的那句话：原来是什么、现在是什么。 */
function oneLine(path: string, line: number, before: string, after: string): string {
  const part = changedFragment(before, after), whole = { before: before.trim(), after: after.trim() };
  // 片段去掉空白后可能都为空，也可能留下同一个词（例如制表符改成空格）。回到原行判断缩进。
  if (part.before === part.after) {
    const at = `${path} 第 ${line} 行`, text = before.trimStart();
    if (text && text === after.trimStart()) {
      const left = before.length - text.length, right = after.length - text.length;
      if (before.startsWith(' '.repeat(left)) && after.startsWith(' '.repeat(right))) {
        return `${at}的缩进从 ${left} 个空格改成了 ${right} 个空格。`;
      }
      return `${at}只调整了行首的缩进。`;
    }
    return `${at}只改了空白字符。`;
  }
  const shown = [...part.before].length > FRAGMENT_LIMIT || [...part.after].length > FRAGMENT_LIMIT ? whole : part;
  if (!shown.before) return `${path} 改了 1 行：第 ${line} 行，加上了 \`${shown.after}\`。`;
  if (!shown.after) return `${path} 改了 1 行：第 ${line} 行，去掉了 \`${shown.before}\`。`;
  return `${path} 改了 1 行：第 ${line} 行，原来是 \`${shown.before}\`，现在是 \`${shown.after}\`。`;
}

/** 一个文件和底稿比：一段一段的改动，和开头那句大白话。 */
export function fileChange(path: string, before: string | undefined, after: string | undefined): FileChange | null {
  if (before === after) return null;
  if (after === undefined) return { path, kind: 'deleted', summary: `${path} 这个文件被删了。` };
  if (before !== undefined && before.replace(/\n$/, '') === after.replace(/\n$/, '')) return { path, kind: 'changed', summary: `${path} 只改了文件末尾的换行。`, blocks: [] };
  if (before === undefined) return { path, kind: 'added', summary: `${path} 这个文件是新加的，有 ${split(after).length} 行。`, blocks: [{ lines: split(after).map((text, index) => ({ kind: 'added', text, old: null, new: index + 1 })) }] };
  const blocks: ChangeBlock[] = [], places: string[] = [];
  let oldLine = 1, newLine = 1, current: ChangedLine[] = [], changed = 0;
  const close = () => {
    if (!current.length) return;
    const removed = current.filter(line => line.kind === 'removed'), added = current.filter(line => line.kind === 'added');
    changed += Math.max(removed.length, added.length);
    places.push(added.length ? range(added[0]!.new!, added.length) : `删了原来的${range(removed[0]!.old!, removed.length)}`);
    blocks.push({ lines: current }); current = [];
  };
  for (const part of diffLines(before, after)) {
    const lines = split(part.value);
    if (part.removed) for (const text of lines) current.push({ kind: 'removed', text, old: oldLine++, new: null });
    else if (part.added) for (const text of lines) current.push({ kind: 'added', text, old: null, new: newLine++ });
    else { close(); oldLine += lines.length; newLine += lines.length; }
  }
  close();
  const only = blocks.length === 1 ? blocks[0]!.lines : null;
  if (only?.length === 2 && only[0]!.kind === 'removed' && only[1]!.kind === 'added') return { path, kind: 'changed', summary: oneLine(path, only[1]!.new!, only[0]!.text, only[1]!.text), blocks };
  return { path, kind: 'changed', summary: `${path} 改了 ${changed} 行：${places.join('、')}。`, blocks };
}

/** 现在的程序和底稿比，一个文件一块，按路径排。没改就是空的。 */
export function projectChanges(baseline: ProjectFiles, current: ProjectFiles): FileChange[] {
  return [...new Set([...Object.keys(baseline), ...Object.keys(current)])].sort()
    .flatMap(path => { const change = fileChange(path, baseline[path], current[path]); return change ? [change] : []; });
}

/** 测试结果的大白话。lines 是没过的每条一行；detail 是那条的补充（比如周报原文）。 */
export interface TestView { tone: 'passed' | 'failed' | 'broken'; headline: string; lines: { text: string; detail?: string }[] }

/** 断言没过时，测试里写的那句话（“ : ”后面那段）；第一行当这一条，后面的当补充。 */
function said(problem: SandboxTestProblem): { text: string; detail?: string } {
  const at = problem.message.indexOf(' : '), message = at >= 0 ? problem.message.slice(at + 3) : problem.message;
  const [first = '', ...rest] = message.split('\n'), detail = rest.join('\n').trim(), text = first.trim();
  // 后面还有补充时，第一行多半以冒号结尾（“周报是：”），照原样留着。
  if (detail) return { text, detail };
  return { text: /[。！？：]$/.test(text) ? text : `${text}。` };
}
const shortName = (test: string) => test.split('.').at(-1) ?? test;
/** 导入不了的原因，写成大白话：找不到哪个文件。认不出的照原样给。 */
export function loadReason(message: string): string {
  const file = /^FileNotFoundError: .*?'([^']+)'$/.exec(message);
  if (file) return `找不到 ${file[1]}`;
  const module = /^ModuleNotFoundError: No module named '([^']+)'$/.exec(message);
  if (module) return `找不到 ${module[1]!.replaceAll('.', '/')}.py`;
  return message;
}

export function testView(result: SandboxTestResult): TestView {
  if (result.status === 'timeout') return { tone: 'broken', headline: `测试跑了 ${Math.round(result.timeoutMs / 1000)} 秒还没完，停下了。`, lines: [] };
  if (result.status === 'crashed') return { tone: 'broken', headline: `测试没能跑：${result.message}`, lines: [] };
  const counts = testCounts(result), loads = result.problems.filter(problem => problem.kind === 'load');
  if (loads.length && loads.length === result.problems.length && counts.passed === 0) return { tone: 'broken', headline: `测试没能跑起来：${loadReason(loads[0]!.message)}。`, lines: loads.slice(1).map(problem => ({ text: `${loadReason(problem.message)}。` })) };
  if (result.testsRun === 0) return { tone: 'broken', headline: '一条测试也没找到。', lines: [] };
  const lines = result.problems.map(problem => problem.kind === 'failure' ? said(problem)
    : problem.kind === 'load' ? { text: `有个测试文件没能导入：${loadReason(problem.message)}。` }
    : { text: `${shortName(problem.test)} 出错了：${problem.message}` });
  const skipped = counts.skipped ? `，跳过 ${counts.skipped} 条` : '';
  if (!result.problems.length && result.exitCode === 0) return { tone: 'passed', headline: `${counts.total} 条测试，全过了${skipped}。`, lines: [] };
  return { tone: 'failed', headline: `${counts.total} 条测试，过了 ${counts.passed} 条，没过 ${counts.total - counts.passed - counts.skipped} 条${skipped}。`, lines };
}

/** 测试最多等多久（秒），写在按钮旁边。 */
export const TEST_SECONDS = Math.round(PROJECT_LIMITS.testTimeoutMs / 1000);
