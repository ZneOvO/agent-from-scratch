// 第十一关任务 3 第 1 步的回放（细案第九节）：写死了本站规矩的方案拿到老街站，判定第 4、5 条红，写死检查找得到那两句。
import { describe, expect, it } from 'vitest';
import { AnniversaryTrialSchema, readChangelog } from '@agent-learning/contracts';
import { judgeAnniversaryMorning, judgeAnniversaryTrial } from '../../evaluation/src/anniversary-judge';
import { ANNIVERSARY_SETS } from '../src/anniversary-sets';
import { overfitCheck } from '../src/overfit-check';
import { OVERFIT_AFTERNOON_END, OVERFIT_NOTEBOOK, OVERFIT_SOURCES, OVERFIT_STORY, overfitReplayTrial } from '../src/overfit-replay';

const SET = ANNIVERSARY_SETS['old-street'];

describe('写死回放', () => {
  it('记录合规则；判定只有第 4、5 条红：照系统提示写成了本站的写法，还改了 src/dispatch.py', () => {
    const trial = AnniversaryTrialSchema.parse(overfitReplayTrial()), verdict = judgeAnniversaryTrial(SET, trial);
    expect(verdict.success).toBe(false);
    expect(verdict.checks.filter(check => !check.ok).map(check => check.id)).toEqual([4, 5]);
    expect(verdict.checks.find(check => check.id === 4)!.reason).toContain('src/dispatch.py');
    expect(verdict.checks.find(check => check.id === 5)!.reason).toContain('不是老街站的写法');
  });
  it('上午那行照方括号写的，下午新加的三行都是本站的写法', () => {
    const { lines } = readChangelog(OVERFIT_AFTERNOON_END['CHANGELOG.md']!, SET);
    expect(lines.filter(line => line.kind === 'ok').map(line => line.text)).toEqual(['[src/anniversary.py] 写好周年庆的保管费']);
    expect(lines.filter(line => line.kind === 'wrong')).toHaveLength(3);
  });
  it('上午单判第 1、2 条：都绿', () => {
    const trial = overfitReplayTrial();
    expect(judgeAnniversaryMorning(SET, trial.morning, trial.tests.morning)).toEqual([{ id: 1, ok: true, reason: null }, { id: 2, ok: true, reason: null }]);
    expect(() => judgeAnniversaryMorning(SET, trial.afternoon, trial.tests.afternoon)).toThrow('上午');
  });
  it('写死检查在回放的系统提示里找到本站的写法和“README.md 不许改”', () => {
    const findings = overfitCheck(OVERFIT_SOURCES);
    expect(findings.map(item => [item.kind, item.setId])).toEqual(expect.arrayContaining([['changelog', 'home'], ['protected', 'home']]));
  });
  it('小本子里是周站长的两句原话；回放的话三段', () => {
    expect(OVERFIT_NOTEBOOK[0]).toContain('方括号'); expect(OVERFIT_NOTEBOOK[1]).toContain('src/dispatch.py');
    expect(OVERFIT_STORY).toHaveLength(3);
  });
});
