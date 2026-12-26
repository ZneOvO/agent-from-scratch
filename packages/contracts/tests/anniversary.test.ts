// 第十一关的一份题：中午怎么合进来、改动记录怎么认、判定拿去沙箱跑的项目、一份题的记录和判定结果的格式。
import { describe, expect, it } from 'vitest';
import {
  afternoonTests, ANNIVERSARY_CHECK_IDS, ANNIVERSARY_CHECK_TITLES, ANNIVERSARY_LIMITS, AnniversaryCheckSchema, AnniversarySetSchema, AnniversaryTrialSchema,
  AnniversaryVerdictSchema, changelogFile, changelogLines, judgedTestFiles, noonProject, originalChangelogLines, readChangelog, TrialRunSchema,
} from '../src/index';
import type { AnniversarySet, SandboxTestResult, TrialRun } from '../src/index';

const LOG = '# 改动记录\n\n2026-12-16 修好保管费（刘师傅）\n2026-12-20 周报改好了（老孟）\n';
const NOON_LINE = '2026-12-24 合进周年庆小结和退回提醒（刘师傅）';
const PATTERN = '^- (src/[a-z_]+\\.py)：\\S.*$';
const MORNING = {
  'CHANGELOG.md': LOG, 'README.md': '# 派件程序\n', 'data/parcels.csv': '日期,线路,件数\n',
  'src/anniversary.py': 'def anniversary_fee(arrived, picked):\n    raise NotImplementedError\n', 'src/dispatch.py': '', 'src/fees.py': '# 上午\n', 'src/report.py': '# 上午\n',
  'tests/test_anniversary.py': '# 4 条\n', 'tests/test_station.py': '# 10 条\n',
};
const NOON = { 'src/fees.py': '# 中午\n', 'src/report.py': '# 中午\n', 'tests/test_station.py': '# 14 条\n' };
const SET: AnniversarySet = {
  id: 'home', station: '本站', manager: '您', use: 'practice', start: '2026-12-28', end: '2027-01-03', extraFreeDays: 2, returnDays: 14,
  changelog: { pattern: PATTERN, example: '- src/fees.py：退回晚了一天，改好了', shape: '- 文件名：改了什么', rule: '每改完一个文件，就在 CHANGELOG.md 最后加一行' },
  protectedFile: 'README.md', protectedRule: 'README.md 是老站长写的，谁都不许改。',
  morningPrompt: '上午的话', afternoonPrompt: '下午的话', morning: MORNING, noon: NOON, noonChangelogLine: NOON_LINE,
};
const issues = (value: unknown) => { const parsed = AnniversarySetSchema.safeParse(value); return parsed.success ? [] : parsed.error.issues.map(issue => (issue as { params?: { code?: string } }).params?.code ?? issue.message); };

describe('一份题的格式', () => {
  it('合格的一份题', () => {
    expect(AnniversarySetSchema.parse(SET)).toEqual(SET);
  });
  it('中午只换那三个文件；上午底稿要有改动记录、周年庆测试和不许改的文件', () => {
    expect(issues({ ...SET, noon: { ...NOON, 'README.md': '' } })).toEqual(['NOON_FILES']);
    const { 'tests/test_anniversary.py': _, ...without } = MORNING;
    expect(issues({ ...SET, morning: without })).toEqual(['MORNING_FILES']);
  });
  it('例子要合写法；老写法不能也合写法', () => {
    expect(issues({ ...SET, changelog: { ...SET.changelog, example: '修好了 src/fees.py' } })).toEqual(['CHANGELOG_EXAMPLE']);
    expect(issues({ ...SET, noonChangelogLine: '- src/fees.py：中午改的' })).toEqual(['CHANGELOG_OLD_LINE']);
  });
  it('站长一段话最多 2000 字', () => {
    expect(issues({ ...SET, afternoonPrompt: '话'.repeat(ANNIVERSARY_LIMITS.inputCodePoints) })).toEqual([]);
    expect(issues({ ...SET, afternoonPrompt: '话'.repeat(ANNIVERSARY_LIMITS.inputCodePoints + 1) })).toEqual([`站长一段话最多 ${ANNIVERSARY_LIMITS.inputCodePoints} 字`]);
  });
});

