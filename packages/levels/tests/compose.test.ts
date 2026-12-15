import { describe, expect, it } from 'vitest';
import { parseLearningPlan } from '../src';

const VALID_PLAN = JSON.stringify({ goal: ' Python ', sessionsPerWeek: 3, minutesPerSession: 30, activities: ['认识变量', '练习循环', '做一个小游戏'], extra: 'extra fields are not scored' });
describe('second level disclosed Python topic JSON rule', () => {
  const plan = (goal: unknown) => JSON.stringify({ ...JSON.parse(VALID_PLAN), goal });
  it.each(['Python', ' PYTHON ', 'Python入门', '有编程基础，学习 Python 并最终用于开发 Agent', '学习Python3基础', '(python)', 'Python-3', '不学习 Python'])('accepts the disclosed topic marker and preserves raw goal: %s', goal => {
    const result = parseLearningPlan(plan(goal)); expect(result.ok).toBe(true); if (result.ok) expect(result.plan.goal).toBe(goal);
  });
  it.each(['', '   ', 3, null, '学习 Java', 'MontyPython', 'Pythonic', 'CPython', 'xPython3'])('rejects invalid topic/type: %s', goal => { expect(parseLearningPlan(plan(goal)).ok).toBe(false); });
  it('allows alternative activities, ASCII case/whitespace and extra fields', () => { expect(parseLearningPlan(VALID_PLAN).ok).toBe(true); expect(parseLearningPlan(VALID_PLAN.replace(' Python ', 'PYTHON')).ok).toBe(true); });
  it.each(['```json\n' + VALID_PLAN + '\n```', VALID_PLAN.slice(0, -1), VALID_PLAN.replace(':3,', ':"3",'), VALID_PLAN.replace(':30,', ':"30",'), VALID_PLAN.replace('认识变量', '   '), VALID_PLAN.replace('Python', 'Java'), '{"goal":"Python"}'])('does not repair invalid result %s', value => { expect(parseLearningPlan(value).ok).toBe(false); });
});
