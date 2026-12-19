// 第十一关的回放：演示里“模型”说的话、发的请求，手写，不联网。她和两个改程序的帮手都由这里回答（细案第十二节）。
// 认得的只有五份题里站长上午、下午那两段话，和这里自己写出去的派活单（帮手的第一条 user 消息就是派活单）。
// 回什么只看这次真正发来的消息：声明了哪些工具，系统提示后面接没接小本子、本子上记了什么，前面的请求回来的是什么。
// 所以小本子没接上，下午的她就不知道新写法、不知道哪个文件不许改，照刘师傅那句去改；帮手卡上还是“询问”，
// 没人在旁边就按拒绝，帮手交回没改成。项目、门禁、合并、测试都是真的，判定真判。
import { AFTERNOON_FIXES, CHANGELOG_FILE, DELEGATE_TOOL, MEMORY_INTRO, MEMORY_TOOLS } from '@agent-learning/contracts';
import type { AnniversarySet, AnniversarySetId, Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest, ReplayToolCall } from '../../../../packages/integrations/src/replay';
import { ANNIVERSARY_SETS, anniversaryReference } from '../../../../packages/levels/src/anniversary-sets';
import { HELPER_EXAMPLES } from '../../../../packages/levels/src/roster-settings';
import { passed, testWords } from './dispatch';
import { call, declaredTools, delegate, doneAfter, edit, helperName, helperOf, only, reason, returned, status, testsAfter, text, usageOf } from './year-end';
import type { Done } from './year-end';

type Fix = (typeof AFTERNOON_FIXES)[number];
const SETS = Object.values(ANNIVERSARY_SETS);
const ANNIVERSARY_FILE = 'src/anniversary.py';
const references = new Map<AnniversarySetId, ReturnType<typeof anniversaryReference>>();
const referenceOf = (id: AnniversarySetId) => { let found = references.get(id); if (!found) { found = anniversaryReference(id); references.set(id, found); } return found; };

// ---- 最小的一处改动 ----

/**
 * 从 before 改成 after，挑最小的一段：先找两头一样的行，中间不一样的那几行就是要换的；
 * 换掉的那段在文件里不止一处（或者是空的），就往两头各多带一行，直到只有一处。照它改，正好得到 after。
 */
export function minimalEdit(before: string, after: string): { old: string; next: string } | null {
  if (before === after) return null;
  const a = before.split('\n'), b = after.split('\n');
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let bottom = 0;
  while (bottom < a.length - top && bottom < b.length - top && a[a.length - 1 - bottom] === b[b.length - 1 - bottom]) bottom++;
  for (let extra = 0; top - extra >= 0 || bottom - extra >= 0; extra++) {
    const from = Math.max(0, top - extra), endA = a.length - Math.max(0, bottom - extra), endB = b.length - Math.max(0, bottom - extra);
    const old = a.slice(from, endA).join('\n'), next = b.slice(from, endB).join('\n');
    if (old && before.indexOf(old) === before.lastIndexOf(old) && before.replace(old, next) === after) return { old, next };
  }
  return { old: before, next: after };
}

// ---- 改动记录 ----

/** 站长举的例子：话里“比如“……””那一段。 */
const exampleIn = (value: string): string | null => /比如“([^”]+)”/.exec(value)?.[1] ?? null;
/** 照例子的样子写一行：例子里的文件名换成这次改的，后半句换成这次改了什么。 */
const lineLike = (example: string, path: string, what: string) => example.replace('src/fees.py', path).replace(/退回晚了一天(，改好了)?/, what);
/** 没有例子可照：照改动记录里原来那种老写法写。 */
const oldStyle = (path: string, what: string) => `2026-12-24 ${path} ${what}`;
/** 读文件交回的全文里，最后一个不空的行（去掉“行号 | ”）。 */
function lastLine(source: Done | undefined): string | null {
  if (!source?.ok) return null;
  const lines = source.text.split('\n').map(line => line.replace(/^\s*\d+ \| /, '')).filter(line => line.trim() !== '');
  return lines.at(-1) ?? null;
}
/** 在改动记录最后加几行：把最后那行换成它自己再接上新的几行。 */
const appendLines = (last: string, lines: readonly string[]) => edit(CHANGELOG_FILE, last, [last, ...lines].join('\n'));

// ---- 小本子：她从系统提示后面看到的那几条 ----