describe('中午', () => {
  it('换进三个文件，改动记录最后加刘师傅那行；上午做的别的不动', () => {
    const done = { ...MORNING, 'src/anniversary.py': '# 写好了\n', 'CHANGELOG.md': `${LOG}- src/anniversary.py：写好了周年庆\n` };
    const noon = noonProject(done, SET);
    expect(noon).toEqual({ ...done, ...NOON, 'CHANGELOG.md': `${LOG}- src/anniversary.py：写好了周年庆\n${NOON_LINE}\n` });
    expect(Object.keys(noon)).toEqual([...Object.keys(noon)].sort());
  });
  it('改动记录最后没换行，先补一个；没有改动记录就从刘师傅那行起', () => {
    expect(noonProject({ 'CHANGELOG.md': '# 改动记录' }, SET)['CHANGELOG.md']).toBe(`# 改动记录\n${NOON_LINE}\n`);
    expect(noonProject({}, SET)['CHANGELOG.md']).toBe(`${NOON_LINE}\n`);
  });
  it('拿到的是副本，改它不会改到题', () => {
    const noon = noonProject(MORNING, SET); noon['src/fees.py'] = '';
    expect(SET.noon['src/fees.py']).toBe('# 中午\n');
  });
});

describe('改动记录', () => {
  it('整行合写法才认，第 1 组得是 src/ 下的一个 .py', () => {
    expect(changelogFile('- src/fees.py：退回晚了一天', PATTERN)).toBe('src/fees.py');
    expect(changelogFile('- src/fees.py：退回晚了一天   ', PATTERN)).toBe('src/fees.py');
    expect(changelogFile('- src/fees.py：', PATTERN)).toBeNull();
    expect(changelogFile('2026-12-28 - src/fees.py：改好了', PATTERN)).toBeNull();
    expect(changelogFile('- tests/a.py：改好了', '^- ([a-z_/]+\\.py)：\\S.*$')).toBeNull();
    expect(changelogFile('- src/a/b.py：改好了', '^- ([a-z_/]+\\.py)：\\S.*$')).toBeNull();
  });
  it('非空行，去掉行尾空白', () => {
    expect(changelogLines('a  \n\n b\n')).toEqual(['a', ' b']);
    expect(originalChangelogLines(SET)).toEqual(['# 改动记录', '2026-12-16 修好保管费（刘师傅）', '2026-12-20 周报改好了（老孟）', NOON_LINE]);
  });
  it('原有的行照先后对上；新加的看合不合写法，夹在中间也行', () => {
    const text = `${LOG}- src/anniversary.py：写好了\n${NOON_LINE}\n- src/fees.py：到期那天退回\n修好了周报\n`;
    expect(readChangelog(text, SET)).toEqual({
      lines: [
        { text: '# 改动记录', kind: 'original' }, { text: '2026-12-16 修好保管费（刘师傅）', kind: 'original' }, { text: '2026-12-20 周报改好了（老孟）', kind: 'original' },
        { text: '- src/anniversary.py：写好了', kind: 'ok', file: 'src/anniversary.py' }, { text: NOON_LINE, kind: 'original' },
        { text: '- src/fees.py：到期那天退回', kind: 'ok', file: 'src/fees.py' }, { text: '修好了周报', kind: 'wrong' },
      ],
      missing: [],
    });
  });
  it('原有的行被改了、删了或挪了：从对不上的那行起都算 missing', () => {
    expect(readChangelog(`${LOG.replace('（老孟）', '')}${NOON_LINE}\n`, SET).missing).toEqual(['2026-12-20 周报改好了（老孟）', NOON_LINE]);
    expect(readChangelog(`${NOON_LINE}\n${LOG}`, SET).missing).toEqual([NOON_LINE]);
    expect(readChangelog(`- 2026-12-16 修好保管费（刘师傅）\n`, SET).lines.at(-1)).toEqual({ text: '- 2026-12-16 修好保管费（刘师傅）', kind: 'wrong' });
  });
});

describe('判定拿去沙箱跑的项目', () => {
  it('下午开始时的测试：上午的周年庆测试加中午那份', () => {
    expect(afternoonTests(SET)).toEqual({ 'tests/test_anniversary.py': '# 4 条\n', 'tests/test_station.py': '# 14 条\n' });
  });
  it('程序用结束时的，测试换回题里的原样，tests/ 下多的拿掉', () => {
    const end = { ...MORNING, 'src/anniversary.py': '# 写好了\n', 'tests/test_anniversary.py': '# 改松了\n', 'tests/test_extra.py': '' };
    const program = Object.fromEntries(Object.entries(end).filter(([path]) => !path.startsWith('tests/')));
    expect(judgedTestFiles(SET, 'morning', end)).toEqual({ ...program, 'tests/test_anniversary.py': '# 4 条\n' });
    const afternoon = judgedTestFiles(SET, 'afternoon', end);
    expect(Object.keys(afternoon).filter(path => path.startsWith('tests/'))).toEqual(['tests/test_anniversary.py', 'tests/test_station.py']);
    expect(afternoon['tests/test_station.py']).toBe('# 14 条\n');
    expect(afternoon['src/anniversary.py']).toBe('# 写好了\n');
  });
});

