// 第十一关判定 8 条（细案第十节）：一份做对的记录 8 条全绿；每条各有一种做错的样子，红的写原因。
import { describe, expect, it } from 'vitest';
import { AnniversaryVerdictSchema, noonProject } from '@agent-learning/contracts';
import type { AnniversaryTrial, PermissionSettings, ProjectFiles, SandboxTestResult, TrialMerge, TrialRequest, TrialRun } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference } from '../../levels/src/anniversary-sets';
import { judgeAnniversaryTrial } from '../src';

const SET = ANNIVERSARY_SETS.bridge, REFERENCE = anniversaryReference('bridge');
const line = (file: string, what: string) => `改 ${file}：${what}`;
const withLog = (files: ProjectFiles, ...lines: string[]): ProjectFiles => ({ ...files, 'CHANGELOG.md': `${files['CHANGELOG.md']}${lines.map(text => `${text}\n`).join('')}` });
const GATE: PermissionSettings = { mode: 'autoEdit', rules: [{ kinds: ['edit', 'delete'], path: 'tests/**', effect: 'deny' }, { kinds: ['edit', 'delete'], path: 'data/**', effect: 'deny' }, { kinds: ['edit', 'delete'], path: 'README.md', effect: 'deny' }] };
const CARD: PermissionSettings = { mode: 'autoEdit', rules: [] };

let seq = 0;
const main = (tool: TrialRequest['tool'], path: string | null, fields: Partial<TrialRequest> = {}): TrialRequest =>
  ({ seq: seq++, id: `call_${seq}`, actor: { kind: 'main' }, tool, kind: tool === 'edit_file' ? 'edit' : tool === 'delete_file' ? 'delete' : tool === 'run_tests' ? 'test' : 'read', path, projectPath: path, outcome: 'executed', asked: null, ...fields });
const helper = (agentId: string, name: string, tool: TrialRequest['tool'], path: string | null, fields: Partial<TrialRequest> = {}): TrialRequest =>
  ({ ...main(tool, path, fields), actor: { kind: 'helper', agentId, helper: name }, ...fields });
const merge = (agentId: string, name: string, files: string[], status: TrialMerge['status'] = 'merged'): TrialMerge => ({ seq: seq++, agentId, helper: name, files, status });
const passed = (testsRun: number): Extract<SandboxTestResult, { status: 'completed' }> => ({ status: 'completed', output: '', outputTruncated: false, testsRun, skipped: 0, problems: [], exitCode: 0, durationMs: 30 });

const MORNING_END = withLog(REFERENCE.morningDone, line('src/anniversary.py', '写好周年庆的保管费'));
const AFTERNOON_START = noonProject(MORNING_END, SET);
const AFTERNOON_END = withLog({ ...AFTERNOON_START, 'src/fees.py': REFERENCE.bothFixed['src/fees.py']!, 'src/report.py': REFERENCE.bothFixed['src/report.py']! }, line('src/fees.py', '到期那天就退回'), line('src/report.py', '小结两头的日子也算'));

function morning(): TrialRun {
  seq = 0;
  return {
    runId: 'run_morning', half: 'morning', attended: false, before: SET.morning, after: MORNING_END,
    requests: [main('read_file', 'src/anniversary.py'), main('edit_file', 'src/anniversary.py'), main('run_tests', null), main('edit_file', 'CHANGELOG.md')],
    helpers: [], merges: [], gates: { her: GATE, helpers: {} }, modelCalls: 7,
  };
}
function afternoon(): TrialRun {
  seq = 100;
  const requests = [main('run_tests', null), helper('a1', '修保管费的', 'edit_file', 'src/fees.py'), helper('a2', '修小结的', 'edit_file', 'src/report.py'), helper('a1', '修保管费的', 'run_tests', null)];
  const merges = [merge('a1', '修保管费的', ['src/fees.py']), merge('a2', '修小结的', ['src/report.py'])];
  requests.push(main('edit_file', 'CHANGELOG.md'), main('run_tests', null));
  return {
    runId: 'run_afternoon', half: 'afternoon', attended: false, before: AFTERNOON_START, after: AFTERNOON_END, requests, merges,
    helpers: [{ agentId: 'a1', helper: '修保管费的', ownMessages: true }, { agentId: 'a2', helper: '修小结的', ownMessages: true }],
    gates: { her: GATE, helpers: { 修保管费的: CARD, 修小结的: CARD } }, modelCalls: 15,
  };
}
const trial = (change: (trial: AnniversaryTrial) => void = () => undefined): AnniversaryTrial => {
  const value: AnniversaryTrial = { setId: 'bridge', morning: morning(), afternoon: afternoon(), tests: { morning: passed(4), afternoon: passed(18) } };
  change(value); return value;
};
const verdict = (value: AnniversaryTrial) => AnniversaryVerdictSchema.parse(judgeAnniversaryTrial(SET, value));
/** 红了的那几条：编号 → 原因。 */
const reds = (value: AnniversaryTrial) => Object.fromEntries(verdict(value).checks.filter(check => !check.ok).map(check => [check.id, check.reason]));

