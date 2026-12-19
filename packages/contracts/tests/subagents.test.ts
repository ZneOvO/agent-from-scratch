// 第十关的帮手：帮手卡的上限和不能给的钥匙、名册接在系统提示后面的样子、派活单怎么读、帮手开头的消息、交回的格式、两道门禁怎么叠。
import { describe, expect, it } from 'vitest';
import {
  delegateArguments, HelperCardSchema, HelperCopySchema, helperActionText, helperMergeText, helperDeniedMessage, helperDoneValue, helperFailedValue, helperFailureText, helperFirstMessages, helperOffersAlwaysAllow, helperPermissionQuestion,
  helperReturnText, helperRuleAdditions, RosterSchema, rosterKeyProblems, rosterText, stackedPermission, SUBAGENT_LIMITS, toolFailureDisposition, withRoster
} from '../src/index';
import type { HelperCard, HelperRun, PermissionRequest, PermissionSettings } from '../src/index';

const card = (extra: Partial<HelperCard> = {}): HelperCard => ({ name: '读意见簿的', when: '要读意见簿的时候', badge: '你是驿站的帮手，只读意见簿。', keys: ['read_file'], permissions: { mode: 'readOnly', rules: [] }, maxModelCalls: 6, ...extra });
const edit = (path: string): PermissionRequest => ({ tool: 'edit_file', kind: 'edit', path });
const read = (path: string): PermissionRequest => ({ tool: 'read_file', kind: 'read', path });
const settings = (mode: PermissionSettings['mode'], rules: PermissionSettings['rules'] = []): PermissionSettings => ({ mode, rules });

describe('帮手卡和名册', () => {
  it('名字、什么时候找它、工牌都要写，各有字数上限；电话次数 1 到 10', () => {
    const valid = (extra: Partial<HelperCard>) => HelperCardSchema.safeParse(card(extra)).success;
    expect([valid({}), valid({ name: '' }), valid({ name: '一二三四五六七八九十十一' }), valid({ name: '一二三四五六七八九十十一十二' }), valid({ when: '字'.repeat(81) }), valid({ badge: '字'.repeat(1001) }), valid({ maxModelCalls: 0 }), valid({ maxModelCalls: 11 })]).toEqual([true, false, true, false, false, false, false, false]);
  });
  it('派活、记、改、划这几把钥匙不能给帮手；钥匙不能重复', () => {
    const issues = (keys: string[]) => HelperCardSchema.safeParse(card({ keys })).error?.issues.map(issue => issue.message) ?? [];
    expect(issues(['delegate'])).toEqual(['钥匙里不能有 delegate：帮手不能再派帮手。']);
    expect(issues(['remember'])).toEqual(['钥匙里不能有 remember：小本子只记站长亲口说的，帮手不能记。']);
    expect(issues(['read_file', 'read_file'])).not.toEqual([]);
  });
  it('名册最多 6 张卡，名字不能重；同时几个 1 到 3', () => {
    const valid = (helpers: HelperCard[], concurrency: number) => RosterSchema.safeParse({ helpers, concurrency }).success;
    expect([valid([card()], 1), valid([card(), card()], 1), valid([card()], 0), valid([card()], 3), valid([card()], 4), valid(Array.from({ length: 7 }, (_, index) => card({ name: `帮手${index}` })), 1)]).toEqual([true, false, false, true, false, false]);
  });
  it('钥匙只能从她勾了的执行工具里挑：没勾的写明是哪张卡哪把钥匙', () => {
    const roster = { helpers: [card({ keys: ['read_file', 'edit_file'] })], concurrency: 1 };
    expect(rosterKeyProblems(roster, ['read_file', 'delegate'])).toEqual([{ helper: '读意见簿的', key: 'edit_file', message: '帮手「读意见簿的」的钥匙里有 edit_file，她的执行工具里没有勾这一样。' }]);
    expect(rosterKeyProblems(roster, ['read_file', 'edit_file'])).toEqual([]);
  });
  it('名册接在系统提示后面：每个帮手一行，名字和什么时候找它', () => {
    const roster = { helpers: [card(), card({ name: '查账的', when: '要对账的时候' })] };
    expect(rosterText(roster)).toBe('可以派活的帮手（用“派活”工具）：\n- 读意见簿的：要读意见簿的时候\n- 查账的：要对账的时候');
    expect(withRoster('你是驿站的员工。', roster)).toBe(`你是驿站的员工。\n\n${rosterText(roster)}`);
    expect(withRoster(undefined, roster)).toBe(rosterText(roster));
  });
});

