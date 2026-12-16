// 第五关员工的反应：只看会话记录里真实发生的事。
import { expect, it } from 'vitest';
import { levelFivePage } from '../src/levels/session/level-05/page';
import type { SessionProgress } from '../src/levels/session/page';

interface Sketch { round?: number; wiringDone?: boolean; status?: string; purpose?: string; report?: 'passed' | 'not_passed'; other?: boolean; inputs?: { kind: string; effective?: boolean }[]; saved?: boolean; earlier?: boolean; noRun?: boolean }
/** 只填反应用得到的字段。 */
function progress(sketch: Sketch): SessionProgress {
  const runId = 'run-now', groups = [...(sketch.earlier ? [{ runId: 'run-before' }] : []), ...(sketch.saved ? [{ runId }] : [])];
  return {
    round: sketch.round ?? 2, wiringDone: sketch.wiringDone ?? true, status: null,
    archive: { session: { agentSessionId: 'a' }, history: { groups }, inputs: (sketch.inputs ?? [{ kind: 'initial' }]).map(input => ({ kind: input.kind, consumedByRunId: runId, effectiveCallId: input.effective ? 'call-1' : null })) },
    state: { run: sketch.noRun ? null : { connection: { runId, agentSessionId: sketch.other ? 'b' : 'a' }, status: sketch.status ?? 'running', ...(sketch.purpose ? { purpose: sketch.purpose } : {}) } },
    report: sketch.report ? { status: sketch.report } : null,
  } as unknown as SessionProgress;
}
const reaction = (sketch: Sketch) => levelFivePage.story!.reaction(progress(sketch));

it('第五关有开场和收尾', () => {
  expect(levelFivePage.story).toMatchObject({ opening: 'level-05/opening', closing: 'level-05/closing' });
});

it('没有运行、运行的是别的会话、或者不是带任务的运行：不出声', () => {
  expect(reaction({ noRun: true })).toBeNull();
  expect(reaction({ other: true })).toBeNull();
  expect(reaction({ purpose: 'manual' })).toBeNull();
});

it('运行中：开工、看到上次的记录、补充生效、接着做下一任务', () => {
  expect(reaction({})).toBe('level-05/start');
  // 第二轮还没有“载入历史”，之前存下的对话带不进来。
  expect(reaction({ round: 2, earlier: true })).toBe('level-05/start');
  expect(reaction({ round: 3, wiringDone: false, earlier: true })).toBe('level-05/start');
  expect(reaction({ round: 3, earlier: true })).toBe('level-05/loaded');
  expect(reaction({ round: 4, wiringDone: false, earlier: true })).toBe('level-05/loaded');
  // 补充还在排队时不算生效。
  expect(reaction({ round: 4, inputs: [{ kind: 'initial' }, { kind: 'supplement' }] })).toBe('level-05/start');
  expect(reaction({ round: 4, inputs: [{ kind: 'initial' }, { kind: 'supplement', effective: true }] })).toBe('level-05/supplement');
  expect(reaction({ round: 5, earlier: true, inputs: [{ kind: 'followUp' }] })).toBe('level-05/next-task');
});

it('运行结束：存下了才说记进本子，停止说停下了', () => {
  expect(reaction({ status: 'completed', saved: true })).toBe('level-05/saved');
  expect(reaction({ status: 'completed' })).toBeNull();
  expect(reaction({ status: 'cancelled', saved: true })).toBe('level-05/stopped');
  expect(reaction({ status: 'failed' })).toBeNull();
});

it('评测结果优先', () => {
  expect(reaction({ status: 'completed', saved: true, report: 'passed' })).toBe('level-05/passed');
  expect(reaction({ status: 'completed', saved: true, report: 'not_passed' })).toBe('level-05/rejected');
});