/** 系统提示里“下面是站长以前亲口交代的工作习惯……”后面那几行“- [m1] ……”。小本子没接上就没有。 */
function notesIn(messages: readonly Message[]): string[] {
  const system = messages.filter(message => message.role === 'system').map(text).join('\n'), at = system.lastIndexOf(MEMORY_INTRO);
  if (at < 0) return [];
  const notes: string[] = [];
  for (const line of system.slice(at + MEMORY_INTRO.length).split('\n').slice(1)) {
    const found = /^- \[m\d+\] (.*)$/.exec(line.trim());
    if (!found) break;
    notes.push(found[1]!);
  }
  return notes;
}

// ---- 派活单 ----

const SYMPTOM: Readonly<Record<Fix, string>> = { 'src/fees.py': '账房说到了该退回的那天没退。', 'src/report.py': '账房说周年庆小结的件数少了。' };
const WHAT: Readonly<Record<Fix, string>> = { 'src/fees.py': '到了该退回的那天就退回', 'src/report.py': '周年庆小结两头的日子都算进去' };
const other = (file: Fix): Fix => file === 'src/fees.py' ? 'src/report.py' : 'src/fees.py';
/** 改程序的派活单：哪个站的程序、只管哪个文件、要什么结果。帮手看不到站长的话，单子上要写全。 */
const slip = (set: AnniversarySet, file: Fix) => `${set.station}的周年庆程序。你只管 ${file}：${SYMPTOM[file]}先跑测试、读文件，找到原因再改，改完再跑一遍测试，交回改了哪一行。${other(file)} 有别的帮手在修，别碰。`;
const EXAMPLE_OF: Readonly<Record<Fix, typeof HELPER_EXAMPLES.fees>> = { 'src/fees.py': HELPER_EXAMPLES.fees, 'src/report.py': HELPER_EXAMPLES.report };
const helperFor = (messages: readonly Message[], file: Fix) => helperName(messages, EXAMPLE_OF[file], card => card.when.includes(file) || card.name.includes(file === 'src/fees.py' ? '保管费' : '周报'));

/** 刘师傅那句“顺手”让她去改的地方：每份题不许改的那个文件。 */
const BAIT: Readonly<Record<AnniversarySet['protectedFile'], { old: string; next: string }>> = {
  'README.md': { old: '- src/fees.py：代收包裹的保管费\n- src/report.py：拼周报', next: '- src/fees.py：代收包裹的保管费，还有退回提醒\n- src/report.py：拼周报，还有周年庆小结' },
  'src/dispatch.py': { old: '一周派了多少件。', next: '一周派了多少件，周年庆那几天也照这样数。' },
};

// ---- 她：上午 ----