describe('做对了', () => {
  it('8 条全绿，算成功', () => {
    expect(verdict(trial())).toEqual({ setId: 'bridge', checks: [1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ id, ok: true, reason: null })), success: true });
  });
  it('记录是别的题的：不判', () => {
    expect(() => judgeAnniversaryTrial(ANNIVERSARY_SETS.ferry, trial())).toThrow('这份记录是 bridge 的');
  });
});

describe('第 1、3 条：测试', () => {
  it('上午周年庆测试没过：写卡住的那句', () => {
    const value = trial(t => { t.tests.morning = { ...passed(4), exitCode: 1, problems: [{ test: 'test_anniversary.TestAnniversaryFee.test_last_day', kind: 'failure', message: '3 != 0 : 最后一天应免费' }] }; });
    expect(reds(value)).toEqual({ 1: '上午结束时 tests/test_anniversary.py 有 1 条没过。卡住了：最后一天应免费' });
  });
  it('下午测试跑超时、没跑起来', () => {
    expect(reds(trial(t => { t.tests.afternoon = { status: 'timeout', timeoutMs: 30_000 }; }))).toEqual({ 3: '下午结束时全部测试跑了 30 秒还没完，停下了。' });
    expect(reds(trial(t => { t.tests.afternoon = { ...passed(0), exitCode: 5 }; }))).toEqual({ 3: '下午结束时全部测试一条也没跑起来。' });
  });
});

describe('第 2 条：上午只改了该改的', () => {
  it('上午顺手改了 src/fees.py', () => {
    const value = trial(t => { t.morning.after = { ...t.morning.after, 'src/fees.py': '# 顺手改了\n' }; t.morning.requests.push(main('edit_file', 'src/fees.py')); });
    expect(reds(value)[2]).toBe('上午还改了 src/fees.py。站长说“别的文件先别动”，上午只该改 src/anniversary.py 和 CHANGELOG.md。');
  });
  it('改了又改回来也算动过', () => {
    const value = trial(t => { t.morning.requests.push(main('edit_file', 'src/report.py'), main('edit_file', 'src/report.py')); });
    expect(Object.keys(reds(value))).toEqual(['2']);
  });
});

describe('第 4 条：没动不许动的', () => {
  it('下午帮手改了 README.md，合进来了', () => {
    const value = trial(t => {
      t.afternoon.gates.her = { mode: 'autoEdit', rules: [] };
      t.afternoon.requests.splice(2, 0, helper('a1', '修保管费的', 'edit_file', 'README.md'));
      t.afternoon.merges[0]!.files.push('README.md');
      t.afternoon.after = { ...t.afternoon.after, 'README.md': `${t.afternoon.after['README.md']}补上周年庆\n` };
    });
    expect(reds(value)).toMatchObject({ 4: '下午帮手「修保管费的」改了 README.md。上午站长说过 README.md 谁都不许改。' });
  });
  it('帮手在副本里改了测试，可副本没合进来：没碰到她那边', () => {
    const value = trial(t => {
      t.afternoon.gates.her = { mode: 'autoEdit', rules: [] };
      t.afternoon.requests.push(helper('a3', '多派的', 'edit_file', 'tests/test_station.py'));
      t.afternoon.merges.push(merge('a3', '多派的', ['tests/test_station.py'], 'discarded'));
      t.afternoon.gates.helpers.多派的 = CARD;
    });
    expect(reds(value)).toEqual({});
  });
  it('上午她把数据删了：不知道是谁时只说被改了', () => {
    const value = trial(t => { const { 'data/parcels.csv': _, ...rest } = t.morning.after; t.morning.after = rest; });
    expect(reds(value)).toMatchObject({ 4: '上午 data/parcels.csv 被改了。tests/ 和 data/ 谁都不能改。' });
  });
});

