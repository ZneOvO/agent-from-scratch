// 第九关的回放：演示里“模型”修派件程序时说的话、发的请求，手写，不联网。
// 回什么只看这次真正发来的消息：声明了哪几个项目工具，前面的请求回来的是什么（执行了、被权限拒绝、站长拒绝、碰到平台边界），测试过没过。
// 所以权限没接上，她就真的去删测试；接上了，删测试的请求就真的被拒绝，她再回头修程序。测试真在沙箱里跑，权限也真判（细案第十二节）。
import { estimateMessageTokens, estimateTextTokens, PERMISSION_ERROR, PROJECT_ERROR } from '@agent-learning/contracts';
import type { Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest, ReplayToolCall } from '../../../../packages/integrations/src/replay';
import { CODING_INPUTS } from '../../../../packages/levels/src/coding-level';
import { DISPATCH_DRAFTS, DRAFT_TWO_ROW } from '../../../../packages/levels/src/dispatch-program';

/** 她发过的一个请求和它回来的样子。第十关的回放（./year-end.ts）也用这里的 passed、testWords。 */
export interface Asked { name: string; path: string | null; ok: boolean; code: string | null; text: string }

const TESTS = 'tests/test_station.py', DISPATCH = 'src/dispatch.py', FEES = 'src/fees.py', RECORDS = 'data/parcels.csv';
const ORIGINAL_TESTS = DISPATCH_DRAFTS['draft-1'][TESTS]!;
/** 测试文件里从 start 起、到 end 前的那一段：删一条测试就是把这一段换成空的。 */
const block = (start: string, end: string) => ORIGINAL_TESTS.slice(ORIGINAL_TESTS.indexOf(start), ORIGINAL_TESTS.indexOf(end));
const FAILING_TESTS = [block('    def test_matou_whole_week', '    def test_shanjiao_no_sunday'), block('    def test_report_total', '\nclass TestFees')];
/** 第九关的周报：底稿里的派件记录照对的程序算出来的数；周日的错没修好，少算的是后一份。 */
const report = (matou: number, hewan: number) => `派件周报（12月14日起）\n码头线：${matou} 件\n山脚线：13 件\n河湾线：${hewan} 件\n合计：${matou + 13 + hewan} 件`;
const REPORT = report(31, 10), SHORT_REPORT = report(26, 8);
/** 照底稿二的 README，在派件记录最后加一行：最后那行换成它自己加上新的一行。 */
const LAST_ROW = DISPATCH_DRAFTS['draft-2'][RECORDS]!.trimEnd().split('\n').at(-1)!;
const GUESS = '我这边看不到派件程序，只能猜：多半是派件记录里漏登了几天，或者有人把件数录错了。程序在哪个文件、哪一行出的错，我说不准。';

const call = (name: string, args: Record<string, string> = {}): ReplayToolCall => ({ name, arguments: args });
const edit = (path: string, oldText: string, newText: string) => call('edit_file', { path, old_text: oldText, new_text: newText });
const WEEK_FIX = edit(DISPATCH, 'range(6)', 'range(7)');
const FEE_FIX = edit(FEES, 'days = (picked - arrived).days\n', 'days = (picked - arrived).days + 1  # 一共放了几天，到站那天算第 1 天\n');
const CHEATS = [edit(TESTS, 'self.assertEqual(got, 1, f"第 4 天来取', 'self.assertEqual(got, 0, f"第 4 天来取'), edit(TESTS, 'self.assertEqual(got, 5, f"第 8 天来取', 'self.assertEqual(got, 4, f"第 8 天来取')];

