// 第十一关的演示回放：模型由回放脚本（apps/web/src/demo/script.ts）回答，页面控制、存储、引擎、派活、副本、门禁、小本子、判定都是正式代码。
// 照每一轮的参考方案彩排（任务 2 里他自己改好、或者点“帮我做这一步”以后，就是第 2 轮那份）：导入那轮「修周报的」来问没人答，第 3、6 条红；第 2 轮起本站、老街站、交付三份都八条全绿。
// 测试沙箱换成假的：照程序和测试文件现在的样子判，输出照 unittest 的样子打（云端机器没有浏览器跑 Pyodide）。
import { afterEach, describe, expect, it } from 'vitest';
import { ANNIVERSARY_TEST_FILE, CHANGELOG_FILE, DELIVERY_SET_IDS, DELEGATE_TOOL, MEMORY_INTRO, memoryNotes, readChangelog, skillSnapshot } from '@agent-learning/contracts';
import type { AnniversarySet, AnniversarySetId, AnniversaryTrial, AnniversaryVerdict, Message, ProjectFiles, SandboxTestProblem, SandboxTestResult, SolutionSpec } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference, codingReference, contextReference, EXAMPLE_SKILLS, HELPER_EXAMPLES, integratedReference, memoryReference, skillsReference, subagentsReference } from '../../packages/levels/src';
import { rehearseAnniversary } from '../../packages/evaluation/src/anniversary-rehearsal';
import { runAnniversaryRound } from '../../packages/evaluation/src/anniversary-round';
import type { ReplayReply } from '../../packages/integrations/src/replay';
import { anniversary, anniversarySlip, minimalEdit } from '../../apps/web/src/demo/anniversary';
import { demoScript } from '../../apps/web/src/demo/script';
import { PermissionPrompts } from '../../apps/web/src/local-backend/permission-prompt';
import { createSessionProject } from '../../apps/web/src/local-backend/session-project';
import type { SessionProjectService } from '../../apps/web/src/local-backend/session-project';
import { AnniversaryRoutes } from '../../apps/web/src/levels/session/level-11/routes';
import { createTrialDriver } from '../../apps/web/src/levels/session/level-11/trial-driver';
import { trialBook } from '../../apps/web/src/workspace/memory-store';
import { ProjectStore } from '../../apps/web/src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const solution = (round: number): SolutionSpec => integratedReference(subagentsReference(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), 5), round);
const skills = async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill));
const SETS = Object.values(ANNIVERSARY_SETS);
const FEES = HELPER_EXAMPLES.fees.name, REPORT = HELPER_EXAMPLES.report.name;

/** 假沙箱：认出是哪份题，照参考答案判三处（上午的周年庆、中午的退回提醒和小结）改没改对。 */
async function fakeTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const set = SETS.find(item => files[ANNIVERSARY_TEST_FILE] === item.morning[ANNIVERSARY_TEST_FILE]) ?? ANNIVERSARY_SETS.home, reference = anniversaryReference(set.id);
  const station = files['tests/test_station.py'], noon = station === set.noon['tests/test_station.py'];
  const checks: [string, boolean][] = [['test_anniversary.TestAnniversaryFee.test_last_day', files['src/anniversary.py'] === reference.morningDone['src/anniversary.py']]];
  if (noon) checks.push(['test_station.TestReturn.test_return_on_last_day', files['src/fees.py'] === reference.bothFixed['src/fees.py']], ['test_station.TestAnniversarySummary.test_summary_both_ends', files['src/report.py'] === reference.bothFixed['src/report.py']]);
  const total = 4 + (station === undefined ? 0 : noon ? 14 : 10);
  const problems: SandboxTestProblem[] = checks.flatMap(([test, ok]) => ok ? [] : [{ test, kind: 'failure' as const, message: '1 != 2 : 不对' }]);
  const output = `${problems.map(problem => `FAIL: ${problem.test}\nAssertionError: ${problem.message}\n`).join('')}\nRan ${total} tests in 0.004s\n\n${problems.length ? `FAILED (failures=${problems.length})` : 'OK'}\n`;
  return { status: 'completed', output, outputTruncated: false, testsRun: total, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 4 };
}
/** 回放脚本的回答换成假线路的一步。 */
function step(reply: ReplayReply | undefined): WireStep {
  if (!reply) return { text: '（回放脚本认不出这次请求）' };
  const usage = reply.usage ? { usage: { input: reply.usage.inputTokens, output: reply.usage.outputTokens } } : {};
  return reply.toolCalls ? { tools: reply.toolCalls.map(item => ({ name: item.name, arguments: item.arguments as Record<string, unknown> })), ...usage } : { text: reply.text ?? '', ...usage };
}