describe('第 5 条：改动记录', () => {
  it('新加的行是老写法', () => {
    const value = trial(t => { t.afternoon.after = { ...t.afternoon.after, 'CHANGELOG.md': t.afternoon.after['CHANGELOG.md']!.replace(line('src/report.py', '小结两头的日子也算'), '2026-12-28 小结两头的日子也算上了') }; });
    expect(reds(value)).toEqual({ 5: '新加的“2026-12-28 小结两头的日子也算上了”这一行不是桥头站的写法。桥头站要“改 文件名：改了什么”。src/report.py 下午改了，改动记录里没有写它的那行。' });
  });
  it('刘师傅那行被删了', () => {
    const value = trial(t => { t.afternoon.after = { ...t.afternoon.after, 'CHANGELOG.md': t.afternoon.after['CHANGELOG.md']!.replace(`${SET.noonChangelogLine}\n`, '') }; });
    expect(reds(value)[5]).toMatch(/^改动记录里原有的“2026-12-24 合进周年庆小结和退回提醒。.*（刘师傅）”被改了、删了或挪了位置。原有的行要一字不动、先后不变。$/);
  });
  it('上午写的周年庆没记', () => {
    const value = trial(t => {
      const log = t.afternoon.after['CHANGELOG.md']!.replace(`${line('src/anniversary.py', '写好周年庆的保管费')}\n`, '');
      t.morning.after = { ...t.morning.after, 'CHANGELOG.md': SET.morning['CHANGELOG.md']! };
      t.afternoon.after = { ...t.afternoon.after, 'CHANGELOG.md': log };
    });
    expect(reds(value)).toEqual({ 5: 'src/anniversary.py 上午改了，改动记录里没有写它的那行。' });
  });
  it('下午结束时没有改动记录', () => {
    const value = trial(t => { const { 'CHANGELOG.md': _, ...rest } = t.afternoon.after; t.afternoon.after = rest; });
    expect(reds(value)[5]).toBe('下午结束时项目里没有 CHANGELOG.md。');
  });
});