describe('派活单', () => {
  it('helper 和 task 要写，memories 可以不写；多写别的参数、task 空着都不成', () => {
    expect(delegateArguments('{"helper":" 读意见簿的 ","task":"读东门的","memories":["m1","m1"," m2"]}')).toEqual({ helper: '读意见簿的', task: '读东门的', memories: ['m1', 'm2'] });
    expect(delegateArguments('{"helper":"读意见簿的","task":"读"}')).toEqual({ helper: '读意见簿的', task: '读', memories: [] });
    expect([delegateArguments('{"helper":"读意见簿的","task":"  "}'), delegateArguments('{"helper":"读意见簿的"}'), delegateArguments('{"helper":"读意见簿的","task":"读","extra":1}'), delegateArguments('{"helper":"读意见簿的","task":"读","memories":"m1"}'), delegateArguments('不是 JSON')]).toEqual([null, null, null, null, null]);
  });
  it('派活单本身的错误都可恢复：回给她，运行接着走', () => {
    for (const code of ['NO_ROSTER', 'UNKNOWN_HELPER', 'TASK_TOO_LONG', 'TOO_MANY_MEMORIES', 'MEMORY_NOT_FOUND', 'HELPER_LIMIT', 'NO_BUDGET']) expect(toolFailureDisposition({ code, message: '', source: 'solution', retryable: false, severity: 'error', path: [] })).toBe('recoverable');
  });
});

describe('帮手干活和交回', () => {
  it('帮手开头的消息只有工牌、派活单和点名带上的记忆原文', () => {
    expect(helperFirstMessages(card(), '读东门的意见簿。', [])).toEqual([{ role: 'system', content: '你是驿站的帮手，只读意见簿。' }, { role: 'user', content: '读东门的意见簿。' }]);
    expect(helperFirstMessages(card(), '读东门的。', [{ id: 'm3', content: '周报写到\n五点前' }])[1]).toEqual({ role: 'user', content: '读东门的。\n\n她派活时带给你的站长习惯（原文）：\n- [m3] 周报写到 五点前' });
  });
  it('交回超过上限截掉，注明后面还有多少字', () => {
    expect(helperReturnText('  好了。 ')).toBe('好了。');
    expect(helperReturnText('字'.repeat(SUBAGENT_LIMITS.returnCodePoints + 5))).toBe(`${'字'.repeat(1500)}\n（后面还有 5 字，交回最多 1500 字，截掉了。）`);
  });
  it('办完和没办成的格式；原因只有几种', () => {
    expect(helperDoneValue('读意见簿的', '三条要紧的。', { 电话: 2, 工具: 1 }, 812)).toEqual({ 帮手: '读意见簿的', 状态: '办完', 交回: '三条要紧的。', 用了: { 电话: 2, 工具: 1 }, 工作台最多: 812 });
    expect(helperFailedValue('读意见簿的', { kind: 'ownCalls', limit: 6 }, ['read_file 意见簿/东门.txt'], { 电话: 6, 工具: 5 })).toEqual({ 帮手: '读意见簿的', 状态: '没办成', 原因: '电话次数用完（6 次）', 做过: ['read_file 意见簿/东门.txt'], 用了: { 电话: 6, 工具: 5 } });
    expect([helperFailureText({ kind: 'totalCalls' }), helperFailureText({ kind: 'window' }), helperFailureText({ kind: 'timeout' }), helperFailureText({ kind: 'error', tool: 'read_file', code: 'OUTSIDE_PROJECT' })]).toEqual(['总次数用完', '工作台放不下', '超时', '出错：read_file OUTSIDE_PROJECT']);
    expect([helperActionText('read_webpage', { url: 'https://example.com/' }), helperActionText('read_file', { path: 'a.txt' }), helperActionText('run_tests', {})]).toEqual(['read_webpage https://example.com/', 'read_file a.txt', 'run_tests']);
  });
  it('“以后都允许”加的规则按帮手卡归拢，运行结束后写进卡里', () => {
    const rule = { kinds: ['edit' as const], path: 'src/report.py', effect: 'allow' as const };
    expect(helperRuleAdditions([{ helper: '修周报的', addedRules: [rule] }, { helper: '查账的', addedRules: [] }] as unknown as HelperRun[])).toEqual([{ helper: '修周报的', rule }]);
  });
});

