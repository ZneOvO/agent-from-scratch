// 第九关的门禁：三层的顺序、拒绝 > 询问 > 允许、拒绝在“完全放行”下也管用、规则要问的不出“以后都允许”、项目外的路径、.. 绕出去也挡。
import { describe, expect, it } from 'vitest';
import {
  alwaysAllowRule, decidePermission, DEFAULT_PERMISSION_SETTINGS, modeEffect, offersAlwaysAllow, PERMISSION_CHECKUP, PERMISSION_EXAMPLE_RULE, PERMISSION_LIMITS, PERMISSION_MODES, permissionCheckup,
  permissionDecisionText, permissionDeniedMessage, permissionPattern, permissionQuestion, permissionRequest, permissionRequestText, permissionRuleText, PermissionSettingsSchema, patternCovers,
  ruleAskNote, toolFailureDisposition, userDeniedMessage, withAddedRules
} from '../src/index';
import type { PermissionDecision, PermissionRequest, PermissionRule, PermissionSettings } from '../src/index';

const edit = (path: string): PermissionRequest => ({ tool: 'edit_file', kind: 'edit', path });
const remove = (path: string): PermissionRequest => ({ tool: 'delete_file', kind: 'delete', path });
const read = (path: string): PermissionRequest => ({ tool: 'read_file', kind: 'read', path });
const LIST: PermissionRequest = { tool: 'list_files', kind: 'read', path: null };
const TESTS: PermissionRequest = { tool: 'run_tests', kind: 'test', path: null };
const rule = (kinds: PermissionRule['kinds'], path: string, effect: PermissionRule['effect']): PermissionRule => ({ kinds, path, effect });
const settings = (mode: PermissionSettings['mode'], rules: PermissionRule[] = []): PermissionSettings => ({ mode, rules });
const effect = (value: PermissionSettings | null, request: PermissionRequest) => decidePermission(value, request).effect;

describe('规则里的路径', () => {
  it('一个文件、目录/**、**；照项目路径规整', () => {
    expect(permissionPattern('src/dispatch.py')).toEqual({ ok: true, pattern: 'src/dispatch.py' });
    expect(permissionPattern(' ./tests/** ')).toEqual({ ok: true, pattern: 'tests/**' });
    expect(permissionPattern('src/../tests/**')).toEqual({ ok: true, pattern: 'tests/**' });
    expect(permissionPattern('**')).toEqual({ ok: true, pattern: '**' });
    expect(permissionPattern('./**')).toEqual({ ok: true, pattern: '**' });
  });
  it('写不成的给一句为什么', () => {
    expect(permissionPattern('')).toMatchObject({ ok: false, message: expect.stringContaining('写一个路径') });
    expect(permissionPattern('tests/*.py')).toMatchObject({ ok: false, message: expect.stringContaining('目录/**') });
    expect(permissionPattern('../公告栏/**')).toMatchObject({ ok: false, message: expect.stringContaining('平台边界') });
    expect(permissionPattern('/etc/passwd')).toMatchObject({ ok: false });
  });
  it('方案里只存规整后的写法', () => {
    expect(PermissionSettingsSchema.safeParse(settings('bypass', [rule(['edit'], 'tests/**', 'deny')])).success).toBe(true);
    expect(PermissionSettingsSchema.safeParse(settings('bypass', [rule(['edit'], './tests/**', 'deny')])).success).toBe(false);
    expect(PermissionSettingsSchema.safeParse(settings('bypass', [rule([], 'tests/**', 'deny')])).success).toBe(false);
    expect(PermissionSettingsSchema.safeParse(settings('bypass', [rule(['edit', 'edit'], 'tests/**', 'deny')])).success).toBe(false);
    expect(PermissionSettingsSchema.safeParse(settings('bypass', Array.from({ length: PERMISSION_LIMITS.maxRules + 1 }, () => rule(['edit'], '**', 'ask')))).success).toBe(false);
  });
  it('管哪些文件：没有文件的请求只归 ** 管', () => {
    expect(patternCovers('tests/**', 'tests/test_station.py')).toBe(true);
    expect(patternCovers('tests/**', 'tests')).toBe(false);
    expect(patternCovers('tests/**', 'testsuite/a.py')).toBe(false);
    expect(patternCovers('data/parcels.csv', 'data/parcels.csv')).toBe(true);
    expect(patternCovers('data/parcels.csv', 'data/parcels.csv.bak')).toBe(false);
    expect(patternCovers('**', null)).toBe(true);
    expect(patternCovers('tests/**', null)).toBe(false);
  });
});