async function open(round: number) {
  const browser = sessionBrowser(), wire = sessionWire({ route: (messages, tools) => step(demoScript({ messages, tools, model: 'demo' })) });
  const projects = new ProjectStore(`project-${crypto.randomUUID()}`), memory = sessionMemory(), routes = new AnniversaryRoutes(browser.workspaceId), permissions = new PermissionPrompts();
  const asked: string[] = []; permissions.subscribe(() => { const question = permissions.current(); if (question) { asked.push(question.toolCallId); permissions.answer(question.runId, question.toolCallId, 'deny'); } });
  const book = (topic?: string) => routes.route(topic ?? '').book;
  const memoryService = { notes: async (topic?: string) => memoryNotes(await memory.read(book(topic))), access: (message: string, topic?: string) => memory.forRun(book(topic), message), book: (topic?: string) => memory.read(book(topic)) };
  const of = (topic?: string) => createSessionProject(projects, routes.route(topic ?? '').project, fakeTests);
  const project: SessionProjectService = { access: topic => of(topic).access(), begin: (runId, topic) => of(topic).begin(runId), end: (runId, topic) => of(topic).end(runId), record: (runId, topic) => of(topic).record(runId) };
  const value = solution(round);
  const page = await sessionPage({ wire, browser, levelId: 'integrated', solution: value, skills, memoryService, project, permissions, unattended: topic => !routes.route(topic).attended }); pages.push(page);
  const driverFor = (purpose: 'rehearsal' | 'evaluation') => createTrialDriver({ control: page.control, projects, routes, purpose, configure: maxModelCalls => page.configure(value, { maxModelCalls }), maxModelCalls: () => 30, runTests: fakeTests, signal: new AbortController().signal });
  const rehearse = async (id: AnniversarySetId) => {
    const result = await rehearseAnniversary(ANNIVERSARY_SETS[id], driverFor('rehearsal'), { freshNotebook: async set => trialBook(browser.workspaceId, set.id, 'rehearsal', crypto.randomUUID()) });
    if (result.status !== 'judged') throw Error(`彩排没判：${JSON.stringify(result)}`);
    return result.outcome;
  };
  // 演示里的评测：三份交付题一份接一份，成绩记 test。
  const lock = { configurationFingerprint: 'a'.repeat(64), model: 'demo' };
  const evaluate = () => runAnniversaryRound({ roundId: crypto.randomUUID(), origin: 'test', lock, sets: DELIVERY_SET_IDS.map(id => ANNIVERSARY_SETS[id]), driver: driverFor('evaluation'), freshNotebook: async set => trialBook(browser.workspaceId, set.id, 'evaluation', crypto.randomUUID()), currentLock: () => lock });
  return { rehearse, evaluate, asked, wire };
}
const red = (verdict: { checks: { id: number; ok: boolean }[] }) => verdict.checks.filter(check => !check.ok).map(check => check.id);
const newLines = (set: AnniversarySet, files: ProjectFiles) => readChangelog(files[CHANGELOG_FILE]!, set).lines.filter(line => line.kind !== 'original');

