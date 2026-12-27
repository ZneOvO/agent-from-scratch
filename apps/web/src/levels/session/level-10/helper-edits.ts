// 第十关帮手页上改了、还没点“保存”的：“同时几个”、改过的几张卡、正在写的新卡。只管算，不画界面，不存方案。
// 放在工作区里，不放在帮手页自己身上：换一张卡、换一页都还在，点“开始运行”时也知道还有没保存的（SessionWorkspace.tsx）。
import { HelperCardSchema, rosterKeyProblems, RosterSchema, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { HelperCard, Roster } from '@agent-learning/contracts';
import { draftRule } from '../level-09/permissions-view';
import { helperDraft, NEW_HELPER } from './helpers-view';
import type { HelperDraft } from './helpers-view';

/** 改过的一处：base 是动手时存着的样子，draft 是改成的样子。 */
interface Edit<T> { readonly base: T; readonly draft: T }
export interface HelperEdits {
  readonly concurrency?: Edit<number>;
  /** 改过的卡，按存着的名字。 */
  readonly cards?: ReadonlyMap<string, Edit<HelperDraft>>;
  /** 正在写的新卡。 */
  readonly fresh?: HelperDraft;
  /** 正在看哪张：卡的名字，null 是新卡。没点过是第一张，一张都没有就是新卡。 */
  readonly at?: string | null;
}
export const NO_EDITS: HelperEdits = Object.freeze({});
/** 还有没保存的，就先不跑、不评测：翻到帮手页，浮这一句。 */
export const UNSAVED_HELPERS = '“帮手”页改了还没保存。先点“保存”，不想要就点“不改了”。';
/** 替他写好了示例那张，他写了一半、存不了的那张就不留了，说一声。 */
export const FRESH_DROPPED = '照示例写好了。您写了一半的那张没留。';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const cardAt = (roster: Roster, name: string | null) => name === null ? undefined : roster.helpers.find(card => card.name === name);
/** 正在看哪张。那张没了就看第一张。 */
export function shownCard(roster: Roster, { at }: HelperEdits): string | null {
  return at === null || cardAt(roster, at ?? null) ? at ?? null : roster.helpers[0]?.name ?? null;
}
/** “同时几个”现在选着几。改到一半，存着的那份换了（替他做了一步），照换了的。 */
export const shownConcurrency = (roster: Roster, { concurrency: edit }: HelperEdits): number => edit?.base === roster.concurrency ? edit.draft : roster.concurrency;
/** 一张卡现在写成什么样。改到一半，存着的那张换了（替他做了一步、确认卡上加了规则）：换了的那几栏照换了的，别的照他写的。 */
export function shownDraft(roster: Roster, edits: HelperEdits, name: string | null): HelperDraft {
  const card = cardAt(roster, name); if (!card) return edits.fresh ?? { ...NEW_HELPER };
  const saved = helperDraft(card), edit = edits.cards?.get(card.name);
  return edit ? Object.fromEntries(Object.entries(saved).map(([key, value]) => { const field = key as keyof HelperDraft; return [key, same(edit.base[field], value) ? edit.draft[field] : value]; })) as unknown as HelperDraft : saved;
}
/** 这张卡有没有没保存的。null 是新卡：写了字就算。 */
export function cardUnsaved(roster: Roster, edits: HelperEdits, name: string | null): boolean {
  const card = cardAt(roster, name);
  return !same(shownDraft(roster, edits, name), card ? helperDraft(card) : NEW_HELPER);
}
export const helpersUnsaved = (roster: Roster, edits: HelperEdits): boolean => shownConcurrency(roster, edits) !== roster.concurrency || cardUnsaved(roster, edits, null) || roster.helpers.some(card => cardUnsaved(roster, edits, card.name));

/** 在一张卡上改了一栏。 */
export function withCardEdit(roster: Roster, edits: HelperEdits, name: string | null, next: Partial<HelperDraft>): HelperEdits {
  const card = cardAt(roster, name), draft = { ...shownDraft(roster, edits, name), ...next };
  return card ? { ...edits, cards: new Map(edits.cards).set(card.name, { base: helperDraft(card), draft }) } : { ...edits, at: null, fresh: draft };
}
export const withConcurrencyEdit = (roster: Roster, edits: HelperEdits, draft: number): HelperEdits => ({ ...edits, concurrency: { base: roster.concurrency, draft } });
/** 新卡不写了，或者删掉了一张：它改过的也不留，回到第一张。 */
export function withoutCard({ fresh, cards, at: _at, ...rest }: HelperEdits, name: string | null): HelperEdits {
  const left = new Map(cards); if (name !== null) left.delete(name);
  return { ...rest, cards: left, ...name !== null && fresh ? { fresh } : {} };
}

/** 照她那几样工具的顺序排，她没有的放最后（存的时候会指出来）。 */
const herOrder = (keys: readonly string[], herTools: readonly string[]) => [...herTools.filter(key => keys.includes(key)), ...keys.filter(key => !herTools.includes(key))];
function draftCard(draft: HelperDraft, herTools: readonly string[]): { card: HelperCard } | { problems: string[] } {
  const rules = draft.rules.map(draftRule), bad = rules.flatMap((item, at) => item.ok ? [] : [`第 ${at + 1} 条规则：${item.message}`]);
  if (bad.length) return { problems: bad };
  const card = HelperCardSchema.safeParse({ name: draft.name.trim(), when: draft.when.trim(), badge: draft.badge, keys: herOrder(draft.keys, herTools), permissions: { mode: draft.mode, rules: rules.map(item => (item as Extract<typeof item, { ok: true }>).rule) }, maxModelCalls: draft.maxModelCalls });
  return card.success ? { card: card.data } : { problems: messages(card.error.issues) };
}
const messages = (issues: readonly { message: string }[]) => [...new Set(issues.map(issue => issue.message))];
/**
 * 点“保存”：没保存的一起存，有一处存不了就都不存。能存给新的一份，和存好以后看哪张；不能存给几句为什么，和是哪张的毛病。
 * 正看着空的新卡、别处也没改，就是要存这张空的：照样说缺什么。
 */
export function savedRoster(roster: Roster, edits: HelperEdits, herTools: readonly string[]): { ok: true; roster: Roster; at: string | null } | { ok: false; at: string | null; problems: string[] } {
  const at = shownCard(roster, edits), named = new Map<string | null, HelperCard>(), adding = cardUnsaved(roster, edits, null) || at === null && !helpersUnsaved(roster, edits);
  for (const name of [...roster.helpers.map(card => card.name).filter(name => cardUnsaved(roster, edits, name)), ...adding ? [null] : []]) {
    const written = draftCard(shownDraft(roster, edits, name), herTools);
    if ('problems' in written) return { ok: false, at: name, problems: written.problems };
    named.set(name, written.card);
  }
  const helpers = [...roster.helpers.map(card => named.get(card.name) ?? card), ...named.has(null) ? [named.get(null)!] : []];
  if (helpers.length > SUBAGENT_LIMITS.maxHelpers) return { ok: false, at: null, problems: [`最多 ${SUBAGENT_LIMITS.maxHelpers} 个帮手。`] };
  const parsed = RosterSchema.safeParse({ helpers, concurrency: shownConcurrency(roster, edits) });
  if (!parsed.success) return { ok: false, at, problems: messages(parsed.error.issues) };
  for (const [name, card] of named) { const keys = rosterKeyProblems({ ...parsed.data, helpers: [card] }, herTools); if (keys.length) return { ok: false, at: name, problems: keys.map(item => item.message) }; }
  return { ok: true, roster: parsed.data, at: named.get(at)?.name ?? at };
}