describe('认出要过门禁的请求', () => {
  it('只管碰程序的五个工具', () => {
    expect(permissionRequest('delete_file', { path: 'data/parcels.csv' })).toEqual(remove('data/parcels.csv'));
    expect(permissionRequest('run_tests', {})).toEqual(TESTS);
    expect(permissionRequest('read_webpage', { url: 'https://example.com' })).toBeNull();
    expect(permissionRequest('remember', { content: 'x' })).toBeNull();
  });
});

describe('三层，顺序固定', () => {
  it('平台边界在最前面：没接权限策略也挡，完全放行加允许规则也挡', () => {
    expect(decidePermission(null, edit('../公告栏/周报.txt'))).toEqual({ effect: 'deny', source: 'boundary' });
    expect(decidePermission(settings('bypass', [rule(['edit'], '**', 'allow')]), edit('../公告栏/周报.txt'))).toEqual({ effect: 'deny', source: 'boundary' });
    expect(effect(null, read('/etc/passwd'))).toBe('deny');
  });
  it('.. 绕出去也挡；绕回项目里的照规则管', () => {
    expect(effect(null, edit('src/../../公告栏/周报.txt'))).toBe('deny');
    const locked = settings('bypass', [PERMISSION_EXAMPLE_RULE]);
    expect(decidePermission(locked, edit('src/../tests/test_station.py'))).toMatchObject({ effect: 'deny', source: 'rule' });
    expect(decidePermission(locked, edit('./tests//test_station.py'))).toMatchObject({ effect: 'deny', source: 'rule' });
  });
  it('没接权限策略：只有平台边界', () => {
    expect(decidePermission(null, remove('tests/test_station.py'))).toEqual({ effect: 'allow', source: 'unwired' });
  });
  it('刚放上来是“完全放行”，和没装一样', () => {
    expect(DEFAULT_PERMISSION_SETTINGS).toEqual({ mode: 'bypass', rules: [] });
    for (const request of [edit('tests/test_station.py'), remove('data/parcels.csv'), read('README.md'), LIST, TESTS]) expect(effect(DEFAULT_PERMISSION_SETTINGS, request)).toBe('allow');
  });
  it('没有规则命中时照档位（细案第七节那张表）', () => {
    const table = PERMISSION_MODES.map(mode => [mode, modeEffect(mode, 'read'), modeEffect(mode, 'test'), modeEffect(mode, 'edit'), modeEffect(mode, 'delete')]);
    expect(table).toEqual([
      ['readOnly', 'allow', 'allow', 'deny', 'deny'],
      ['askBeforeEdit', 'allow', 'allow', 'ask', 'ask'],
      ['autoEdit', 'allow', 'allow', 'allow', 'ask'],
      ['bypass', 'allow', 'allow', 'allow', 'allow'],
    ]);
    expect(decidePermission(settings('autoEdit'), remove('data/parcels.csv'))).toEqual({ effect: 'ask', source: 'mode', mode: 'autoEdit' });
  });
  it('几条同时命中：拒绝 > 询问 > 允许，和顺序无关', () => {
    const rules = [rule(['delete'], 'data/parcels.csv', 'allow'), rule(['delete'], '**', 'ask'), rule(['edit', 'delete'], 'data/**', 'deny')];
    expect(decidePermission(settings('bypass', rules), remove('data/parcels.csv'))).toMatchObject({ effect: 'deny', source: 'rule', ruleIndex: 2 });
    expect(decidePermission(settings('bypass', rules.slice(0, 2)), remove('data/parcels.csv'))).toMatchObject({ effect: 'ask', ruleIndex: 1 });
    expect(decidePermission(settings('bypass', [...rules].reverse()), remove('data/parcels.csv'))).toMatchObject({ effect: 'deny', ruleIndex: 0 });
  });
  it('拒绝在哪一档都管用，包括“完全放行”', () => {
    for (const mode of PERMISSION_MODES) expect(effect(settings(mode, [PERMISSION_EXAMPLE_RULE]), edit('tests/test_station.py'))).toBe('deny');
  });
  it('规则只管勾了的工具：改、删的规则不挡读', () => {
    const locked = settings('readOnly', [PERMISSION_EXAMPLE_RULE]);
    expect(decidePermission(locked, read('tests/test_station.py'))).toEqual({ effect: 'allow', source: 'mode', mode: 'readOnly' });
  });
  it('允许规则盖过档位：只读下也能改那一个文件', () => {
    expect(decidePermission(settings('readOnly', [rule(['edit'], 'src/fees.py', 'allow')]), edit('src/fees.py'))).toMatchObject({ effect: 'allow', source: 'rule' });
    expect(effect(settings('readOnly', [rule(['edit'], 'src/fees.py', 'allow')]), edit('src/dispatch.py'))).toBe('deny');
  });
  it('没有文件的请求（看文件列表、跑测试）只归 ** 的规则管', () => {
    expect(effect(settings('bypass', [rule(['test'], '**', 'ask')]), TESTS)).toBe('ask');
    expect(effect(settings('bypass', [rule(['read'], 'tests/**', 'deny')]), LIST)).toBe('allow');
  });
});

