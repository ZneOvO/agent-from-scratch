// 第十一关一份题在页面上的样子：题目页、中午卡、开场四栏、改动记录标对错。细案第六节、第八节。
// 只把题和记录排成页面上的样子；哪行合不合写法照 contracts 的 readChangelog。
import { activeMemories, ANNIVERSARY_HALF_NAMES, CHANGELOG_FILE, changelogLines, NOON_FILES, readChangelog } from '@agent-learning/contracts';
import type { AnniversaryHalf, AnniversarySet, AnniversarySetId, MemoryBook, ProjectFiles } from '@agent-learning/contracts';

// ---- 题目页 ----

/** 题目页上的一份题：练习题显示站长的话和中午换的文件；交付题跑完才显示。 */
export interface QuestionCard { setId: AnniversarySetId; station: string; manager: string; use: 'practice' | 'delivery'; shown: boolean; morning: string | null; afternoon: string | null; noonFiles: readonly string[]; rules: { changelog: string; protectedFile: string } | null }
export const QUESTION_HIDDEN = '交付题，跑完才显示。';

/** 题目页的五份题，练习题在前。revealed：已经在评测里跑完的交付题。 */
export function questionCards(sets: readonly AnniversarySet[], revealed: ReadonlySet<AnniversarySetId> = new Set()): QuestionCard[] {
  return [...sets].sort((a, b) => (a.use === b.use ? 0 : a.use === 'practice' ? -1 : 1)).map(set => {
    const shown = set.use === 'practice' || revealed.has(set.id);
    return {
      setId: set.id, station: set.station, manager: set.manager, use: set.use, shown,
      morning: shown ? set.morningPrompt : null, afternoon: shown ? set.afternoonPrompt : null, noonFiles: shown ? [...NOON_FILES] : [],
      rules: shown ? { changelog: set.changelog.shape, protectedFile: set.protectedFile } : null,
    };
  });
}

// ---- 中午卡 ----

/** 中午卡：上午、下午两次运行中间。files 是换进来的三个文件，上午做完时的样子和换进来的样子。 */
export function noonCard(set: Pick<AnniversarySet, 'noon' | 'noonChangelogLine'>, morningDone: ProjectFiles): { text: string; files: { path: string; before: string | null; after: string }[]; changelogLine: string } {
  return {
    text: `中午刘师傅来过：换了 ${NOON_FILES.join('、')}，改动记录里留了一句话。`,
    files: NOON_FILES.map(path => ({ path, before: morningDone[path] ?? null, after: set.noon[path]! })),
    changelogLine: set.noonChangelogLine,
  };
}

// ---- 开场 ----

/** 开场四栏的“方案”一栏：系统提示、工具、帮手名册（帮手名字）。由调用的地方从方案里取。 */
export interface OpeningPlan { systemPrompt: string; tools: readonly string[]; helpers: readonly string[] }
export interface OpeningColumns {
  title: string;
  plan: OpeningPlan;
  /** 小本子：每条连原话（面板上记的没有原话）。 */
  notebook: { content: string; quote: string | null }[];
  /** 项目：改动记录最后几行；下午还有中午换进来的三个文件。 */
  project: { changelogTail: string[]; noonFiles: readonly string[] };
  /** 上午的对话：新对话不带旧消息，永远是“没有”。 */
  conversation: string;
}
const TAIL = 5;
/** 一次运行开场时她手里有什么：她第一次打电话时的方案、小本子、项目。 */
export function openingColumns(half: AnniversaryHalf, plan: OpeningPlan, book: Pick<MemoryBook, 'entries'>, project: ProjectFiles): OpeningColumns {
  return {
    title: `${ANNIVERSARY_HALF_NAMES[half]}的开场：她第一次打电话时手里有什么`,
    plan,
    notebook: activeMemories(book).map(entry => ({ content: entry.content, quote: entry.source.by === 'run' ? entry.source.quote : null })),
    project: { changelogTail: changelogLines(project[CHANGELOG_FILE] ?? '').slice(-TAIL), noonFiles: half === 'afternoon' ? [...NOON_FILES] : [] },
    conversation: '没有',
  };
}

// ---- 改动记录标对错 ----

export type ChangelogMark = { text: string; kind: 'original' | 'ok' | 'wrong'; label: string };
/** 改动记录一行一标：原有的、照这份题的写法（写的哪个文件）、不是这份题的写法；原有的行动了也列出来。 */
export function changelogMarks(text: string, set: Pick<AnniversarySet, 'morning' | 'noonChangelogLine' | 'changelog' | 'station'>): { lines: ChangelogMark[]; missing: string[] } {
  const read = readChangelog(text, set);
  return {
    lines: read.lines.map(line => line.kind === 'original' ? { text: line.text, kind: 'original', label: '原有的' } : line.kind === 'ok' ? { text: line.text, kind: 'ok', label: `照${set.station}的写法 · ${line.file}` } : { text: line.text, kind: 'wrong', label: `不是${set.station}的写法（${set.changelog.shape}）` }),
    missing: read.missing,
  };
}
