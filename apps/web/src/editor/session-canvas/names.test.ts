// 上下文那几个组件叫什么：有中文名，和主流程重名的分得清；没接好、接错了，说得清楚。
import { expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { compile } from '../../../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../../../packages/capabilities/src';
import { sessionRoundReference } from '../../../../../packages/levels/src/session-control';
import { solvedBuildLoop } from '../../../../../tests/fixtures/level04/solved';
import { compactionAdvance, compactionDefinition, compactionReference } from '../../../../../tests/fixtures/session-level/compaction';
import { componentNames, loopDiagnosticText } from './names';

const registry = createCapabilityRegistry(), passed = sessionRoundReference(solvedBuildLoop(), 5);
const check = (solution: SolutionSpec) => compile(solution, compactionDefinition.rules(5, 6, solution), registry, { fixedInput: compactionDefinition.fixedInput('notice', '任务', 6) });

it('组件都是中文名；组件群里重名的学过的组件标上“压缩”', () => {
  const names = componentNames(compactionReference(passed, 4));
  expect(Object.fromEntries(Object.entries(names).filter(([id]) => /^(context|compact)-/.test(id)))).toEqual({ 'context-check': '检查用量', 'compact-split': '划分历史', 'compact-call': 'LLM Call · 压缩', 'compact-update': '应用摘要' });
});
it('压缩那一串没接好：编译查出来的写成哪张卡的哪个口，主流程不受影响', () => {
  const solution = compactionAdvance(passed, 2), result = check(solution);
  expect(result.ok).toBe(true); expect(result.diagnostics.map(item => loopDiagnosticText(item, solution))).toContain('“LLM Call · 压缩”的“消息列表”还没接线。');
  expect(check(compactionReference(passed, 2)).diagnostics).toEqual([]);
});
it('组件群的问题都有中文说明', () => {
  const solution = compactionReference(passed, 2);
  for (const code of ['GROUP_ENTRY', 'GROUP_EXIT', 'GROUP_MODEL_CALL', 'GROUP_OLD_CONTENT', 'GROUP_TASK_INPUT']) { const text = loopDiagnosticText({ code, message: 'raw english', nodeId: 'compact-call', path: ['inputs', 'messages'] }, solution); expect(text).toMatch(/[一-鿿]/); expect(text).not.toContain('这里有个问题'); }
});