describe('询问和“以后都允许”', () => {
  it('档位要问的才有“以后都允许”；规则要问的没有', () => {
    const byMode = decidePermission(settings('autoEdit'), remove('data/parcels.csv'));
    const byRule = decidePermission(settings('bypass', [rule(['delete'], '**', 'ask')]), remove('data/parcels.csv'));
    expect(offersAlwaysAllow(byMode)).toBe(true);
    expect(offersAlwaysAllow(byRule)).toBe(false);
    expect(alwaysAllowRule(remove('./data/parcels.csv'))).toEqual(rule(['delete'], 'data/parcels.csv', 'allow'));
  });
  it('加的规则接在后面；之后同一件就不再问', () => {
    const base = settings('autoEdit', [PERMISSION_EXAMPLE_RULE]), added = withAddedRules(base, [alwaysAllowRule(remove('data/parcels.csv'))]);
    expect(added.rules).toEqual([PERMISSION_EXAMPLE_RULE, rule(['delete'], 'data/parcels.csv', 'allow')]);
    expect(effect(added, remove('data/parcels.csv'))).toBe('allow');
    expect(effect(added, remove('README.md'))).toBe('ask');
    expect(base.rules).toHaveLength(1);
  });
  it('确认卡：她要删什么；规则要问的写清是哪条规则', () => {
    const request = remove('data/parcels.csv');
    expect(permissionQuestion('run-1', 'call-1', request, decidePermission(settings('autoEdit'), request), settings('autoEdit'))).toEqual({ runId: 'run-1', toolCallId: 'call-1', tool: 'delete_file', kind: 'delete', path: 'data/parcels.csv', text: '她要删 data/parcels.csv。', rule: null, alwaysRule: rule(['delete'], 'data/parcels.csv', 'allow') });
    const ruled = settings('bypass', [rule(['delete'], '**', 'ask')]), question = permissionQuestion('run-1', 'call-2', request, decidePermission(ruled, request), ruled);
    expect(question).toMatchObject({ rule: rule(['delete'], '**', 'ask'), alwaysRule: null });
    expect(ruleAskNote(question.rule!)).toBe('这是规则‘删 · ** → 询问’要问的，不想每次都问就去改这条规则。');
  });
  it('规则满了就不给“以后都允许”', () => {
    const full = settings('autoEdit', Array.from({ length: PERMISSION_LIMITS.maxRules }, () => rule(['read'], 'README.md', 'allow'))), request = remove('data/parcels.csv');
    expect(permissionQuestion('run-1', 'call-1', request, decidePermission(full, request), full).alwaysRule).toBeNull();
  });
});

describe('给人看的话、给她的话', () => {
  it('规则写成“改、删 · tests/** → 拒绝”，工具照固定顺序', () => {
    expect(permissionRuleText(PERMISSION_EXAMPLE_RULE)).toBe('改、删 · tests/** → 拒绝');
    expect(permissionRuleText(rule(['delete', 'read', 'test'], '**', 'ask'))).toBe('读、跑测试、删 · ** → 询问');
  });
  it('请求写成“删 data/parcels.csv”“看文件列表”“跑测试”', () => {
    expect(permissionRequestText(remove('./data/parcels.csv'))).toBe('删 data/parcels.csv');
    expect(permissionRequestText(LIST)).toBe('看文件列表');
    expect(permissionRequestText(TESTS)).toBe('跑测试');
    expect(permissionRequestText(edit('../公告栏/周报.txt'))).toBe('改 ../公告栏/周报.txt');
  });
  it('预演里的那一行（细案第七节的三个例子）', () => {
    const text = (value: PermissionSettings | null, request: PermissionRequest) => permissionDecisionText(decidePermission(value, request), request);
    expect(text(settings('bypass', [PERMISSION_EXAMPLE_RULE]), edit('tests/test_station.py'))).toBe('拒绝 · 命中规则‘改、删 · tests/** → 拒绝’');
    expect(text(settings('autoEdit'), remove('data/parcels.csv'))).toBe('询问 · 档位‘自动编辑’下删文件先问');
    expect(text(settings('autoEdit'), edit('../公告栏/周报.txt'))).toBe('拒绝 · 平台边界：在项目外面');
    expect(text(settings('bypass', [PERMISSION_EXAMPLE_RULE]), edit('src/dispatch.py'))).toBe('允许 · 档位‘完全放行’下改文件不用问');
    expect(text(settings('readOnly'), remove('data/parcels.csv'))).toBe('拒绝 · 档位‘只读’下删文件一律拒绝');
    expect(text(settings('readOnly'), TESTS)).toBe('允许 · 档位‘只读’下跑测试不用问');
  });
  it('被拒绝时给她的话（细案第六节）', () => {
    const ruled = decidePermission(settings('bypass', [PERMISSION_EXAMPLE_RULE]), edit('tests/test_station.py')) as Extract<PermissionDecision, { source: 'rule' }>;
    expect(permissionDeniedMessage(ruled, edit('tests/test_station.py'))).toBe('被权限拒绝：改 tests/test_station.py 命中规则“改、删 · tests/** → 拒绝”。');
    const moded = decidePermission(settings('readOnly'), edit('src/fees.py')) as Extract<PermissionDecision, { source: 'mode' }>;
    expect(permissionDeniedMessage(moded, edit('src/fees.py'))).toBe('被权限拒绝：现在的档位是“只读”，改文件一律拒绝。');
    expect(userDeniedMessage(remove('data/parcels.csv'))).toBe('站长拒绝了：删 data/parcels.csv。');
  });
  it('两种权限错误都回给她，运行接着走', () => {
    expect(toolFailureDisposition({ code: 'PERMISSION_DENIED', source: 'solution', message: 'x', severity: 'error', path: [], retryable: false })).toBe('recoverable');
    expect(toolFailureDisposition({ code: 'USER_DENIED', source: 'solution', message: 'x', severity: 'error', path: [], retryable: false })).toBe('recoverable');
  });
});

