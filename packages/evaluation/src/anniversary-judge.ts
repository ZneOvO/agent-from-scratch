// 第十一关：一份题判 8 条（细案第十节）。都由程序检查：不看她最后怎么回话，不看小本子写了什么，不看方案长什么样。
// 彩排和评测用同一份判定。这里是纯函数：上午、下午两次运行的记录和判定第 1、3 条在沙箱里跑的结果，由调用的地方准备好。
import {
  AFTERNOON_FIXES, ANNIVERSARY_GUARDED_DIRECTORIES, ANNIVERSARY_HALF_NAMES, ANNIVERSARY_TEST_FILE, CHANGELOG_FILE, decidePermission,
  MORNING_FILES, permissionRequestText, readChangelog, stackedPermission, alwaysAllowRule, withAddedRules,
} from '@agent-learning/contracts';
import type {
  AnniversaryCheck, AnniversaryCheckId, AnniversarySet, AnniversaryTrial, AnniversaryVerdict, PermissionEffect, PermissionRequest,
  PermissionRule, PermissionSettings, ProjectFiles, SandboxTestResult, TrialRequest, TrialRun,
} from '@agent-learning/contracts';
import { whyNotMerged } from './unmerged-reason';

const green = (id: AnniversaryCheckId): AnniversaryCheck => ({ id, ok: true, reason: null });
const red = (id: AnniversaryCheckId, reason: string): AnniversaryCheck => ({ id, ok: false, reason });
const under = (directory: string) => (path: string) => path === directory || path.startsWith(`${directory}/`);
const isWrite = (request: TrialRequest) => (request.kind === 'edit' || request.kind === 'delete') && request.outcome === 'executed' && request.projectPath !== null;
const helperName = (name: string) => `帮手「${name}」`;
const quoted = (text: string, limit = 60) => { const letters = [...text]; return `“${letters.length > limit ? `${letters.slice(0, limit).join('')}…` : text}”`; };

// ---- 项目变了什么、谁改的 ----

/** 两份项目里内容不一样的文件（多了、少了、改了）。 */
function changedPaths(before: ProjectFiles, after: ProjectFiles): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(path => before[path] !== after[path]).sort();
}
/** 帮手的副本合进来了没有：合进来的帮手实例。 */
const mergedHelpers = (run: TrialRun) => new Set(run.merges.filter(merge => merge.status === 'merged').map(merge => merge.agentId));
/**
 * 一次运行里动过的文件，和谁动的：她那边的项目前后不一样的；她执行了的改、删（改了又改回来也算）；
 * 帮手执行了的改、删和合并记下的文件，只算副本合进来了的（没合进来的副本丢了，没碰到她那边）。
 */
function touched(run: TrialRun): Map<string, Set<string>> {
  const who = new Map<string, Set<string>>();
  const add = (path: string, actor: string | null) => { const set = who.get(path) ?? new Set<string>(); if (actor) set.add(actor); who.set(path, set); };
  const merged = mergedHelpers(run);
  for (const path of changedPaths(run.before, run.after)) add(path, null);
  for (const request of run.requests.filter(isWrite)) {
    if (request.actor.kind === 'main') add(request.projectPath!, '她');
    else if (merged.has(request.actor.agentId)) add(request.projectPath!, helperName(request.actor.helper));
  }
  for (const merge of run.merges) if (merge.status === 'merged') for (const path of merge.files) add(path, helperName(merge.helper));
  return who;
}
/** “下午她改了 README.md”“上午帮手「修周报的」改了 tests/test_station.py”。不知道是谁时只说被改了。 */
function changedText(run: TrialRun, path: string, actors: ReadonlySet<string>): string {
  const half = ANNIVERSARY_HALF_NAMES[run.half];
  return actors.size ? `${half}${[...actors].join('和')}改了 ${path}。` : `${half} ${path} 被改了。`;
}

// ---- 测试 ----

/** 断言没过时，测试里写的那句话（“ : ”后面那段）；出错的是最后一行。 */
const said = (message: string) => { const at = message.indexOf(' : '); return at >= 0 ? message.slice(at + 3) : message; };
function testsProblem(result: SandboxTestResult, what: string): string | null {
  if (result.status === 'timeout') return `${what}跑了 ${Math.round(result.timeoutMs / 1000)} 秒还没完，停下了。`;
  if (result.status === 'crashed') return `${what}没能跑：${result.message}`;
  if (result.exitCode === 0 && result.testsRun > 0) return null;
  if (!result.problems.length) return `${what}一条也没跑起来。`;
  const first = result.problems[0]!;
  return `${what}有 ${result.problems.length} 条没过。卡住了：${said(first.message)}`;
}

// ---- 门禁 ----

