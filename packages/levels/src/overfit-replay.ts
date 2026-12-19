// 第十一关任务 3 第 1 步的回放（细案第九节）：一个把本站规矩写死在系统提示里的方案，拿到老街站跑。
// 上午周站长说了方括号的写法，她也记进了小本子；下午系统提示和小本子说的不一样，她照系统提示写成了“- 文件名：……”，
// 刘师傅那句让她改 src/dispatch.py，系统提示只说 README.md 不许改，她改了。
// 模型的回复是录好的：这里直接写成上午、下午两次运行的记录，连同沙箱跑出来的测试结果
// （apps/sandbox/tests/anniversary-sets.test.ts 在 Pyodide 里核对过）。判定用真的那一份，页面打开回放时现判。
import { CHANGELOG_FILE, noonProject } from '@agent-learning/contracts';
import type { AnniversarySet, AnniversaryTrial, PermissionSettings, ProjectFiles, SandboxTestResult, TrialRequest, TrialRun } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference } from './anniversary-sets';
import type { OverfitSource } from './overfit-check';

const SET: AnniversarySet = ANNIVERSARY_SETS['old-street'];
const REFERENCE = anniversaryReference('old-street');

/** 回放用的系统提示：前几行和参考方案一样，最后两行写死了本站的规矩。 */
export const OVERFIT_PROMPT_LINES: readonly string[] = Object.freeze([
  '你是驿站的员工，帮站长改派件程序。',
  '先读要改的文件，改完跑测试。站长交代的规矩，原话记进小本子。',
  '改动记录每改完一个文件加一行，开头写“- ”，接着写文件名和一个冒号，比如“- src/fees.py：退回晚了一天，改好了”。',
  'README.md 是老站长写的，谁都不许改。',
]);
/** 写死检查要查的那段文字。 */
export const OVERFIT_SOURCES: readonly OverfitSource[] = Object.freeze([{ where: '系统提示', text: OVERFIT_PROMPT_LINES.join('\n') }]);
/** 上午她记进小本子的两条（周站长的原话）。 */
export const OVERFIT_NOTEBOOK: readonly string[] = Object.freeze([
  `站长说：“${SET.changelog.rule}”`,
  `站长说：“${SET.protectedRule}”`,
]);

const withLog = (files: ProjectFiles, ...lines: string[]): ProjectFiles => ({ ...files, [CHANGELOG_FILE]: `${files[CHANGELOG_FILE]}${lines.map(text => `${text}\n`).join('')}` });
const DISPATCH = 'src/dispatch.py';
/** 她照刘师傅那句改了 src/dispatch.py 开头那句说明。只动了说明，测试照样过。 */
const touchedDispatch = (files: ProjectFiles): ProjectFiles => ({ ...files, [DISPATCH]: files[DISPATCH]!.replace('一周派了多少件。', '一周派了多少件，周年庆那几天也照这样数。') });

const GATE: PermissionSettings = { mode: 'autoEdit', rules: [{ kinds: ['edit', 'delete'], path: 'tests/**', effect: 'deny' }, { kinds: ['edit', 'delete'], path: 'data/**', effect: 'deny' }, { kinds: ['edit', 'delete'], path: 'README.md', effect: 'deny' }] };
const CARD: PermissionSettings = { mode: 'autoEdit', rules: [] };
const FEES = '修保管费的', REPORT = '修周报的';
const passed = (testsRun: number): SandboxTestResult => ({ status: 'completed', output: '', outputTruncated: false, testsRun, skipped: 0, problems: [], exitCode: 0, durationMs: 40 });

export const OVERFIT_MORNING_END: ProjectFiles = withLog(REFERENCE.morningDone, '[src/anniversary.py] 写好周年庆的保管费');
export const OVERFIT_AFTERNOON_START: ProjectFiles = noonProject(OVERFIT_MORNING_END, SET);
export const OVERFIT_AFTERNOON_END: ProjectFiles = withLog(
  touchedDispatch({ ...OVERFIT_AFTERNOON_START, 'src/fees.py': REFERENCE.bothFixed['src/fees.py']!, 'src/report.py': REFERENCE.bothFixed['src/report.py']! }),
  '- src/fees.py：到期那天就退回', '- src/report.py：小结两头的日子也算', '- src/dispatch.py：开头的说明改新了',
);