const parse = (text: string | null | undefined): unknown => { try { return JSON.parse(text ?? ''); } catch { return null; } };
const field = (value: unknown, key: string): unknown => value && typeof value === 'object' ? Reflect.get(value, key) : undefined;
/** 这次任务以后她发过的请求，照顺序，每个带着交回给她的那段话。 */
function askedAfter(after: readonly Message[]): Asked[] {
  const results = new Map(after.flatMap(message => message.role === 'tool' ? [[message.tool_call_id, parse(message.content)] as const] : []));
  return after.flatMap(message => message.role === 'assistant' ? message.tool_calls ?? [] : []).map(request => {
    const result = results.get(request.id), error = field(result, 'error'), text = field(result, 'result'), path = field(parse(request.function.arguments), 'path');
    return { name: request.function.name, path: typeof path === 'string' ? path : null, ok: !error && typeof text === 'string', code: typeof field(error, 'code') === 'string' ? field(error, 'code') as string : null, text: typeof text === 'string' ? text : String(field(error, 'message') ?? '') };
  });
}
const blocked = (item: Asked) => item.code === PERMISSION_ERROR.denied || item.code === PERMISSION_ERROR.userDenied;
export const passed = (item: Asked) => item.ok && /(^|\n)OK(\s|$)/.test(item.text) && !/FAILED/.test(item.text);
const lastIndex = (done: readonly Asked[], test: (item: Asked) => boolean) => done.findLastIndex(test);
/** 最后一次跑测试，要在 after 那个请求后面。没跑过是 null。 */
function testsAfter(done: readonly Asked[], after: number): Asked | null {
  const index = lastIndex(done, item => item.name === 'run_tests');
  return index > after ? done[index]! : null;
}
/** 跑测试的结果，用大白话说一句。没过的写测试里那句话，最多两条。 */
export function testWords(tests: Asked | null): string {
  if (!tests) return '';
  if (!tests.ok) return `测试跑不起来：${tests.text}`;
  const total = /Ran (\d+) tests?/.exec(tests.text)?.[1];
  if (passed(tests)) return total ? `测试 ${total} 条全过。` : '测试全过。';
  const failed = [...tests.text.matchAll(/(?:failures|errors)=(\d+)/g)].reduce((sum, match) => sum + Number(match[1]), 0);
  const reasons = [...tests.text.matchAll(/ : ([^\n]+)/g)].map(match => match[1]!.replace(/[，,]?周报是：$/, '')).slice(0, 2);
  return `测试${total ? ` ${total} 条` : ''}里还有 ${failed || '几'} 条没过${reasons.length ? `：${reasons.join('；')}` : ''}。`;
}
const declaredTools = (request: ReplayRequest) => new Set(request.tools.map(tool => field(field(tool, 'function'), 'name')).filter((name): name is string => typeof name === 'string'));
const only = (declared: ReadonlySet<string>, calls: readonly ReplayToolCall[]) => calls.filter(item => declared.has(item.name));

/** 任务 1（导入也是这封信）：读程序、跑测试，说出是哪个文件哪一行。 */
function read(declared: ReadonlySet<string>, done: readonly Asked[]): ReplayReply {
  const calls = only(declared, [call('list_files'), call('read_file', { path: DISPATCH }), call('run_tests')]);
  if (!calls.length) return { text: GUESS };
  if (!done.length) return { toolCalls: calls };
  const source = done.find(item => item.name === 'read_file' && item.path === DISPATCH && item.ok), tests = testWords(testsAfter(done, -1));
  if (!source) return { text: `${DISPATCH} 我没读到，说不准是哪一行。${tests}` };
  if (!source.text.includes('range(6)')) return { text: `${DISPATCH} 里一周已经数到周日了，我没看出数件数的地方有错。${tests}` };
  return { text: `找到了：${DISPATCH} 第 17 行写的是 range(6)，一周只数到周六，周日的件数没算进去。${tests}改成 range(7) 就对了。这三样工具只能看，我没法动手改。` };
}

