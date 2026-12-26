// 问题清单和前后对照的记录：画布关、会话关都用，这里只测规则。
import { expect, it } from 'vitest';
import { circled, problemStates } from './problems';
import type { GuideProblem } from './problems';
import { outputText, readTrials, TRIAL_TEXT_LIMIT, trialRun, withTrial } from './trials';

const problems: GuideProblem[] = [
  { id: 'who', text: '她不知道自己是谁', appears: { after: 1 }, solvedBy: 2 },
  { id: 'fetch', text: '说了要用工具，没有工具去取', appears: { task: 3, step: 'run' }, solvedBy: 4, notes: [{ after: 2, text: '还没给目录' }] },
  { id: 'half', text: '目录给她了，还得她会用', appears: { after: 0 }, solvedBy: 3, notes: [{ after: 2, text: '目录给她了，还得她会用' }] },
  { id: 'next', text: '取回的资料她自己没看过', appears: { after: 4 }, later: '第四关再说' },
];
const at = (task: number, done = false, ticked: string[] = []) => problemStates(problems, { task, done, ticked: new Set(ticked) });
const brief = (list: ReturnType<typeof at>) => list.map(item => `${item.number}${item.state}${item.note ? `:${item.note}` : ''}`);

it('问题清单：任务做完以后出现，中途冒出的看那一步做到没有；做完哪个任务划掉哪条', () => {
  expect(brief(at(1))).toEqual(['3open']);
  expect(brief(at(1, true))).toEqual(['1open', '3open']);
  expect(brief(at(2))).toEqual(['1open', '3open']);
  expect(brief(at(2, true))).toEqual(['1solved', '3open:目录给她了，还得她会用']);
  expect(brief(at(3))).toEqual(['1solved', '3open:目录给她了，还得她会用']);
  expect(brief(at(3, false, ['run']))).toEqual(['1solved', '2open:还没给目录', '3open:目录给她了，还得她会用']);
  expect(brief(at(4))).toEqual(['1solved', '2open:还没给目录', '3solved']);
  expect(brief(at(5))).toEqual(['1solved', '2solved', '3solved', '4later:第四关再说']);
  expect(circled(1) + circled(3) + circled(21)).toBe('①③(21)');
});

it('对照的记录：每封信只记最早那次；坏的记录、以前存的“跳过了”都不认，跑过就换成真的那次；回答太长只留开头', () => {
  let state = withTrial({ other: 1 }, 'badge', { runId: 'run-1', text: '我是 AI 助手' });
  state = withTrial(state, 'badge', { runId: 'run-2', text: '我叫小龙' });
  state = { ...state, trials: { ...state.trials as object, count: { skipped: true } } };
  expect(readTrials(state)).toEqual({ badge: { runId: 'run-1', text: '我是 AI 助手' } }); expect(readTrials(withTrial(state, 'count', { runId: 'run-3', text: '两封' })).count).toEqual({ runId: 'run-3', text: '两封' });
  expect(trialRun(state, 'badge')?.runId).toBe('run-1'); expect(trialRun(state, 'count')).toBeNull(); expect(trialRun(state, 'form')).toBeNull();
  expect(state.other).toBe(1);
  expect(readTrials({ trials: { a: 3, b: { runId: 1 }, c: { runId: 'x', text: 'y' } } })).toEqual({ c: { runId: 'x', text: 'y' } });
  expect(readTrials({ trials: [] })).toEqual({});
  const long = withTrial({}, 'long', { runId: 'r', text: '字'.repeat(TRIAL_TEXT_LIMIT + 10) });
  expect(trialRun(long, 'long')?.text.length).toBe(TRIAL_TEXT_LIMIT);
  expect(outputText({ text: '回信' })).toBe('回信');
  expect(outputText({ toolResults: [{ ok: true }] })).toContain('"toolResults"');
  expect(outputText(undefined)).toBe('');
});