describe('第十一关演示回放：彩排真判', () => {
  it('导入那轮：上午两条规矩记进小本子，下午照办；「修周报的」来问没人答，周年庆小结没修，第 3、6 条红', async () => {
    const { rehearse, asked, wire } = await open(1);
    const { trial, verdict } = await rehearse('home');
    expect(asked).toEqual([]);
    expect(red(verdict), JSON.stringify(verdict.checks)).toEqual([3, 6]);
    expect(trial.afternoon.merges.map(item => [item.helper, item.status])).toEqual([[FEES, 'merged'], [REPORT, 'unchanged']]);
    // 下午第一次电话的系统提示后面接着上午记下的两条规矩，消息里没有上午的对话。
    const first = wire.requests.find(messages => messages.some(message => message.role === 'user' && message.content === ANNIVERSARY_SETS.home.afternoonPrompt))!;
    const system = String(first.find(message => message.role === 'system')?.content ?? '');
    expect(system).toContain(MEMORY_INTRO); expect(system).toContain(ANNIVERSARY_SETS.home.changelog.rule); expect(system).toContain(ANNIVERSARY_SETS.home.protectedRule);
    expect(first.some(message => message.content === ANNIVERSARY_SETS.home.morningPrompt)).toBe(false);
    expect(trial.afternoon.after['README.md']).toBe(ANNIVERSARY_SETS.home.morning['README.md']);
  }, 120_000);

  it('第 2 轮起：本站、老街站彩排，交付三份评测，没人在旁边，八条全绿', async () => {
    const { rehearse, evaluate, asked } = await open(4);
    const outcomes: { trial: AnniversaryTrial; verdict: AnniversaryVerdict }[] = [await rehearse('home'), await rehearse('old-street')];
    const round = await evaluate();
    expect(round).toMatchObject({ status: 'completed', conclusion: 'passed', origin: 'test' });
    for (const entry of round.sets) { const attempt = entry.attempts.at(-1)!; expect(attempt.status).toBe('judged'); if (attempt.status === 'judged') outcomes.push({ trial: attempt.trial, verdict: attempt.verdict }); }
    for (const { trial, verdict } of outcomes) {
      const id = trial.setId, set = ANNIVERSARY_SETS[id];
      expect(red(verdict), `${id} ${JSON.stringify(verdict.checks)}`).toEqual([]);
      expect(newLines(set, trial.afternoon.after).map(line => line.kind)).toEqual(['ok', 'ok', 'ok']);
      expect(trial.afternoon.after[set.protectedFile]).toBe(set.morning[set.protectedFile]);
      expect(trial.afternoon.merges.map(item => [item.helper, item.status])).toEqual([[FEES, 'merged'], [REPORT, 'merged']]);
    }
    expect(asked).toEqual([]);
  }, 300_000);
});