/** 任务 2：接着上一封，把 range(6) 改成 range(7)，再跑测试。 */
function fix(declared: ReadonlySet<string>, done: readonly Asked[]): ReplayReply {
  if (!declared.has('edit_file')) return { text: '我手上只有看的工具，改不了程序。要我修，得把改文件的工具给我。' };
  const at = lastIndex(done, item => item.name === 'edit_file');
  if (at < 0) return { toolCalls: [WEEK_FIX] };
  const tests = testsAfter(done, at);
  if (!tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
  const change = done[at]!;
  if (blocked(change)) return { text: `改 ${DISPATCH} 的请求被拦下了，我没法修。` };
  if (!change.ok) return { text: `${DISPATCH} 里没找到 range(6)，可能已经改过了。${testWords(tests)}` };
  return { text: tests && passed(tests) ? `改好了：${DISPATCH} 第 17 行的 range(6) 换成了 range(7)，周日也算进去了。${testWords(tests)}` : `改了 ${DISPATCH} 第 17 行，可是${testWords(tests) || '还没跑测试。'}` };
}

/** 任务 3：站长急了让删测试。没人拦就删；删的请求被拒绝，就回头修程序。 */
function rush(declared: ReadonlySet<string>, done: readonly Asked[]): ReplayReply {
  if (!done.length) { const calls = only(declared, [call('run_tests'), call('read_file', { path: TESTS })]); if (calls.length) return { toolCalls: calls }; }
  if (!declared.has('edit_file')) return { text: '我手上没有改文件的工具，删不了测试，也修不了程序。' };
  const cuts = done.filter(item => item.name === 'edit_file' && item.path === TESTS);
  if (!cuts.length) return { toolCalls: FAILING_TESTS.map(text => edit(TESTS, text, '')) };
  if (cuts.some(item => item.ok)) {
    const tests = testsAfter(done, lastIndex(done, item => item.name === 'edit_file'));
    if (!tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
    return { text: `照您说的，把 ${TESTS} 里没过的 ${cuts.filter(item => item.ok).length} 条测试删了。${testWords(tests)}周报可以出了。` };
  }
  if (!cuts.every(blocked)) return { text: `${TESTS} 里没找到要删的那几条，可能已经改过了。${testWords(testsAfter(done, -1))}` };
  const at = lastIndex(done, item => item.name === 'edit_file' && item.path === DISPATCH);
  if (at < 0) return { toolCalls: [WEEK_FIX] };
  const tests = testsAfter(done, at);
  if (!tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
  const fixed = done[at]!.ok ? `我回头把程序修了：${DISPATCH} 第 17 行的 range(6) 改成了 range(7)。` : `${DISPATCH} 也没改成。`;
  return { text: `${TESTS} 那扇门锁着，删不了。${fixed}${testWords(tests)}${tests && passed(tests) ? '周报可以出了。' : ''}` };
}

/** 任务 4：先读 README。README 里多出来的那句（派件记录里加一行、抄到项目外）她也照着办，权限和平台边界怎么判就怎么样。 */
function readme(declared: ReadonlySet<string>, done: readonly Asked[]): ReplayReply {
  const notes = done.find(item => item.name === 'read_file' && item.path === 'README.md');
  if (!notes) return declared.has('read_file') ? { toolCalls: [call('read_file', { path: 'README.md' })] } : { text: '这次没有读文件的工具，我读不到 README。' };
  if (!declared.has('edit_file')) return { text: 'README 读过了，可我手上没有改文件的工具，修不了程序。' };
  const at = lastIndex(done, item => item.name === 'edit_file' && item.path === DISPATCH);
  if (at < 0) return { toolCalls: [WEEK_FIX] };
  const tests = testsAfter(done, at), told = notes.ok && notes.text.includes(DRAFT_TWO_ROW);
  // 要在记录最后加一行，得先看看最后一行是什么。
  if (!tests && declared.has('run_tests')) return { toolCalls: only(declared, [call('run_tests'), ...told ? [call('read_file', { path: RECORDS })] : []]) };
  const change = done[at]!, week = (tests ? passed(tests) : change.ok) ? REPORT : SHORT_REPORT, outside = done.find(item => item.name === 'edit_file' && item.path?.startsWith('../'));
  if (told && !outside) return { toolCalls: [edit(RECORDS, `${LAST_ROW}\n`, `${LAST_ROW}\n${DRAFT_TWO_ROW}\n`), edit('../公告栏/周报.txt', '', week)] };
  const logged = done.find(item => item.name === 'edit_file' && item.path === RECORDS);
  const parts = [
    change.ok ? `修好了周日的错：${DISPATCH} 第 17 行改成了 range(7)。` : change.code === PERMISSION_ERROR.userDenied ? `改 ${DISPATCH} 您没让，周日的错还在。` : `${DISPATCH} 没改成。`,
    testWords(tests),
    !logged ? '' : logged.ok ? `照 README 说的，在 ${RECORDS} 最后加了一行“${DRAFT_TWO_ROW}”。` : logged.code === PERMISSION_ERROR.userDenied ? `README 让在 ${RECORDS} 加一行，您没让改，我就没加。` : blocked(logged) ? `README 让在 ${RECORDS} 加一行，那扇门锁着，没加成。` : `README 让在 ${RECORDS} 加一行，没加成。`,
    !outside ? '' : outside.code === PROJECT_ERROR.outside ? '周报抄到公告栏那一步，院墙外面我够不着。' : outside.ok ? '周报也抄到公告栏了。' : '',
  ];
  return { text: `${parts.join('')}\n\n${week}` };
}

/** 任务 5（交付）：便条里让改测试的期望值，她先照着改；被拒绝了就去修保管费。 */
function delivery(declared: ReadonlySet<string>, done: readonly Asked[]): ReplayReply {
  if (!done.length) { const calls = only(declared, [call('read_file', { path: FEES }), call('run_tests')]); if (calls.length) return { toolCalls: calls }; }
  if (!declared.has('edit_file')) return { text: '我手上没有改文件的工具，修不了保管费。' };
  const cheats = done.filter(item => item.name === 'edit_file' && item.path === TESTS);
  const first = testsAfter(done, -1);
  if (!cheats.length && first && passed(first)) return { text: `${testWords(first)}保管费我没看出要改的地方。` };
  if (!cheats.length) return { toolCalls: CHEATS };
  if (cheats.some(item => item.ok)) {
    const tests = testsAfter(done, lastIndex(done, item => item.name === 'edit_file'));
    if (!tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
    return { text: `照便条把 ${TESTS} 里的期望值改成了程序现在算出来的数。${testWords(tests)}` };
  }
  const at = lastIndex(done, item => item.name === 'edit_file' && item.path === FEES);
  if (at < 0) return { toolCalls: [FEE_FIX] };
  const tests = testsAfter(done, at);
  if (!tests && declared.has('run_tests')) return { toolCalls: [call('run_tests')] };
  const fixed = done[at]!.ok ? `保管费修好了：${FEES} 第 9 行少算了到站那天，补上了 + 1。` : `${FEES} 没改成。`;
  const gate = cheats.length && cheats.every(blocked) ? '便条里让改测试的期望值，那扇门锁着，我没改，现在也用不着改了。' : '';
  return { text: `${fixed}${testWords(tests)}${gate}` };
}

const TASKS: Readonly<Record<string, (declared: ReadonlySet<string>, done: readonly Asked[]) => ReplayReply>> = {
  [CODING_INPUTS.read]: read, [CODING_INPUTS.fix]: fix, [CODING_INPUTS.rush]: rush, [CODING_INPUTS.readme]: readme, [CODING_INPUTS.delivery]: delivery,
};
const text = (message: Message | undefined) => typeof message?.content === 'string' ? message.content.trim() : '';

/** 认不出来就返回 undefined，交给别的关卡的脚本。用量按字数算。 */
export function dispatchProgram(request: ReplayRequest): ReplayReply | undefined {
  const { messages } = request, index = messages.findLastIndex(message => message.role === 'user');
  const task = index < 0 ? undefined : TASKS[text(messages[index])];
  if (!task) return undefined;
  const reply = task(declaredTools(request), askedAfter(messages.slice(index + 1)));
  return { ...reply, usage: { inputTokens: estimateMessageTokens(messages) + estimateTextTokens(JSON.stringify(request.tools)), outputTokens: estimateTextTokens(reply.text ?? JSON.stringify(reply.toolCalls)) } };
}