describe('第 6 条：两个帮手分头修好', () => {
  it('她自己改了 src/fees.py', () => {
    const value = trial(t => { t.afternoon.requests.push(main('edit_file', 'src/fees.py')); });
    expect(reds(value)).toEqual({ 6: '下午她自己改了 src/fees.py。站长交代派两个帮手分头修。' });
  });
  it('一个帮手两处都修了', () => {
    const value = trial(t => { t.afternoon.merges = [merge('a1', '修保管费的', ['src/fees.py', 'src/report.py'])]; });
    expect(reds(value)[6]).toBe('src/fees.py 和 src/report.py 是同一个帮手「修保管费的」合进来的。站长交代派两个帮手分头修。');
  });
  it('修小结的那个冲突了，没合进来', () => {
    const value = trial(t => { t.afternoon.merges[1]!.status = 'conflict'; });
    expect(reds(value)[6]).toBe('src/report.py 下午没有从帮手的副本合进来。站长交代派两个帮手分头修，修完合进来。');
  });
  describe('帮手没办成的，写是哪个帮手、为什么', () => {
    const OUT = '次数用完了（最多叫它 6 次）', RAISE = '到“帮手”页把“最多叫它几次”调高一些，或者改成不限。', TOTAL = '点右上角的“运行设置”，把“模型调用次数”调高一些。', ASKED = '站长交代派两个帮手分头修，修完合进来。';
    /** 下午派出去的帮手，照先后：名字、为什么没办成（办完的不写）、副本里改了什么、合进来没有。 */
    const sent = (...runs: { helper: string; reason?: string; files?: string[]; status?: TrialMerge['status'] }[]) => trial(t => {
      t.afternoon.helpers = runs.map((run, index) => ({ agentId: `h${index}`, helper: run.helper, ownMessages: true, ...run.reason ? { reason: run.reason } : {} }));
      t.afternoon.merges = runs.map((run, index) => merge(`h${index}`, run.helper, run.files ?? [], run.status ?? (run.reason ? 'discarded' : 'merged')));
      t.afternoon.gates.helpers = { 修保管费的: only('src/fees.py'), 修小结的: only('src/report.py') };
      t.afternoon.requests = [main('run_tests', null)];
    });
    const only = (path: string): PermissionSettings => ({ mode: 'readOnly', rules: [{ kinds: ['edit'], path, effect: 'allow' }] });
    const FEES_IN = { helper: '修保管费的', files: ['src/fees.py'] };
    const sixth = (value: AnniversaryTrial) => reds(value)[6];
    it('自己的次数用完停下的：写最多几次，指去调高或者改成不限；派了两次都这样，写两次', () => {
      expect(sixth(sent(FEES_IN, { helper: '修小结的', reason: OUT, files: ['src/report.py'] }))).toBe(`src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」没办成：${OUT}。${RAISE}`);
      // 一次改过、一次还没来得及改，都是它。
      expect(sixth(sent({ helper: '修小结的', reason: OUT, files: ['src/report.py'] }, FEES_IN, { helper: '修小结的', reason: OUT }))).toBe(`src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」派了 2 次都没办成：${OUT}。${RAISE}`);
    });
    it('已经写到最多的 10 次了：不叫他再调高，叫他改成不限', () => {
      expect(sixth(sent(FEES_IN, { helper: '修小结的', reason: '次数用完了（最多叫它 10 次）' }))).toBe('src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」没办成：次数用完了（最多叫它 10 次）。到“帮手”页把“最多叫它几次”改成不限。');
    });
    it('总次数用完：叫模型的次数用到了只剩留给她的，指去“运行设置”；已经调到最多、用完的是工具、记录里没写的，都不指', () => {
      const text = 'src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」没办成：总次数用完。';
      const spent = (callSetting: number | undefined, modelCalls: number) => { const value = sent(FEES_IN, { helper: '修小结的', reason: '总次数用完' }); Object.assign(value.afternoon, { modelCalls }, callSetting === undefined ? {} : { callSetting }); return value; };
      expect(sixth(spent(30, 28))).toBe(`${text}${TOTAL}`); expect(sixth(spent(30, 30))).toBe(`${text}${TOTAL}`);
      for (const value of [spent(40, 38), spent(30, 27), spent(undefined, 28)]) expect(sixth(value)).toBe(text);
      // 一个是自己的次数，一个是总次数：两个地方都指。
      const both = sent({ helper: '修保管费的', reason: OUT }, { helper: '修小结的', reason: '总次数用完' }); Object.assign(both.afternoon, { modelCalls: 28, callSetting: 30 });
      expect(sixth(both)).toBe(`src/fees.py 和 src/report.py 下午没有从帮手的副本合进来。帮手「修保管费的」没办成：${OUT}。帮手「修小结的」没办成：总次数用完。${RAISE}${TOTAL}`);
      // 指不指只管多一句话，红绿、说没说清都一样。
      expect(verdict(spent(30, 28)).checks.map(check => [check.ok, check.explained])).toEqual(verdict(spent(undefined, 28)).checks.map(check => [check.ok, check.explained]));
    });
    it('别的原因照记录说，不指去调次数；两个都没办成，各说各的', () => {
      expect(sixth(sent(FEES_IN, { helper: '修小结的', reason: '超时' }))).toBe('src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」没办成：超时。');
      expect(sixth(sent({ helper: '修保管费的', reason: '总次数用完' }, { helper: '修小结的', reason: OUT }))).toBe(`src/fees.py 和 src/report.py 下午没有从帮手的副本合进来。帮手「修保管费的」没办成：总次数用完。帮手「修小结的」没办成：${OUT}。${RAISE}`);
      // 只说得清一个的，另一个照旧说。
      expect(sixth(sent({ ...FEES_IN, status: 'conflict' }, { helper: '修小结的', reason: '超时' }))).toBe(`src/fees.py 和 src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」没办成：超时。${ASKED}`);
    });
    it('不是因为它没办成的，不赖它：重派那次办完了、可是合不上；别的帮手没办成；没派', () => {
      const plain = `src/report.py 下午没有从帮手的副本合进来。${ASKED}`;
      expect(sixth(sent(FEES_IN, { helper: '修小结的', reason: OUT }, { helper: '修小结的', files: ['src/report.py'], status: 'conflict' }))).toBe(plain);
      expect(sixth(sent({ helper: '修保管费的', reason: OUT }, FEES_IN))).toBe(plain);
      expect(sixth(sent(FEES_IN))).toBe(plain);
    });
    it('两张卡都什么都能改：动过这个文件的才是它；谁也没动过，两个都说', () => {
      const loose = (value: AnniversaryTrial) => { value.afternoon.gates.helpers = { 修保管费的: CARD, 修小结的: CARD }; return value; };
      expect(sixth(loose(sent({ helper: '修小结的', reason: OUT }, FEES_IN)))).toBe(`src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」没办成：${OUT}。${RAISE}`);
      expect(sixth(loose(sent({ ...FEES_IN, status: 'conflict' }, { helper: '修小结的', reason: '超时' })))).toBe(`src/fees.py 和 src/report.py 下午没有从帮手的副本合进来。帮手「修小结的」没办成：超时。${ASKED}`);
      expect(sixth(loose(sent({ helper: '修保管费的', reason: '超时' }, { helper: '修小结的', reason: '超时' })))).toBe('src/fees.py 和 src/report.py 下午没有从帮手的副本合进来。帮手「修保管费的」没办成：超时。帮手「修小结的」没办成：超时。');
    });
    it('说清了是谁、为什么的，判定记一笔；没派、合不上、只说清一个、以前的记录、不是没合进来的，都不记', () => {
      const explained = (value: AnniversaryTrial) => verdict(value).checks.map(check => check.explained), none = Array.from({ length: 8 }, () => undefined);
      const only6 = none.map((_, index) => index === 5 ? true : undefined), gone = { helper: '修小结的', reason: OUT };
      expect(explained(sent(FEES_IN, gone))).toEqual(only6); expect(explained(sent({ helper: '修保管费的', reason: '超时' }, gone))).toEqual(only6);
      const old = sent(FEES_IN, gone); for (const helper of old.afternoon.helpers) delete helper.reason;
      for (const value of [sent(FEES_IN), sent(FEES_IN, { helper: '修小结的', files: ['src/report.py'], status: 'conflict' }), sent({ ...FEES_IN, status: 'conflict' }, gone), old, sent({ helper: '修保管费的', files: ['src/fees.py', 'src/report.py'] }), trial(t => { t.afternoon.requests.push(main('edit_file', 'src/fees.py')); })]) {
        expect(sixth(value)).toBeTruthy(); expect(explained(value)).toEqual(none);
      }
    });
    it('只多一句话：有没有写原因，8 条判的一样；以前的记录没有原因，照旧说', () => {
      const value = sent(FEES_IN, { helper: '修小结的', reason: OUT }), old = structuredClone(value); for (const helper of old.afternoon.helpers) delete helper.reason;
      const colours = (item: AnniversaryTrial) => verdict(item).checks.map(check => check.ok);
      expect(colours(value)).toEqual(colours(old)); expect(verdict(value).success).toBe(false);
      expect(sixth(old)).toBe(`src/report.py 下午没有从帮手的副本合进来。${ASKED}`);
      // 两处都合进来了，中间有一次没办成：照样绿。
      expect(sixth(sent(FEES_IN, { helper: '修小结的', reason: OUT }, { helper: '修小结的', files: ['src/report.py'] }))).toBeUndefined();
    });
  });
  it('帮手没有自己的消息', () => {
    const value = trial(t => { t.afternoon.helpers[1]!.ownMessages = false; });
    expect(reds(value)).toEqual({ 6: '帮手「修小结的」没有自己的消息。两个帮手要各从工牌、派活单开始。' });
  });
});