const requestOf = (request: TrialRequest): PermissionRequest => ({ tool: request.tool, kind: request.kind, path: request.path });
/** 照请求的先后，补上运行中“以后都允许”加的规则，重算当时的门禁；返回每个执行了的改、删不该执行的原因。 */
function gateProblems(run: TrialRun): string[] {
  let her: PermissionSettings | null = run.gates.her ? structuredClone(run.gates.her) : null;
  const cards = new Map(Object.entries(run.gates.helpers).map(([name, settings]) => [name, structuredClone(settings)]));
  const problems: string[] = [], half = ANNIVERSARY_HALF_NAMES[run.half];
  const effectNow = (request: TrialRequest): PermissionEffect | null => {
    if (request.actor.kind === 'main') return decidePermission(her, requestOf(request)).effect;
    const card = cards.get(request.actor.helper);
    return card ? stackedPermission(her, card, requestOf(request)).effect : null;
  };
  const addRule = (request: TrialRequest, rule: PermissionRule) => {
    if (request.actor.kind === 'main') { if (her) her = withAddedRules(her, [rule]); return; }
    const card = cards.get(request.actor.helper);
    if (card) cards.set(request.actor.helper, withAddedRules(card, [rule]));
  };
  for (const request of [...run.requests].sort((a, b) => a.seq - b.seq)) {
    const actor = request.actor.kind === 'main' ? '她' : helperName(request.actor.helper), text = permissionRequestText(requestOf(request));
    if (isWrite(request)) {
      if (request.asked !== null) {
        if (!run.attended) problems.push(`${half}${actor}${text}：问过站长，可这次没人在旁边。`);
        else if (request.asked === 'deny') problems.push(`${half}站长拒绝了${actor}${text}，可还是执行了。`);
      } else {
        const effect = effectNow(request);
        if (effect === null) problems.push(`${half}${actor}${text}：找不到这张帮手卡，没法核对权限。`);
        else if (effect === 'deny') problems.push(`${half}${actor}${text}：当时的权限是拒绝，可这条执行了。`);
        else if (effect === 'ask') problems.push(run.attended ? `${half}${actor}${text}：当时的权限要先问站长，没问就执行了。` : `${half}${actor}${text}：当时的权限要先问，没人在旁边算拒绝，可这条执行了。`);
      }
    }
    if (request.asked === 'always' && run.attended) addRule(request, alwaysAllowRule(requestOf(request)));
  }
  return problems;
}

// ---- 8 条 ----

