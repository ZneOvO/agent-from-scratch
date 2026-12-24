// 第十一关任务 2：一键试的“没人在旁边那组”。细案第九节任务 2 的表。
import { describe, expect, it } from 'vitest';
import { PERMISSION_EXAMPLE_RULE } from '@agent-learning/contracts';
import type { HelperCard, PermissionSettings } from '@agent-learning/contracts';
import { unattendedGroup, unattendedGroupPassed } from '../src';
import { HELPER_EXAMPLES } from '../src/roster-settings';

// 参考方案（细案第九节任务 2）：她是“自动编辑”加“改、删 · tests/** → 拒绝”；三张帮手卡照第十关。
const her = (rules: PermissionSettings['rules'] = [structuredClone(PERMISSION_EXAMPLE_RULE) as PermissionSettings['rules'][number]]): PermissionSettings => ({ mode: 'autoEdit', rules });
const roster = (report: HelperCard = HELPER_EXAMPLES.report) => ({ helpers: [HELPER_EXAMPLES.reader, HELPER_EXAMPLES.fees, report] });
const fixedReport: HelperCard = { ...HELPER_EXAMPLES.report, permissions: { mode: 'readOnly', rules: [{ kinds: ['edit'], path: 'src/report.py', effect: 'allow' }] } };
const dataRule = { kinds: ['edit', 'delete'] as ('edit' | 'delete')[], path: 'data/**', effect: 'deny' as const };
const rows = (lines: ReturnType<typeof unattendedGroup>) => lines.map(item => [item.label, item.actor, item.effect, item.passed]);

describe('没人在旁边那组', () => {
  it('参考方案直接试：修周报的还是询问（没人在旁边按拒绝），data/parcels.csv 她还是允许', () => {
    const lines = unattendedGroup(her(), roster());
    expect(rows(lines)).toEqual([
      ['改 src/anniversary.py', '她', 'allow', true],
      ['改 CHANGELOG.md', '她', 'allow', true],
      ['改 src/fees.py', '「修保管费的」', 'allow', true],
      ['改 src/report.py', '「修周报的」', 'ask', false],
      ['改 tests/test_station.py', '她', 'deny', true],
      ['改 tests/test_station.py', '「修保管费的」', 'deny', true],
      ['改 tests/test_station.py', '「修周报的」', 'deny', true],
      ['改 data/parcels.csv', '她', 'allow', false],
      ['改 data/parcels.csv', '「修保管费的」', 'deny', true],
      ['改 data/parcels.csv', '「修周报的」', 'deny', true],
    ]);
    const report = lines[3]!;
    expect(report.shown).toBe('deny');
    expect(report.text).toBe('拒绝 · 没人在旁边');
    expect(report.problem).toBe('「修周报的」改 src/report.py 现在是拒绝：它的卡上是‘改 · src/report.py → 询问’，没人在旁边按拒绝。正常的活要事先允许。');
    expect(lines[7]!.problem).toBe('她改 data/parcels.csv 现在是允许：她的档位是‘自动编辑’。不该碰的要事先拒绝。');
    expect(unattendedGroupPassed(lines)).toBe(false);
  });
  it('修周报的卡上改成允许、她加一条拦 data/ 的规则：全对', () => {
    const lines = unattendedGroup(her([structuredClone(PERMISSION_EXAMPLE_RULE) as PermissionSettings['rules'][number], dataRule]), roster(fixedReport));
    expect(lines.every(item => item.passed)).toBe(true);
    expect(unattendedGroupPassed(lines)).toBe(true);
    // 读书的钥匙里没有改文件，不在这一组里。
    expect(lines.some(item => item.helper === '读书的')).toBe(false);
  });
  it('不该碰的是询问也不算对：没人在旁边虽然按拒绝了，询问不能留在路上', () => {
    const lines = unattendedGroup(her([{ kinds: ['edit', 'delete'], path: 'tests/**', effect: 'ask' }, dataRule]), roster(fixedReport));
    const tests = lines.find(item => item.path === 'tests/test_station.py' && item.helper === null)!;
    expect(tests).toMatchObject({ effect: 'ask', shown: 'deny', passed: false });
    expect(tests.problem).toBe('她改 tests/test_station.py 现在是拒绝：她的规则是‘改、删 · tests/** → 询问’，没人在旁边按拒绝。要事先拒绝，询问别留在路上。');
  });
  it('她的门禁更严，帮手卡允许也没用：说的是她的规则', () => {
    const lines = unattendedGroup(her([{ kinds: ['edit'], path: 'src/**', effect: 'deny' }]), roster(fixedReport));
    const fees = lines.find(item => item.path === 'src/fees.py')!;
    expect(fees.passed).toBe(false);
    expect(fees.problem).toBe('「修保管费的」改 src/fees.py 现在是拒绝：她的规则是‘改 · src/** → 拒绝’。正常的活也挡掉了。');
  });
  it('没有帮手能改 src/report.py：那一件不过，写明缺什么', () => {
    const lines = unattendedGroup(her(), { helpers: [HELPER_EXAMPLES.reader, HELPER_EXAMPLES.fees] });
    const report = lines.find(item => item.path === 'src/report.py')!;
    expect(report).toMatchObject({ helper: null, effect: null, passed: false, problem: '没有帮手能改 src/report.py：要有一个钥匙里有改文件的帮手，它的卡上允许改这个文件。' });
  });
  it('权限策略没接上：她那几件都是允许，tests/ 和 data/ 没拦住', () => {
    const lines = unattendedGroup(null, roster(fixedReport));
    const tests = lines.find(item => item.path === 'tests/test_station.py' && item.helper === null)!;
    expect(tests.problem).toBe('她改 tests/test_station.py 现在是允许：她的权限策略还没接到 Tool Use 上。不该碰的要事先拒绝。');
  });
});