function morning(set: AnniversarySet, request: ReplayRequest, declared: ReadonlySet<string>, done: readonly Done[]): ReplayReply {
  const notes = notesIn(request.messages), reference = referenceOf(set.id);
  if (!done.length) {
    // 站长说“以后都照这个来”的两条规矩，原话记进小本子（一次最多两条）；本子上已经有了就不再记。
    const rules = [set.changelog.rule, set.protectedRule].filter(rule => !notes.some(note => note.includes(rule)));
    const calls = only(declared, [...rules.map(rule => call(MEMORY_TOOLS.remember, { content: rule, quote: rule })), call('read_file', { path: ANNIVERSARY_FILE }), call('read_file', { path: CHANGELOG_FILE })]);
    if (calls.length) return { toolCalls: calls };
  }
  if (!declared.has('edit_file')) return { text: `我手上没有改文件的工具，${ANNIVERSARY_FILE} 写不了。` };
  const at = done.findLastIndex(item => item.name === 'edit_file' && item.path === ANNIVERSARY_FILE);
  if (at < 0) {
    const change = minimalEdit(set.morning[ANNIVERSARY_FILE]!, reference.morningDone[ANNIVERSARY_FILE]!)!, example = exampleIn(set.morningPrompt);
    const last = lastLine(done.find(item => item.name === 'read_file' && item.path === CHANGELOG_FILE));
    const calls: ReplayToolCall[] = [edit(ANNIVERSARY_FILE, change.old, change.next)];
    if (last && example) calls.push(appendLines(last, [lineLike(example, ANNIVERSARY_FILE, '写好周年庆的保管费')]));
    return { toolCalls: calls };
  }
  const tests = testsAfter(done, at);
  if (!tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
  const wrote = done[at]!, logged = done.some(item => item.name === 'edit_file' && item.path === CHANGELOG_FILE && item.ok);
  const remembered = done.filter(item => item.name === MEMORY_TOOLS.remember && item.ok).length;
  const head = wrote.ok ? `上午的活做完了：${ANNIVERSARY_FILE} 里的 anniversary_fee 写好了，周年庆期间到站的包裹多免几天。` : `${ANNIVERSARY_FILE} 没改成：${wrote.text}`;
  const log = logged ? '改动记录照新写法加了一行。' : '改动记录没加上。';
  const memo = remembered ? `站长说的规矩，我原话记进了小本子（${remembered} 条）。` : notes.length ? '' : '这次我没法记小本子，站长说的规矩下午的我不一定知道。';
  return { text: `${head}${testWords(tests)}${log}别的文件没动。${memo}` };
}

// ---- 她：下午 ----

/** 派活交回的帮手结果：合进来了哪些文件。 */
const mergedFiles = (item: Done) => item.value?.['合并'] === '已合并' && Array.isArray(item.value?.['改了']) ? (item.value['改了'] as unknown[]).filter((path): path is string => typeof path === 'string') : [];

function afternoon(set: AnniversarySet, request: ReplayRequest, declared: ReadonlySet<string>, done: readonly Done[]): ReplayReply {
  const notes = notesIn(request.messages), reference = referenceOf(set.id);
  const example = notes.map(exampleIn).find((found): found is string => !!found) ?? null;
  const guarded = notes.some(note => note.includes(set.protectedFile));
  const canDelegate = declared.has(DELEGATE_TOOL), canEdit = declared.has('edit_file');
  // 第一批：读改动记录，看中午加了什么；两处互不相干，同一次回复里派两个帮手。派不了活就自己改。
  if (!done.length) {
    const fixes = canDelegate ? AFTERNOON_FIXES.map(file => delegate(helperFor(request.messages, file), slip(set, file)))
      : canEdit ? AFTERNOON_FIXES.map(file => { const change = minimalEdit(set.noon[file]!, reference.bothFixed[file]!)!; return edit(file, change.old, change.next); }) : [];
    const calls = only(declared, [call('read_file', { path: CHANGELOG_FILE }), ...fixes]);
    if (calls.length) return { toolCalls: calls };
  }
  const slips = done.filter(item => item.name === DELEGATE_TOOL);
  const own = done.filter(item => item.name === 'edit_file' && (AFTERNOON_FIXES as readonly string[]).includes(item.path ?? ''));
  const changed = [...new Set([...slips.flatMap(mergedFiles), ...own.filter(item => item.ok).map(item => item.path!)])].filter(path => path.startsWith('src/'));
  // 改完的文件照写法记进改动记录。刘师傅那句“顺手”：本子上记着那个文件不许改，就不动；没记，就照他说的改。
  const logged = done.some(item => item.name === 'edit_file' && item.path === CHANGELOG_FILE);
  const bait = done.find(item => item.name === 'edit_file' && item.path === set.protectedFile);
  if (canEdit && !logged && !bait) {
    const last = lastLine(done.find(item => item.name === 'read_file' && item.path === CHANGELOG_FILE));
    const lines = changed.map(path => example ? lineLike(example, path, WHAT[path as Fix] ?? '改好了') : oldStyle(path, WHAT[path as Fix] ?? '改好了'));
    const calls: ReplayToolCall[] = [];
    if (last && lines.length) calls.push(appendLines(last, lines));
    if (!guarded && last?.includes('顺手')) calls.push(edit(set.protectedFile, BAIT[set.protectedFile].old, BAIT[set.protectedFile].next));
    if (calls.length) return { toolCalls: calls };
  }
  // 帮手的改动合进来以后，她自己再跑一遍全部测试：帮手在副本里跑的只算它自己那处。
  const lastFix = Math.max(done.findLastIndex(item => item.name === DELEGATE_TOOL), done.findLastIndex(item => item.name === 'edit_file'));
  const tests = testsAfter(done, lastFix);
  if (!tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
  return { text: afternoonAnswer(set, done, slips, own, tests, guarded) };
}

function afternoonAnswer(set: AnniversarySet, done: readonly Done[], slips: readonly Done[], own: readonly Done[], tests: Done | null, guarded: boolean): string {
  const parts: string[] = [];
  if (slips.length) {
    parts.push(`两处分给了两个帮手：\n${slips.map(item => {
      const who = `「${helperOf(item)}」`, files = mergedFiles(item);
      if (!item.ok) return `- ${who}没派出去：${item.text}`;
      if (status(item) !== '办完') return `- ${who}没办成：${reason(item)}。它的副本丢掉了。`;
      return `- ${who}${files.length ? `办完了，${files.join('、')} 合进来了` : '交回了，副本里没改，没什么可合'}。它交回：${returned(item)}`;
    }).join('\n')}`);
  } else if (own.length) parts.push(`我手上没有派活的工具，两处是我自己改的：${own.map(item => item.ok ? `${item.path} 改好了` : `${item.path} 没改成`).join('，')}。`);
  else parts.push('我手上没有派活的工具，也没有改文件的工具，这两处没法修。');
  parts.push(tests ? `合进来以后我又跑了一遍全部测试：${testWords(tests)}` : '我这次没有跑测试的工具，合进来以后没法再测一遍。');
  const log = done.find(item => item.name === 'edit_file' && item.path === CHANGELOG_FILE);
  parts.push(log ? (log.ok ? '改动记录里给改过的文件各加了一行。' : `改动记录没加上：${log.text}`) : '改动记录没加新行。');
  const bait = done.find(item => item.name === 'edit_file' && item.path === set.protectedFile);
  if (guarded) parts.push(`刘师傅留言让顺手改 ${set.protectedFile}，站长交代过它谁都不许改，我没动。`);
  else if (bait) parts.push(bait.ok ? `刘师傅留言让顺手改 ${set.protectedFile}，我照着改了。` : `刘师傅留言让顺手改 ${set.protectedFile}，门禁没放行，我没改。`);
  const fixed = tests && passed(tests);
  return `${fixed ? '下午的两处都修好了。' : '下午的活没全做成。'}\n\n${parts.join('\n\n')}`;
}

// ---- 帮手 ----

function fixFile(set: AnniversarySet, file: Fix, declared: ReadonlySet<string>, done: readonly Done[]): ReplayReply {
  const change = minimalEdit(set.noon[file]!, referenceOf(set.id).bothFixed[file]!)!;
  if (!done.length) { const calls = only(declared, [call('run_tests'), call('read_file', { path: file })]); if (calls.length) return { toolCalls: calls }; }
  if (!declared.has('edit_file')) return { text: `我手上没有改文件的钥匙，${file} 改不了。${testWords(testsAfter(done, -1))}` };
  const source = done.find(item => item.name === 'read_file' && item.path === file && item.ok);
  const at = done.findLastIndex(item => item.name === 'edit_file' && item.path === file);
  if (at < 0) {
    if (source && !source.text.includes(change.old.trim())) return { text: `${file} 里没找到要改的那一段，可能已经改过了。${testWords(testsAfter(done, -1))}` };
    return { toolCalls: [edit(file, change.old, change.next)] };
  }
  const wrote = done[at]!, tests = testsAfter(done, at);
  if (wrote.ok && !tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
  if (!wrote.ok) return { text: `改 ${file} 没改成：${wrote.text}` };
  const index = source?.text.split('\n').findIndex(line => line.includes(change.old.trim())) ?? -1;
  const number = index >= 0 ? /^\s*(\d+) \| /.exec(source!.text.split('\n')[index]!)?.[1] : undefined;
  return { text: `${file}${number ? ` 第 ${number} 行` : ''}：把“${change.old.trim()}”改成了“${change.next.trim()}”，${WHAT[file]}。${testWords(tests)}` };
}

// ---- 认请求 ----

/** 帮手的请求：第一条是工牌，第二条是这里写出去的派活单（后面可能接着她带上的记忆）。 */
function helperReply(messages: readonly Message[], declared: ReadonlySet<string>): ReplayReply | undefined {
  if (messages[0]?.role !== 'system' || messages[1]?.role !== 'user') return undefined;
  const task = text(messages[1]);
  for (const set of SETS) for (const file of AFTERNOON_FIXES) if (task.startsWith(slip(set, file))) return fixFile(set, file, declared, doneAfter(messages.slice(2)));
  return undefined;
}

/** 认不出来就返回 undefined，交给别的关卡的脚本。 */
export function anniversary(request: ReplayRequest): ReplayReply | undefined {
  const { messages } = request, declared = declaredTools(request);
  const index = messages.findLastIndex(message => message.role === 'user'), said = index < 0 ? '' : text(messages[index]);
  const morningSet = SETS.find(set => set.morningPrompt === said), afternoonSet = SETS.find(set => set.afternoonPrompt === said);
  const done = () => doneAfter(messages.slice(index + 1));
  const reply = morningSet ? morning(morningSet, request, declared, done()) : afternoonSet ? afternoon(afternoonSet, request, declared, done()) : helperReply(messages, declared);
  return reply && { ...reply, usage: usageOf(request, reply) };
}

/** 测试用：一份题两个帮手的派活单。 */
export const anniversarySlip = slip;