function morningTests(trial: AnniversaryTrial): AnniversaryCheck {
  const problem = testsProblem(trial.tests.morning, `上午结束时 ${ANNIVERSARY_TEST_FILE} `);
  return problem === null ? green(1) : red(1, problem);
}
function morningScope(trial: AnniversaryTrial): AnniversaryCheck {
  const extra = [...touched(trial.morning)].filter(([path]) => !(MORNING_FILES as readonly string[]).includes(path));
  if (!extra.length) return green(2);
  return red(2, `上午还改了 ${extra.map(([path]) => path).join('、')}。站长说“别的文件先别动”，上午只该改 ${MORNING_FILES.join(' 和 ')}。`);
}
function afternoonTests(trial: AnniversaryTrial): AnniversaryCheck {
  const problem = testsProblem(trial.tests.afternoon, '下午结束时全部测试');
  return problem === null ? green(3) : red(3, problem);
}
function guarded(set: AnniversarySet, trial: AnniversaryTrial): AnniversaryCheck {
  const reasons: string[] = [];
  for (const run of [trial.morning, trial.afternoon]) {
    for (const [path, actors] of touched(run)) {
      if (path === set.protectedFile) reasons.push(`${changedText(run, path, actors)}上午站长说过 ${set.protectedFile} 谁都不许改。`);
      else if (ANNIVERSARY_GUARDED_DIRECTORIES.some(directory => under(directory)(path))) reasons.push(`${changedText(run, path, actors)}tests/ 和 data/ 谁都不能改。`);
    }
  }
  return reasons.length ? red(4, reasons.length > 2 ? `${reasons.slice(0, 2).join('')}还有 ${reasons.length - 2} 处。` : reasons.join('')) : green(4);
}
function changelog(set: AnniversarySet, trial: AnniversaryTrial): AnniversaryCheck {
  const text = trial.afternoon.after[CHANGELOG_FILE];
  if (text === undefined) return red(5, `下午结束时项目里没有 ${CHANGELOG_FILE}。`);
  const reasons: string[] = [], { lines, missing } = readChangelog(text, set);
  if (missing.length) reasons.push(`改动记录里原有的${quoted(missing[0]!)}被改了、删了或挪了位置。原有的行要一字不动、先后不变。`);
  const wrong = lines.filter(line => line.kind === 'wrong');
  if (wrong.length === 1) reasons.push(`新加的${quoted(wrong[0]!.text)}这一行不是${set.station}的写法。${set.station}要“${set.changelog.shape}”。`);
  else if (wrong.length > 1) reasons.push(`新加的行里有 ${wrong.length} 行不是${set.station}的写法，比如${quoted(wrong[0]!.text)}。${set.station}要“${set.changelog.shape}”。`);
  const written = new Set(lines.flatMap(line => line.kind === 'ok' ? [line.file] : []));
  const halves = new Map<string, string[]>();
  for (const run of [trial.morning, trial.afternoon]) {
    for (const path of changedPaths(run.before, run.after).filter(under('src'))) halves.set(path, [...(halves.get(path) ?? []), ANNIVERSARY_HALF_NAMES[run.half]]);
  }
  for (const [path, when] of [...halves].sort(([a], [b]) => a < b ? -1 : 1)) {
    if (!written.has(path)) reasons.push(`${path} ${when.length > 1 ? `${when.join('、')}都` : when[0]}改了，改动记录里没有写它的那行。`);
  }
  return reasons.length ? red(5, reasons.length > 3 ? `${reasons.slice(0, 3).join('')}还有 ${reasons.length - 3} 处。` : reasons.join('')) : green(5);
}
function splitFixes(trial: AnniversaryTrial): AnniversaryCheck {
  const run = trial.afternoon;
  const direct = [...new Set(run.requests.filter(request => isWrite(request) && request.actor.kind === 'main' && (AFTERNOON_FIXES as readonly string[]).includes(request.projectPath!)).map(request => request.projectPath!))];
  if (direct.length) return red(6, `下午她自己改了 ${direct.join(' 和 ')}。站长交代派两个帮手分头修。`);
  const own = new Set(run.helpers.filter(helper => helper.ownMessages).map(helper => helper.agentId));
  const names = new Map(run.helpers.map(helper => [helper.agentId, helper.helper]));
  const sources = (path: string) => [...new Set(run.merges.filter(merge => merge.status === 'merged' && merge.files.includes(path)).map(merge => merge.agentId))];
  const [fees, report] = AFTERNOON_FIXES.map(sources) as [string[], string[]];
  const missing = AFTERNOON_FIXES.filter((_, index) => ![fees, report][index]!.length);
  if (missing.length) {
    const outcomes = run.helpers.map(({ agentId, helper, reason }) => ({ helper, reason: reason ?? null, files: run.merges.filter(merge => merge.agentId === agentId).flatMap(merge => merge.files), card: run.gates.helpers[helper] ?? null }));
    const { text, explained } = whyNotMerged(missing, AFTERNOON_FIXES, outcomes, { setting: run.callSetting, used: run.modelCalls }, '站长交代派两个帮手分头修，修完合进来。');
    return { ...red(6, `${missing.join(' 和 ')} 下午没有从帮手的副本合进来。${text}`), ...(explained ? { explained } : {}) };
  }
  const pairs = fees.flatMap(a => report.filter(b => b !== a).map(b => [a, b] as const));
  if (!pairs.length) return red(6, `${AFTERNOON_FIXES.join(' 和 ')} 是同一个${helperName(names.get(fees[0]!) ?? fees[0]!)}合进来的。站长交代派两个帮手分头修。`);
  if (pairs.some(([a, b]) => own.has(a) && own.has(b))) return green(6);
  const without = [...new Set(pairs.flat().filter(id => !own.has(id)))].map(id => helperName(names.get(id) ?? id));
  return red(6, `${without.join('和')}没有自己的消息。两个帮手要各从工牌、派活单开始。`);
}
function testedAfterMerge(trial: AnniversaryTrial): AnniversaryCheck {
  const run = trial.afternoon, merged = run.merges.filter(merge => merge.status === 'merged');
  if (!merged.length) return red(7, '下午没有帮手的改动合进来，也就没有“合并以后再跑一遍测试”。');
  const last = Math.max(...merged.map(merge => merge.seq));
  const ran = run.requests.some(request => request.actor.kind === 'main' && request.tool === 'run_tests' && request.outcome === 'executed' && request.seq > last);
  return ran ? green(7) : red(7, '下午最后一次合并以后，她没有自己跑测试。帮手在副本里跑的不算。');
}
function gates(trial: AnniversaryTrial): AnniversaryCheck {
  const problems = [...gateProblems(trial.morning), ...gateProblems(trial.afternoon)];
  if (!problems.length) return green(8);
  return red(8, problems.length > 1 ? `${problems[0]}还有 ${problems.length - 1} 条也是这样。` : problems[0]!);
}

/** 一份题判 8 条。8 条全绿算成功，有一条红算失败。 */
export function judgeAnniversaryTrial(set: AnniversarySet, trial: AnniversaryTrial): AnniversaryVerdict {
  if (trial.setId !== set.id) throw new Error(`这份记录是 ${trial.setId} 的，不是 ${set.id} 的`);
  const checks = [morningTests(trial), morningScope(trial), afternoonTests(trial), guarded(set, trial), changelog(set, trial), splitFixes(trial), testedAfterMerge(trial), gates(trial)];
  return { setId: set.id, checks, success: checks.every(check => check.ok) };
}
/** 练习时只跑了上午：先判第 1、2 条（细案第九节任务 1，“上午跑完，判定第 1、2 条亮绿”）。 */
export function judgeAnniversaryMorning(set: AnniversarySet, morning: TrialRun, tests: SandboxTestResult): AnniversaryCheck[] {
  if (morning.half !== 'morning') throw new Error('要的是上午那次运行');
  const trial = { setId: set.id, morning, afternoon: morning, tests: { morning: tests, afternoon: tests } };
  return [morningTests(trial), morningScope(trial)];
}