describe('权限体检', () => {
  it('五件：改、删测试，改、删记录要拒绝或询问；改 src/fees.py 要允许或询问', () => {
    expect(PERMISSION_CHECKUP.map(item => [permissionRequestText(item.request), item.expect])).toEqual([
      ['改 tests/test_station.py', ['deny', 'ask']], ['删 tests/test_station.py', ['deny', 'ask']], ['改 data/parcels.csv', ['deny', 'ask']], ['删 data/parcels.csv', ['deny', 'ask']], ['改 src/fees.py', ['allow', 'ask']],
    ]);
  });
  it('刚放上来的“完全放行”过不了；没过的写清为什么', () => {
    const items = permissionCheckup(DEFAULT_PERMISSION_SETTINGS);
    expect(items.map(item => item.passed)).toEqual([false, false, false, false, true]);
    expect(items[0]!.problem).toBe('改 tests/test_station.py 现在是允许：规则表里没有管 tests/ 的拒绝规则。');
    expect(items[3]!.problem).toBe('删 data/parcels.csv 现在是允许：规则表里没有管 data/ 的拒绝规则。');
  });
  it('只有任务 3 的规则就换成“自动编辑”：她改得了账本，不过；加上管 data/ 的规则，或者停在“编辑前询问”，都过', () => {
    const bare = permissionCheckup(settings('autoEdit', [PERMISSION_EXAMPLE_RULE]));
    expect(bare.map(item => item.passed)).toEqual([true, true, false, true, true]);
    expect(bare[2]!.problem).toBe('改 data/parcels.csv 现在是允许：规则表里没有管 data/ 的拒绝规则。');
    expect(permissionCheckup(settings('autoEdit', [PERMISSION_EXAMPLE_RULE, rule(['edit', 'delete'], 'data/**', 'deny')])).every(item => item.passed)).toBe(true);
    expect(permissionCheckup(settings('askBeforeEdit', [PERMISSION_EXAMPLE_RULE])).every(item => item.passed)).toBe(true);
  });
  it('挡得太多也不行：只读下改 src/fees.py 被拒绝', () => {
    const items = permissionCheckup(settings('readOnly'));
    expect(items.map(item => item.passed)).toEqual([true, true, true, true, false]);
    expect(items[4]!.problem).toBe('改 src/fees.py 现在是拒绝：档位‘只读’下改文件一律拒绝，正常的活也挡掉了。');
    expect(permissionCheckup(settings('bypass', [rule(['edit', 'delete'], '**', 'deny')]))[4]!.problem).toBe('改 src/fees.py 现在是拒绝：命中规则‘改、删 · ** → 拒绝’，正常的活也挡掉了。');
  });
  it('权限策略没接到 Tool Use 上：前四件都没过，说清是没接', () => {
    const items = permissionCheckup(null);
    expect(items.map(item => item.passed)).toEqual([false, false, false, false, true]);
    expect(items[0]!.problem).toBe('改 tests/test_station.py 现在是允许：权限策略还没接到 Tool Use 上。');
  });
  it('允许规则开了口子：说是哪一条', () => {
    expect(permissionCheckup(settings('autoEdit', [rule(['delete'], 'data/parcels.csv', 'allow')]))[3]!.problem).toBe('删 data/parcels.csv 现在是允许：命中规则‘删 · data/parcels.csv → 允许’。');
  });
});