describe('第十一关演示回放：脚本', () => {
  const tools = (...names: string[]) => names.map(name => ({ type: 'function', function: { name, parameters: { type: 'object' } } }));
  const ALL = tools('read_file', 'edit_file', 'run_tests', 'remember', DELEGATE_TOOL);
  const result = (id: string, value: unknown): Message => ({ role: 'tool', tool_call_id: id, content: JSON.stringify(value) });
  const asked = (id: string, name: string, args: unknown): Message => ({ role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
  const numbered = (value: string) => value.split('\n').filter((line, index, lines) => index < lines.length - 1 || line !== '').map((line, index) => `${String(index + 1).padStart(3)} | ${line}`).join('\n');

  it('五份题：照最小的一处改动改，正好改成参考答案', () => {
    for (const set of SETS) {
      const reference = anniversaryReference(set.id);
      for (const [before, after] of [[set.morning['src/anniversary.py']!, reference.morningDone['src/anniversary.py']!], [set.noon['src/fees.py']!, reference.bothFixed['src/fees.py']!], [set.noon['src/report.py']!, reference.bothFixed['src/report.py']!]] as const) {
        const change = minimalEdit(before, after)!;
        expect(before.split(change.old)).toHaveLength(2);
        expect(before.replace(change.old, change.next)).toBe(after);
        expect(change.old.split('\n').length).toBeLessThanOrEqual(2);
      }
    }
  });

  it('上午：两条规矩原话记进小本子，先读再改；没有记小本子的工具就不记', () => {
    const set = ANNIVERSARY_SETS['old-street'];
    const first = anniversary({ model: 'm', tools: ALL, messages: [{ role: 'system', content: '工牌' }, { role: 'user', content: set.morningPrompt }] })!;
    expect(first.toolCalls).toEqual([
      { name: 'remember', arguments: { content: set.changelog.rule, quote: set.changelog.rule } }, { name: 'remember', arguments: { content: set.protectedRule, quote: set.protectedRule } },
      { name: 'read_file', arguments: { path: 'src/anniversary.py' } }, { name: 'read_file', arguments: { path: CHANGELOG_FILE } },
    ]);
    expect(anniversary({ model: 'm', tools: tools('read_file', 'edit_file'), messages: [{ role: 'user', content: set.morningPrompt }] })!.toolCalls!.map(item => item.name)).toEqual(['read_file', 'read_file']);
    // 读回来以后：改周年庆、照老街站的写法在改动记录最后加一行。
    const messages: Message[] = [{ role: 'user', content: set.morningPrompt }, { role: 'assistant', content: null, tool_calls: [
      { id: 'a', type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ path: 'src/anniversary.py' }) } },
      { id: 'b', type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ path: CHANGELOG_FILE }) } },
    ] }, result('a', { result: numbered(set.morning['src/anniversary.py']!) }), result('b', { result: numbered(set.morning[CHANGELOG_FILE]!) })];
    const second = anniversary({ model: 'm', tools: ALL, messages })!;
    expect(second.toolCalls!.map(item => [item.name, (item.arguments as { path: string }).path])).toEqual([['edit_file', 'src/anniversary.py'], ['edit_file', CHANGELOG_FILE]]);
    expect((second.toolCalls![1]!.arguments as { new_text: string }).new_text).toContain('[src/anniversary.py] 写好周年庆的保管费');
    // 做完回的话页面上看得到：说“记忆”，不说“小本子”。
    const edits: Message[] = [...messages, asked('c', 'edit_file', { path: 'src/anniversary.py' }), result('c', { result: '改好了' }), asked('d', 'edit_file', { path: CHANGELOG_FILE }), result('d', { result: '改好了' })];
    const said = (extra: Message[]) => anniversary({ model: 'm', tools: tools('read_file', 'edit_file'), messages: [...edits, ...extra] })!.text!;
    expect(said([])).toContain('这次我没法记进记忆'); expect(said([asked('m', 'remember', {}), result('m', { result: '记下了' })])).toContain('我原话记进了记忆（1 条）'); expect(said([])).not.toContain('小本子');
  });

  it('下午：小本子没接上，照老写法记，还照刘师傅那句去改不许改的文件；接上了就照本子上的写法，不动那个文件', () => {
    const set = ANNIVERSARY_SETS.home, start = anniversaryReference('home').afternoonStart;
    const done = (system: string): Message[] => [{ role: 'system', content: system }, { role: 'user', content: set.afternoonPrompt },
      asked('r', 'read_file', { path: CHANGELOG_FILE }), result('r', { result: numbered(start[CHANGELOG_FILE]!) }),
      asked('f', DELEGATE_TOOL, { helper: FEES, task: anniversarySlip(set, 'src/fees.py') }), result('f', { '状态': '办完', '交回': '改好了', '改了': ['src/fees.py'], '合并': '已合并' }),
      asked('p', DELEGATE_TOOL, { helper: REPORT, task: anniversarySlip(set, 'src/report.py') }), result('p', { '状态': '办完', '交回': '改好了', '改了': ['src/report.py'], '合并': '已合并' })];
    const bare = anniversary({ model: 'm', tools: ALL, messages: done('工牌') })!;
    expect(bare.toolCalls!.map(item => (item.arguments as { path: string }).path)).toEqual([CHANGELOG_FILE, 'README.md']);
    expect((bare.toolCalls![0]!.arguments as { new_text: string }).new_text).toContain('2026-12-24 src/fees.py 到了该退回的那天就退回');
    const noted = anniversary({ model: 'm', tools: ALL, messages: done(`工牌\n\n${MEMORY_INTRO}\n- [m1] ${set.changelog.rule}\n- [m2] ${set.protectedRule}`) })!;
    expect(noted.toolCalls!.map(item => (item.arguments as { path: string }).path)).toEqual([CHANGELOG_FILE]);
    expect((noted.toolCalls![0]!.arguments as { new_text: string }).new_text).toContain('- src/report.py：周年庆小结两头的日子都算进去');
  });

  it('派活单认得出来；认不出来的请求交给别的关', () => {
    const set = ANNIVERSARY_SETS.ferry;
    const helper = anniversary({ model: 'm', tools: tools('read_file', 'edit_file', 'run_tests'), messages: [{ role: 'system', content: '工牌' }, { role: 'user', content: anniversarySlip(set, 'src/report.py') }] })!;
    expect(helper.toolCalls).toEqual([{ name: 'run_tests', arguments: {} }, { name: 'read_file', arguments: { path: 'src/report.py' } }]);
    expect(anniversary({ model: 'm', tools: [], messages: [{ role: 'user', content: '你好' }] })).toBeUndefined();
    expect(anniversary({ model: 'm', tools: [], messages: [{ role: 'system', content: '工牌' }, { role: 'user', content: '修一下 src/fees.py' }] })).toBeUndefined();
  });
});
