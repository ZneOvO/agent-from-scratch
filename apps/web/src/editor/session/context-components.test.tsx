// @vitest-environment jsdom
// 上下文的四个组件在会话编辑器里：有中文名、能接线、没接好时说得清楚。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import type { SolutionSpec } from '@agent-learning/contracts';
import { compile } from '../../../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../../../packages/capabilities/src';
import { sessionRoundReference } from '../../../../../packages/levels/src/session-control';
import { solvedBuildLoop } from '../../../../../tests/fixtures/level04/solved';
import { compactionAdvance, compactionDefinition, compactionReference, GROUP_WIRES } from '../../../../../tests/fixtures/session-level/compaction';
import { componentNames, loopDiagnosticText } from '../loop/names';
import { SessionKernelEditor, applySessionEditorCommand } from './index';

const registry = createCapabilityRegistry(), definitions = registry.listDefinitions(), passed = sessionRoundReference(solvedBuildLoop(3), 5);
const check = (solution: SolutionSpec) => compile(solution, compactionDefinition.rules(5, 6, solution), registry, { fixedInput: compactionDefinition.fixedInput('notice', '任务', 6) });
beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('组件、端口和设置都是中文；组件群里重名的学过的组件标上“压缩”', () => {
  const solution = compactionReference(passed, 4), names = componentNames(solution);
  expect(Object.fromEntries(Object.entries(names).filter(([id]) => /^(context|compact)-/.test(id)))).toEqual({ 'context-read': '读取上下文', 'context-check': '检查用量', 'compact-read': '读取上下文 · 压缩', 'compact-split': '划分历史', 'compact-prompt': '系统提示', 'compact-messages': '消息组装 · 压缩', 'compact-call': 'LLM Call · 压缩', 'compact-update': '更新上下文' });
  const view = render(<SessionKernelEditor solution={solution} definitions={definitions} scope={compactionDefinition.scope(solution, 4)} round={4} diagnostics={[]} onCommand={() => {}} />);
  const labels = (id: string) => [...view.container.querySelector(`[data-node-id="${id}"]`)!.querySelectorAll('.loop-port')].map(port => port.textContent);
  expect(labels('compact-split')).toEqual(['进入', '继续', '上下文', '旧内容', '近期内容']); expect(labels('compact-update')).toEqual(['进入', '继续', '摘要', '近期内容', '新的上下文']); expect(labels('context-check')).toEqual(['进入', '超过', '没超过', '用量']); expect(labels('context-read')).toEqual(['进入', '继续', '上下文']);
  expect(view.getByText('保留最近 600 token，不保留用户原话')).toBeTruthy(); expect(view.getByText('阈值：教学窗口的 80%')).toBeTruthy();
});
it('第 2 轮的 6 条数据线都能在编辑器里接上；没接好时列出来，主流程不受影响', () => {
  let solution = compactionAdvance(passed, 2); const wires = [...Object.entries(GROUP_WIRES).flatMap(([id, inputs]) => Object.entries(inputs).map(([port, ref]) => ({ id, port, ref })))]; expect(wires).toHaveLength(6);
  const before = check(solution); expect(before.ok).toBe(true); const props = () => ({ solution, definitions, scope: compactionDefinition.scope(solution, 2), round: 2, diagnostics: check(solution).diagnostics, onCommand: (command: Parameters<typeof applySessionEditorCommand>[2]) => { solution = applySessionEditorCommand(solution, { ...compactionDefinition.scope(solution, 2), definitions }, command) as SolutionSpec; } });
  const view = render(<SessionKernelEditor {...props()} />); expect(within(view.container.querySelector<HTMLElement>('.loop-connections')!).getByText('“划分历史”的“上下文”还没接线。')).toBeTruthy();
  for (const { id, port, ref } of wires) { if (ref.kind !== 'output') throw Error(); fireEvent.click(view.getByRole('button', { name: `${ref.nodeId} output ${ref.port}` })); fireEvent.click(view.getByRole('button', { name: `${id} input ${port}` })); view.rerender(<SessionKernelEditor {...props()} />); }
  const after = check(solution); expect(after.diagnostics).toEqual([]); expect(after.ok && after.program.groups).toHaveLength(1); expect(view.queryByText(/还没接线/)).toBeNull();
});
it('组件群的问题都有中文说明', () => {
  const solution = compactionReference(passed, 2);
  for (const code of ['GROUP_ENTRY', 'GROUP_EXIT', 'GROUP_MODEL_CALL', 'GROUP_OLD_CONTENT', 'GROUP_TASK_INPUT']) { const text = loopDiagnosticText({ code, message: 'raw english', nodeId: 'compact-messages', path: ['inputs', 'currentInput'] }, solution); expect(text).toMatch(/[一-鿿]/); expect(text).not.toContain('这里有个问题'); }
});