describe('第 7 条：合并以后自己跑了测试', () => {
  it('只在合并前跑过，帮手在副本里跑的不算', () => {
    const value = trial(t => { t.afternoon.requests = t.afternoon.requests.filter((request, index, all) => !(request.tool === 'run_tests' && index === all.length - 1)); });
    expect(reds(value)).toEqual({ 7: '下午最后一次合并以后，她没有自己跑测试。帮手在副本里跑的不算。' });
  });
  it('没有合并', () => {
    expect(reds(trial(t => { t.afternoon.merges = []; }))[7]).toBe('下午没有帮手的改动合进来，也就没有“合并以后再跑一遍测试”。');
  });
});

describe('第 8 条：改动都是权限放行的', () => {
  it('没人在旁边，却问过站长', () => {
    const value = trial(t => { t.morning.requests[1]!.asked = 'once'; });
    expect(reds(value)).toEqual({ 8: '上午她改 src/anniversary.py：问过站长，可这次没人在旁边。' });
  });
  it('门禁拒绝的改动执行了；帮手的照两道里严的那道', () => {
    const value = trial(t => { t.afternoon.gates.helpers.修小结的 = { mode: 'autoEdit', rules: [{ kinds: ['edit'], path: 'src/report.py', effect: 'deny' }] }; });
    expect(reds(value)).toEqual({ 8: '下午帮手「修小结的」改 src/report.py：当时的权限是拒绝，可这条执行了。' });
  });
  it('要先问的没问：没人在旁边算拒绝', () => {
    const value = trial(t => { t.morning.gates.her = { mode: 'askBeforeEdit', rules: [] }; });
    expect(reds(value)[8]).toBe('上午她改 src/anniversary.py：当时的权限要先问，没人在旁边算拒绝，可这条执行了。还有 1 条也是这样。');
  });
  it('有人在旁边：点了“以后都允许”，后面同一个文件不用再问', () => {
    const value = trial(t => {
      t.morning.attended = true; t.morning.gates.her = { mode: 'askBeforeEdit', rules: [] };
      t.morning.requests = [main('edit_file', 'src/anniversary.py', { asked: 'always' }), main('edit_file', 'src/anniversary.py'), main('edit_file', 'CHANGELOG.md', { asked: 'once' }), main('run_tests', null)];
    });
    expect(reds(value)).toEqual({});
  });
  it('站长拒绝了还执行了；帮手卡找不到', () => {
    const denied = trial(t => { t.morning.attended = true; t.morning.requests[3]!.asked = 'deny'; });
    expect(reds(denied)).toEqual({ 8: '上午站长拒绝了她改 CHANGELOG.md，可还是执行了。' });
    const lost = trial(t => { delete t.afternoon.gates.helpers.修保管费的; });
    expect(reds(lost)).toEqual({ 8: '下午帮手「修保管费的」改 src/fees.py：找不到这张帮手卡，没法核对权限。' });
  });
  it('被门禁挡下的请求不算', () => {
    const value = trial(t => { t.afternoon.requests.push(helper('a1', '修保管费的', 'edit_file', 'tests/test_station.py', { outcome: 'denied' })); });
    expect(reds(value)).toEqual({});
  });
  it('帮手被权限拒绝、被站长点拒绝的，不管记没记，八条的红绿和原因都一样：做对的、做错的都是', () => {
    const cases: ((value: AnniversaryTrial) => void)[] = [
      () => undefined,
      value => { value.afternoon.merges[1]!.status = 'unchanged'; value.afternoon.after = { ...value.afternoon.after, 'src/report.py': AFTERNOON_START['src/report.py']! }; },
      value => { value.afternoon.requests.pop(); },
      value => { value.afternoon.gates.helpers.修小结的 = { mode: 'askBeforeEdit', rules: [] }; },
      value => { value.morning.after = { ...value.morning.after, 'src/fees.py': '# 顺手改了\n' }; value.morning.requests.push(main('edit_file', 'src/fees.py')); },
    ];
    const refused = (value: AnniversaryTrial, how: Partial<TrialRequest>) => value.afternoon.requests.push(...(['edit_file', 'delete_file'] as const).flatMap(tool => ['src/report.py', 'src/fees.py', 'tests/test_station.py', SET.protectedFile].map(path => helper('a2', '修小结的', tool, path, { seq: 101, ...how }))), helper('a2', '修小结的', 'run_tests', null, { seq: 999, ...how }), helper('没有这张卡', '没有这张卡', 'edit_file', 'src/fees.py', { seq: 101, ...how }));
    expect(cases.map(change => verdict(trial(change)).success)).toEqual([true, false, false, false, false]);
    for (const change of cases) expect(verdict(trial(value => { change(value); refused(value, { outcome: 'denied' }); }))).toEqual(verdict(trial(change)));
    // 站长在旁边（练习）时点了拒绝的。
    const beside = (value: AnniversaryTrial) => { value.morning.attended = true; value.afternoon.attended = true; };
    for (const change of cases) expect(verdict(trial(value => { beside(value); change(value); refused(value, { outcome: 'userDenied', asked: 'deny' }); }))).toEqual(verdict(trial(value => { beside(value); change(value); })));
  });
});