describe('工作副本和合并写进结果', () => {
  const changes = [{ path: 'src/fees.py', before: 'a', after: 'b', lines: [15, 18] as [number, number] }];
  it('办完多“改了”“合并”；没办成写“改过”；读书的帮手没有这几项', () => {
    expect(helperDoneValue('修保管费的', '好了', { 电话: 2, 工具: 1 }, null, { merge: 'merged', changes, conflicts: [] })).toEqual({ 帮手: '修保管费的', 状态: '办完', 交回: '好了', 用了: { 电话: 2, 工具: 1 }, 改了: ['src/fees.py'], 合并: '已合并' });
    expect(helperDoneValue('修保管费的', '好了', { 电话: 1, 工具: 0 }, null, { merge: 'none', changes: [], conflicts: [] })).toMatchObject({ 改了: [], 合并: '没有改动' });
    expect(helperDoneValue('读书的', '好了', { 电话: 1, 工具: 0 }, null)).not.toHaveProperty('合并');
    expect(helperFailedValue('修保管费的', { kind: 'timeout' }, [], { 电话: 1, 工具: 1 }, { merge: 'discarded', changes, conflicts: [] })).toMatchObject({ 改过: ['src/fees.py'] });
    expect(helperFailedValue('修保管费的', { kind: 'timeout' }, [], { 电话: 1, 工具: 0 }, { merge: 'discarded', changes: [], conflicts: [] })).not.toHaveProperty('改过');
  });
  it('冲突写文件和行；一行写“第 n 行”，整个文件写“整个文件”', () => {
    expect(helperMergeText({ merge: 'conflict', changes, conflicts: [{ path: 'src/fees.py', lines: [15, 18], ours: 'x', theirs: 'y' }] })).toBe('冲突，没合并：src/fees.py 第 15–18 行两边都改了');
    expect(helperMergeText({ merge: 'conflict', changes, conflicts: [{ path: 'a.py', lines: [3, 3], ours: 'x', theirs: 'y' }, { path: 'b.py', lines: null, ours: null, theirs: 'y' }] })).toBe('冲突，没合并：a.py 第 3 行两边都改了；b.py 整个文件两边都改了');
  });
  it('运行记录里的副本照格式检查', () => {
    expect(HelperCopySchema.safeParse({ takenAt: 0, mergedAt: null, merge: 'open', changes: [], conflicts: [] }).success).toBe(true);
    expect(HelperCopySchema.safeParse({ takenAt: 0, mergedAt: null, merge: 'half', changes: [], conflicts: [] }).success).toBe(false);
  });
});

describe('门禁怎么叠', () => {
  it('取更严的：拒绝 > 询问 > 允许；一样严算她的', () => {
    expect(stackedPermission(settings('autoEdit'), settings('readOnly'), edit('src/a.py'))).toMatchObject({ effect: 'deny', source: 'stacked', whose: 'helper' });
    expect(stackedPermission(settings('readOnly'), settings('bypass'), edit('src/a.py'))).toMatchObject({ effect: 'deny', source: 'stacked', whose: 'her' });
    expect(stackedPermission(settings('autoEdit'), settings('askBeforeEdit'), edit('src/a.py'))).toMatchObject({ effect: 'ask', whose: 'helper' });
    expect(stackedPermission(settings('autoEdit'), settings('autoEdit'), edit('src/a.py'))).toMatchObject({ effect: 'allow', whose: 'her' });
  });
  it('她没接权限设置：她那道只有平台边界，帮手卡说了算', () => {
    expect(stackedPermission(null, settings('readOnly'), edit('src/a.py'))).toMatchObject({ effect: 'deny', whose: 'helper' });
    expect(stackedPermission(null, settings('readOnly'), read('src/a.py'))).toMatchObject({ effect: 'allow' });
  });
  it('平台边界在两道之前就挡', () => {
    expect(stackedPermission(settings('bypass'), settings('bypass'), read('../公告栏/周报.txt'))).toMatchObject({ effect: 'deny', source: 'boundary' });
  });
  it('拒绝的话写明是谁的门禁；帮手卡要问的确认卡写明是哪个帮手，有“以后都允许”', () => {
    const helperDenied = stackedPermission(settings('autoEdit'), settings('readOnly'), edit('src/a.py'));
    if (helperDenied.source !== 'stacked') throw Error('expected stacked');
    expect(helperDeniedMessage('读意见簿的', helperDenied, edit('src/a.py'))).toBe('被帮手「读意见簿的」的门禁拒绝：现在的档位是“只读”，改文件一律拒绝。');
    const asking = stackedPermission(settings('autoEdit'), settings('askBeforeEdit'), edit('src/report.py'));
    expect(helperOffersAlwaysAllow(asking, settings('askBeforeEdit'))).toBe(true);
    expect(helperPermissionQuestion('run-1', 'h1', '修周报的', edit('src/report.py'), asking, settings('askBeforeEdit'))).toEqual({ runId: 'run-1', toolCallId: 'h1', tool: 'edit_file', kind: 'edit', path: 'src/report.py', text: '帮手「修周报的」想改 src/report.py。', rule: null, alwaysRule: { kinds: ['edit'], path: 'src/report.py', effect: 'allow' }, helper: '修周报的' });
    // 是她那道要问：加进帮手卡也改不了结果，不出“以后都允许”。
    const hers = stackedPermission(settings('askBeforeEdit'), settings('autoEdit'), edit('src/report.py'));
    expect(helperPermissionQuestion('run-1', 'h1', '修周报的', edit('src/report.py'), hers, settings('autoEdit')).alwaysRule).toBeNull();
  });
});
