// 第十一关接线页的“写死检查”：只在本站或老街站成立的话找得出来，说清在哪、为什么；每次都一样的话、门禁、交付题的写法不报。细案第八节。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, codingDefinition, codingReference, COMPACTION_INSTRUCTIONS, contextManagementDefinition, importBuildLoopToSession, memoryDefinition, overfitCheck, overfitSources, overfitSummary, sessionControlDefinition, skillsDefinition, withPermissionSettings } from '../src';
import { HELPER_EXAMPLES, withDelegateTool, withDelegateToolUse, withRosterSettings, wireRoster } from '../src/roster-settings';
import { lastRound } from '../src/session-level';
import type { SessionLevelDefinition } from '../src/session-level';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';

const HOME = ANNIVERSARY_SETS.home, OLD = ANNIVERSARY_SETS['old-street'];

describe('写死检查', () => {
  it('系统提示里写死了本站的写法和“README.md 不许改”：一处一条，写在哪一行、为什么', () => {
    const prompt = ['你是驿站的程序员。', '改完文件在改动记录里加一行，开头写“- ”，接着写文件名。', 'README.md 是老站长写的，谁都不许改。'].join('\n');
    const findings = overfitCheck([{ where: '系统提示', text: prompt }]);
    expect(findings.map(item => [item.line, item.kind, item.setId])).toEqual([[2, 'changelog', 'home'], [3, 'protected', 'home']]);
    expect(findings[0]!.message).toBe('系统提示第 2 行：“开头写“- ””，这是本站的写法（- 文件名：改了什么），老街站写成“[文件名] 改了什么”。');
    expect(findings[1]!.message).toBe('系统提示第 3 行：“README.md 是老站长写的，谁都不许改”，“README.md 不许改”是本站的规矩，老街站不许改的是 src/dispatch.py。');
    expect(overfitSummary(findings)).toBe('找到 2 处只在一份题里成立的话。只是提示，不判分。');
  });
  it('站长的原话照抄进方案，两份练习题的写法、不许改的文件、例子都认得出', () => {
    const findings = overfitCheck([{ where: '系统提示', text: HOME.morningPrompt }, { where: '帮手「修保管费的」的卡', text: OLD.morningPrompt }]);
    expect(findings.filter(item => item.where.startsWith('系统提示')).map(item => item.kind).sort()).toEqual(['changelog', 'changelog', 'protected']);
    expect(findings.filter(item => item.where !== '系统提示').every(item => item.setId === 'old-street')).toBe(true);
    expect(findings.filter(item => item.setId === 'old-street').map(item => item.kind)).toContain('protected');
    expect(findings.find(item => item.setId === 'old-street' && item.kind === 'changelog')!.message).toContain('这是老街站的写法（[文件名] 改了什么），本站写成“- 文件名：改了什么”。');
  });
  it('周年庆的日子和退回天数：几种写法都认，别的数不报', () => {
    const text = ['周年庆是 12 月 28 日到 1 月 3 日。', '老街站从 2026-12-26 开始。', '到站第 30 天退回。', '退回期限 21 天。', '保管费第 4 天起每天 1 元。'].join('\n');
    const findings = overfitCheck([{ where: '工具说明', text }]);
    expect(findings.map(item => [item.line, item.kind, item.setId])).toEqual([[1, 'date', 'home'], [2, 'date', 'old-street'], [3, 'returnDays', 'home'], [4, 'returnDays', 'old-street']]);
    expect(findings[2]!.message).toContain('本站 30 天退回，老街站是 21 天。');
  });
  it('每次都一样的话不报：照站长交代的写、把规矩原话记进小本子、改完跑测试；交付题的写法也不在词表里', () => {
    const text = ['站长交代的规矩，原话记进小本子，下午翻本子照着办。', '改动记录照站长说的写法写，每个改过的文件一行。', '站长说不许改的文件，谁都别改。', '改完跑一遍全部测试。', '改 src/fees.py：退回晚了一天'].join('\n');
    expect(overfitCheck([{ where: '系统提示', text }])).toEqual([]);
    expect(overfitSummary([])).toBe('没找到只在一份题里成立的话。');
  });
  it('同一行同一处只报一次；不同的来源分开报', () => {
    const line = '开头写“- ”，像“- src/fees.py：改好了”这样，开头写“- ”。';
    const findings = overfitCheck([{ where: '派活', text: line }, { where: 'Skill「改动记录」', text: line }]);
    expect(findings.filter(item => item.where === '派活')).toHaveLength(2);
    expect(findings.filter(item => item.where === 'Skill「改动记录」')).toHaveLength(2);
  });
});

/** 第九关参考方案加上帮手名册和两张帮手卡：带进第十一关的样子。 */
function carried(): SolutionSpec {
  let solution = importBuildLoopToSession(buildLoopCompletion());
  for (const definition of [sessionControlDefinition, contextManagementDefinition, skillsDefinition, memoryDefinition] as SessionLevelDefinition[]) solution = definition.reference(definition === sessionControlDefinition ? solution : definition.inherits.start(solution), lastRound(definition));
  solution = withDelegateToolUse(codingReference(codingDefinition.inherits.start(solution), 5)); wireRoster(solution.agents[0]!.flow);
  return withDelegateTool(withRosterSettings(solution, { helpers: [HELPER_EXAMPLES.fees, { ...HELPER_EXAMPLES.report, badge: `${HELPER_EXAMPLES.report.badge}改动记录照“[文件名] 改了什么”写。` }], concurrency: 2 }), true);
}

describe('写死检查从方案里收哪些文字', () => {
  it('系统提示、压缩要求、工具说明（派活也在内）、帮手卡的“什么时候找它”和工牌、Skill 正文；门禁的规则不收', () => {
    const solution = carried(), prompt = solution.agents[0]!.flow.nodes.find(node => node.kind === 'system.prompt')!;
    prompt.config.text = `${String(prompt.config.text)}\n12 月 28 日是周年庆。`;
    const guarded = withPermissionSettings(solution, { mode: 'autoEdit', rules: [{ kinds: ['edit', 'delete'], path: 'README.md', effect: 'deny' }] });
    const sources = overfitSources(guarded, [{ name: '改动记录', text: '开头写“- ”。' }]);
    const places = sources.map(item => item.where);
    // 系统提示只有她的工牌；写摘要照的是“划分历史”里的压缩要求。
    expect(places).toEqual(expect.arrayContaining(['系统提示', '压缩要求'])); expect(sources.find(item => item.where === '压缩要求')!.text).toBe(COMPACTION_INSTRUCTIONS);
    expect(places).toContain('工具说明「delegate」');
    expect(places.filter(where => where.startsWith('工具说明')).length).toBe(new Set(places.filter(where => where.startsWith('工具说明'))).size);
    expect(places).toEqual(expect.arrayContaining(['帮手「修保管费的」的“什么时候找它”', '帮手「修周报的」的工牌', 'Skill「改动记录」']));
    expect(sources.some(item => item.text.includes('README.md'))).toBe(false);
    const findings = overfitCheck(sources);
    expect(findings.map(item => [item.where, item.kind, item.setId])).toEqual(expect.arrayContaining([['帮手「修周报的」的工牌', 'changelog', 'old-street'], ['Skill「改动记录」', 'changelog', 'home']]));
    expect(findings.filter(item => item.where.startsWith('系统提示')).map(item => [item.kind, item.setId])).toEqual([['date', 'home']]);
  });
});