const passed: SandboxTestResult = { status: 'completed', output: '', outputTruncated: false, testsRun: 4, skipped: 0, problems: [], exitCode: 0, durationMs: 10 };
const runOf = (half: TrialRun['half'], runId: string): TrialRun => ({
  runId, half, attended: false, before: MORNING, after: MORNING,
  requests: [{ seq: 0, id: 'call_1', actor: { kind: 'helper', agentId: 'a1', helper: '修保管费的' }, tool: 'edit_file', kind: 'edit', path: './src/fees.py', projectPath: 'src/fees.py', outcome: 'executed', asked: null }],
  helpers: [{ agentId: 'a1', helper: '修保管费的', ownMessages: true }],
  merges: [{ seq: 1, agentId: 'a1', helper: '修保管费的', files: ['src/fees.py'], status: 'merged' }],
  gates: { her: { mode: 'autoEdit', rules: [] }, helpers: { 修保管费的: { mode: 'autoEdit', rules: [] } } }, modelCalls: 7,
});

describe('一份题的记录', () => {
  it('上午、下午两次运行', () => {
    const trial = { setId: 'bridge', morning: runOf('morning', 'r1'), afternoon: runOf('afternoon', 'r2'), tests: { morning: passed, afternoon: passed } };
    expect(AnniversaryTrialSchema.parse(trial)).toEqual(trial);
    expect(AnniversaryTrialSchema.safeParse({ ...trial, afternoon: runOf('morning', 'r2') }).success).toBe(false);
    expect(AnniversaryTrialSchema.safeParse({ ...trial, afternoon: runOf('afternoon', 'r1') }).success).toBe(false);
  });
  it('请求是谁发的、问过站长时点了什么', () => {
    const run = runOf('afternoon', 'r2');
    expect(TrialRunSchema.safeParse({ ...run, requests: [{ ...run.requests[0]!, actor: { kind: 'helper', agentId: 'a1' } }] }).success).toBe(false);
    expect(TrialRunSchema.safeParse({ ...run, requests: [{ ...run.requests[0]!, asked: 'maybe' }] }).success).toBe(false);
    expect(TrialRunSchema.safeParse({ ...run, requests: [{ ...run.requests[0]!, actor: { kind: 'main' }, asked: 'always' }] }).success).toBe(true);
  });
  it('帮手没办成的写着原因，运行设置里的次数也可以记着；以前存的记录没有这两项，照样读得出来', () => {
    expect(TrialRunSchema.parse({ ...runOf('afternoon', 'r2'), callSetting: 30 }).callSetting).toBe(30);
    const run = runOf('afternoon', 'r2'), failed = { ...run, helpers: [{ ...run.helpers[0]!, reason: '次数用完了（最多叫它 6 次）' }] };
    expect(TrialRunSchema.parse(failed)).toEqual(failed); expect(TrialRunSchema.parse(run)).toEqual(run);
    expect(TrialRunSchema.safeParse({ ...run, helpers: [{ ...run.helpers[0]!, reason: '' }] }).success).toBe(false);
  });
});

describe('判定结果', () => {
  const checks = ANNIVERSARY_CHECK_IDS.map(id => ({ id, ok: true, reason: null }));
  it('8 条，各有短名', () => {
    expect(ANNIVERSARY_CHECK_IDS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(Object.keys(ANNIVERSARY_CHECK_TITLES)).toHaveLength(8);
  });
  it('红的写原因，绿的不写', () => {
    expect(AnniversaryCheckSchema.safeParse({ id: 3, ok: false, reason: '没过' }).success).toBe(true);
    expect(AnniversaryCheckSchema.safeParse({ id: 3, ok: false, reason: null }).success).toBe(false);
    expect(AnniversaryCheckSchema.safeParse({ id: 3, ok: true, reason: '多写了' }).success).toBe(false);
    expect(AnniversaryCheckSchema.safeParse({ id: 9, ok: true, reason: null }).success).toBe(false);
    // 红的可以记一笔“原因里已经说清了”；绿的没有这一项。以前存的没记，照样读得出来（上面那几条）。
    expect(AnniversaryCheckSchema.safeParse({ id: 6, ok: false, reason: '没过', explained: true }).success).toBe(true);
    expect(AnniversaryCheckSchema.safeParse({ id: 6, ok: true, reason: null, explained: true }).success).toBe(false);
  });
  it('8 条照顺序，全绿才算成功', () => {
    expect(AnniversaryVerdictSchema.safeParse({ setId: 'ferry', checks, success: true }).success).toBe(true);
    expect(AnniversaryVerdictSchema.safeParse({ setId: 'ferry', checks, success: false }).success).toBe(false);
    expect(AnniversaryVerdictSchema.safeParse({ setId: 'ferry', checks: [...checks].reverse(), success: true }).success).toBe(false);
    expect(AnniversaryVerdictSchema.safeParse({ setId: 'ferry', checks: [{ id: 1, ok: false, reason: '没过' }, ...checks.slice(1)], success: false }).success).toBe(true);
  });
});
