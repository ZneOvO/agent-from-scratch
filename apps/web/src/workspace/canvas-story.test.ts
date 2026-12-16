import { expect, it } from 'vitest';
import { CANVAS_SCENES, canvasReaction } from './canvas-story';
import type { CanvasSituation } from './canvas-story';

const at = (level: CanvasSituation['level'], change: Partial<CanvasSituation> = {}): CanvasSituation => ({ level, formal: false, running: false, modelCalls: 0, toolStarted: false, run: null, judgment: null, completed: false, ...change });
const completed = { status: 'completed', limitHit: false }, failed = { status: 'failed', limitHit: false };

it('每一关的开场和收尾各有一段', () => {
  expect(Object.values(CANVAS_SCENES).map(scene => [scene.opening, scene.closing])).toEqual([1, 2, 3, 4].map(level => [`level-0${level}/opening`, `level-0${level}/closing`]));
});

it('还没运行：只有第一关说一句到岗，别的关不出声', () => {
  expect(canvasReaction(at(1))).toBe('level-01/arrived');
  for (const level of [2, 3, 4] as const) expect(canvasReaction(at(level))).toBeNull();
});

it('运行中：先说开工；第三关工具开始执行、第四关第二次调用模型时换一句', () => {
  for (const level of [1, 2, 3, 4] as const) expect(canvasReaction(at(level, { running: true, modelCalls: 1 }))).toBe(`level-0${level}/start`);
  expect(canvasReaction(at(3, { running: true, modelCalls: 1, toolStarted: true }))).toBe('level-03/requested');
  expect(canvasReaction(at(4, { running: true, modelCalls: 2, toolStarted: true }))).toBe('level-04/second-call');
  // 运行中不看上一次的结果。
  expect(canvasReaction(at(1, { running: true, run: failed, judgment: 'failure' }))).toBe('level-01/start');
});

it('运行结束：完成、失败和用完调用次数各有各的话', () => {
  for (const level of [1, 2, 3, 4] as const) expect(canvasReaction(at(level, { run: completed }))).toBe(`level-0${level}/done`);
  expect(canvasReaction(at(1, { run: failed }))).toBe('level-01/failed');
  expect(canvasReaction(at(3, { run: failed }))).toBe('level-03/failed');
  expect(canvasReaction(at(2, { run: failed }))).toBeNull();
  expect(canvasReaction(at(4, { run: { status: 'failed', limitHit: true } }))).toBe('level-04/limit');
  expect(canvasReaction(at(4, { run: failed }))).toBeNull();
  expect(canvasReaction(at(1, { run: { status: 'cancelled', limitHit: false } }))).toBeNull();
});

it('评测以后：没通过、练习一轮通过、通关', () => {
  for (const level of [1, 2, 3, 4] as const) {
    expect(canvasReaction(at(level, { run: completed, judgment: 'failure' }))).toBe(`level-0${level}/rejected`);
    expect(canvasReaction(at(level, { formal: true, run: completed, judgment: 'success', completed: true }))).toBe(`level-0${level}/passed`);
  }
  expect(canvasReaction(at(2, { run: completed, judgment: 'success' }))).toBe('level-02/round-passed');
  // 正式题过了一道、还没通关：照常说运行完成那句。
  expect(canvasReaction(at(2, { formal: true, run: completed, judgment: 'success' }))).toBe('level-02/done');
  expect(canvasReaction(at(3, { run: completed, judgment: 'success' }))).toBe('level-03/done');
});
