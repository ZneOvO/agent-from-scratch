// 输入框上面排哪几条、各自能做什么（session-page-spec.md 第四节）。
import { expect, it } from 'vitest';
import type { SessionArchive } from '@agent-learning/contracts';
import { waitingRows } from './waiting-rows';

const input = (inputId: string, kind: string, state: string, more: object = {}) => ({ inputId, kind, state, text: inputId, sequence: 1, consumedByRunId: null, effectiveCallId: null, ...more });
const archive = (inputs: object[], reports: object[] = []) => ({ inputs, reports }) as unknown as SessionArchive;
const rows = (value: SessionArchive, activeRunId: string | null = null, kept: string | null = null) => waitingRows(value, { activeRunId, kept }).map(row => `${row.input.inputId}/${row.label}/${[row.canEdit && '改', row.canWithdraw && '撤回', row.canStart && '开始', row.byMainButton && '大按钮'].filter(Boolean).join('')}`);

it('没用上的都排着，按先后；用上了、撤回了就不在了', () => {
  expect(rows(archive([input('后', 'followUp', 'pending', { sequence: 3 }), input('先', 'initial', 'pending', { sequence: 1 }), input('用了', 'initial', 'consumed', { sequence: 2, consumedByRunId: 'r1' }), input('撤了', 'initial', 'withdrawn')], [{ runId: 'r1', status: 'cancelled', createdAt: '1' }]))).toEqual(['先/存下的输入/改撤回开始', '后/停了，要您点开始/改撤回开始']);
});
it('大按钮要跑的那条，自己不再放一个；跑着的时候谁都不放', () => {
  const value = archive([input('甲', 'initial', 'pending'), input('乙', 'followUp', 'pending', { sequence: 2 })], [{ runId: 'r0', status: 'completed', createdAt: '1' }]);
  expect(rows(value, null, '甲')).toEqual(['甲/存下的输入/改撤回大按钮', '乙/还在排队，没开始/改撤回开始']);
  expect(rows(value, 'r1', '甲')).toEqual(['甲/存下的输入/改撤回', '乙/排队中/改撤回']);
});
it('上一次没用上的，再跑时还是没用上：不写成等她看、排队中', () => {
  // 补充只归发的那一次；停在那里的下一件，没人去点“开始运行”，这次也轮不到它。
  const value = archive([input('旧补充', 'supplement', 'paused', { runId: 'r1' }), input('旧的下一件', 'followUp', 'paused', { sequence: 2 }), input('新补充', 'supplement', 'pending', { sequence: 3, runId: 'r2' }), input('新的下一件', 'followUp', 'pending', { sequence: 4 })], [{ runId: 'r1', status: 'completed', createdAt: '1' }]);
  expect(rows(value, 'r2')).toEqual(['旧补充/补充，她没看到/改撤回', '旧的下一件/还在排队，没开始/改撤回', '新补充/补充，等她看/改撤回', '新的下一件/排队中/改撤回']);
  // 上一次是停下的，排着的照旧说要您点开始。
  expect(rows(archive([input('旧的下一件', 'followUp', 'paused')], [{ runId: 'r1', status: 'cancelled', createdAt: '1' }]), 'r2')).toEqual(['旧的下一件/停了，要您点开始/改撤回']);
});
it('另一个标签页正在跑：排着的、等她看的，照正在跑的说', () => {
  const value = archive([input('下一件', 'followUp', 'pending'), input('补充', 'supplement', 'pending', { sequence: 2, runId: 'r1' })], [{ runId: 'r1', status: 'running', createdAt: '1' }]);
  expect(rows(value)).toEqual(['下一件/排队中/改撤回', '补充/补充，等她看/改撤回']);
});
it('看到了、没递给她的补充，只说最近那一次的', () => {
  const lost = (id: string, runId: string) => input(id, 'supplement', 'consumed', { consumedByRunId: runId }), reports = [{ runId: 'r1', status: 'completed', createdAt: '1' }, { runId: 'r2', status: 'completed', createdAt: '2' }];
  expect(rows(archive([lost('旧', 'r1'), lost('新', 'r2'), input('递到了', 'supplement', 'consumed', { consumedByRunId: 'r2', effectiveCallId: 'c' })], reports))).toEqual(['新/补充，看到了，没递给她/']);
  // 又跑起来了，上一次的也不摆了。
  expect(rows(archive([lost('新', 'r2')], reports), 'r3')).toEqual([]);
});