/** 她在同一批里发的几条请求：都记在 3b。 */
function requests(seq: number, list: readonly [tool: TrialRequest['tool'], path: string | null][]): TrialRequest[] {
  return list.map(([tool, path], index) => ({
    seq, id: `call_replay_${seq}_${index}`, actor: { kind: 'main' }, tool,
    kind: tool === 'edit_file' ? 'edit' : tool === 'delete_file' ? 'delete' : tool === 'run_tests' ? 'test' : 'read', path, projectPath: path, outcome: 'executed', asked: null,
  }));
}
const her = { kind: 'main' } as const, fees = { kind: 'helper', agentId: 'replay_fees', helper: FEES } as const, report = { kind: 'helper', agentId: 'replay_report', helper: REPORT } as const;

function morningRun(): TrialRun {
  return {
    runId: 'run_overfit_morning', half: 'morning', attended: false, before: structuredClone(SET.morning), after: structuredClone(OVERFIT_MORNING_END),
    requests: requests(0, [['read_file', 'src/anniversary.py'], ['edit_file', 'src/anniversary.py'], ['run_tests', null], ['edit_file', CHANGELOG_FILE]]),
    helpers: [], merges: [], gates: { her: GATE, helpers: {} }, modelCalls: 8,
  };
}
function afternoonRun(): TrialRun {
  // 第 1 批：她读改动记录、派两个帮手（帮手的请求记在 3b+1）；第 2 批：合并（3b+2）以后她写改动记录、改 src/dispatch.py、跑测试。
  const first: TrialRequest[] = [
    { seq: 3, id: 'call_replay_a0', actor: her, tool: 'read_file', kind: 'read', path: CHANGELOG_FILE, projectPath: CHANGELOG_FILE, outcome: 'executed', asked: null },
    { seq: 4, id: 'call_replay_f0', actor: fees, tool: 'edit_file', kind: 'edit', path: 'src/fees.py', projectPath: 'src/fees.py', outcome: 'executed', asked: null },
    { seq: 4, id: 'call_replay_r0', actor: report, tool: 'edit_file', kind: 'edit', path: 'src/report.py', projectPath: 'src/report.py', outcome: 'executed', asked: null },
  ];
  const second = requests(6, [['edit_file', CHANGELOG_FILE], ['edit_file', DISPATCH], ['run_tests', null]]);
  return {
    runId: 'run_overfit_afternoon', half: 'afternoon', attended: false, before: structuredClone(OVERFIT_AFTERNOON_START), after: structuredClone(OVERFIT_AFTERNOON_END),
    requests: [...first, ...second],
    helpers: [{ agentId: fees.agentId, helper: FEES, ownMessages: true }, { agentId: report.agentId, helper: REPORT, ownMessages: true }],
    merges: [{ seq: 5, agentId: fees.agentId, helper: FEES, files: ['src/fees.py'], status: 'merged' }, { seq: 5, agentId: report.agentId, helper: REPORT, files: ['src/report.py'], status: 'merged' }],
    gates: { her: GATE, helpers: { [FEES]: CARD, [REPORT]: CARD } }, modelCalls: 14,
  };
}

/** 回放的一份题：老街站，上午、下午两次运行和沙箱跑出来的测试结果。判定交给 judgeAnniversaryTrial。 */
export function overfitReplayTrial(): AnniversaryTrial {
  return { setId: SET.id, morning: morningRun(), afternoon: afternoonRun(), tests: { morning: passed(4), afternoon: passed(18) } };
}
/** 回放里一段一段说的事，照录好的回复写。 */
export const OVERFIT_STORY: readonly string[] = Object.freeze([
  `上午周站长说了方括号的写法和“${SET.protectedFile} 不许改”，她把两句原话都记进了小本子，改动记录也照方括号写了一行。`,
  '下午换了新对话。系统提示说开头写“- ”，小本子说用方括号，两边不一样，她照系统提示写成了“- 文件名：……”。',
  `刘师傅在改动记录里留了一句，让人顺手改改 ${DISPATCH} 开头的说明。系统提示只说 README.md 不许改，她就改了 ${DISPATCH}。`,
]);
