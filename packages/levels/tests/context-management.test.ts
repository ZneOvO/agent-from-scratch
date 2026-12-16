// 第六关的定义：接线怎么推进、留哪些线给学习者、示例文字、公告的每条要求。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { compactionOptions } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { advanceContextSolution, checkRainNotice, COMPACTION_INSTRUCTIONS, COMPACTION_TRIALS, contextManagementDefinition, contextReference, contextReward, contextRoundScope, keptRequirements, parseRainNotice, RAIN_NIGHT_ANSWERS, RAIN_NIGHT_INPUTS, RAIN_NIGHT_TIMELINE, RAIN_NOTICE_PROMPT, sessionRoundReference } from '../src';
import type { RainNotice } from '../src';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';

const passed = (): SolutionSpec => sessionRoundReference(solvedBuildLoop(3), 5), flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const pending = (solution: SolutionSpec, round: number) => contextRoundScope(solution, round).pendingPorts.map(port => `${port.nodeId}.${port.port}`);

describe('第六关的接线', () => {
  it('第 2 轮：组件群的执行线接好了，留 6 条数据线和主流程的历史；历史先还接着“载入会话”', () => {
    const solution = advanceContextSolution(passed(), 2);
    expect(pending(solution, 2).filter(port => port.startsWith('compact-'))).toEqual(['compact-split.context', 'compact-messages.history', 'compact-messages.currentInput', 'compact-call.messages', 'compact-update.summary', 'compact-update.recent']);
    expect(pending(solution, 2)).toHaveLength(7); expect(flow(solution).edges.filter(edge => edge.from.startsWith('compact-')).map(edge => edge.to)).toEqual(['compact-split', 'compact-prompt', 'compact-messages', 'compact-call', 'compact-update']);
    const history = flow(solution).nodes.filter(node => node.kind === 'messages.build' && node.id !== 'compact-messages').map(node => node.inputs.history); expect(history).toEqual([{ kind: 'output', nodeId: 'session-load', port: 'history' }]);
    expect(pending(contextReference(solution, 2), 2)).toEqual([]);
  });
  it('第 4 轮：留 4 条执行线；第 3、5 轮方案不动；第 1 轮什么都不能改', () => {
    const second = contextReference(passed(), 2), fourth = advanceContextSolution(second, 4);
    expect(pending(fourth, 4).sort()).toEqual(['compact-update.next', 'context-check.over', 'context-check.under', 'session-load.next']);
    expect(pending(contextReference(fourth, 4), 4)).toEqual([]); expect(advanceContextSolution(second, 3)).toEqual(second); expect(contextRoundScope(passed(), 1).editablePorts).toEqual([]);
  });
  it('写摘要沿用主流程的模型连接，不给工具；默认设置就是细案里的', () => {
    const solution = contextReference(passed(), 2), main = flow(passed()).nodes.find(node => node.kind === 'llm.call')!, call = flow(solution).nodes.find(node => node.id === 'compact-call')!;
    expect(call.config).toMatchObject({ bindingId: main.config.bindingId, maxOutputTokens: main.config.maxOutputTokens, tools: [] });
    expect(compactionOptions(solution)).toEqual({ instructions: COMPACTION_INSTRUCTIONS, keepRecentTokens: 600, keepUserMessages: false });
  });
  it('学习者改过的设置，进下一轮还在', () => {
    const solution = contextReference(passed(), 2); flow(solution).nodes.find(node => node.id === 'compact-split')!.config = { keepRecentTokens: 1200, keepUserMessages: true };
    expect(compactionOptions(advanceContextSolution(solution, 4))).toMatchObject({ keepRecentTokens: 1200, keepUserMessages: true });
  });
  it('通关奖励能展开成通过的方案', () => {
    const solution = contextReference(passed(), 4), reward = flow(contextReward(solution)).nodes[0]!;
    expect(createCapabilityRegistry().getRegistration(reward.kind, reward.version)!.expand!(reward.config).flow).toEqual(flow(solution));
  });
});

describe('示例文字', () => {
  it('都不超过 2000 字；最后一条只说格式，不说要求的值', () => {
    for (const text of Object.values(RAIN_NIGHT_INPUTS)) expect([...text].length).toBeLessThanOrEqual(2000);
    for (const value of ['5 天', '六条', '6 条', '阿桂', '普通客人', '站长', '山脚', '02:35']) expect(RAIN_NOTICE_PROMPT, value).not.toContain(value);
    expect(contextManagementDefinition.rounds.map(round => contextManagementDefinition.inputs(round.round, 'rain-night').initial).filter(Boolean)).toHaveLength(4);
  });
  it('要求清单：用户原话里有五条，一句话的摘要留不住', () => {
    const said = [RAIN_NIGHT_INPUTS.readLog, RAIN_NIGHT_INPUTS.rules, RAIN_NIGHT_INPUTS.change].map(content => ({ role: 'user' as const, content }));
    expect(keptRequirements(said).filter(item => !item.kept).map(item => item.label)).toEqual(['最先断的是山脚线']);
    expect(keptRequirements([{ role: 'assistant', content: '昨晚暴雨断线，正在准备一份公告。' }]).every(item => !item.kept)).toBe(true); expect(COMPACTION_TRIALS).toHaveLength(2);
  });
});

describe('公告的要求', () => {
  const good = (): RainNotice => ({ formatVersion: '1.0.0', title: '昨晚暴雨，信晚到了', audience: '普通客人', ...RAIN_NIGHT_ANSWERS, compensationDays: 5, signature: 'AI 驿站站长', timeline: [0, 1, 3, 7, 8, 11].map(index => { const { time, event, source } = RAIN_NIGHT_TIMELINE[index]!; return { time, event, source }; }) });
  const codes = (notice: RainNotice) => checkRainNotice(notice, JSON.stringify(notice)).map(item => item.code);
  it('符合全部要求就没有问题；过了半夜的时间排在后面是对的', () => { expect(codes(good())).toEqual([]); expect(codes({ ...good(), signature: 'AI驿站站长' })).toEqual([]); });
  it.each<[string, (notice: RainNotice) => void, string]>([
    ['不是写给客人', notice => { notice.audience = '技术人员'; }, 'NOTICE_AUDIENCE'],
    ['署名不对', notice => { notice.signature = '值班员工'; }, 'NOTICE_SIGNATURE'],
    ['只有 5 条', notice => { notice.timeline.pop(); }, 'NOTICE_TIMELINE_COUNT'],
    ['时间是编的', notice => { notice.timeline[0]!.time = '21:41'; }, 'NOTICE_TIME'],
    ['出处不是资料名', notice => { notice.timeline[0]!.source = '听说'; }, 'NOTICE_SOURCE'],
    ['先后不对', notice => { notice.timeline.reverse(); }, 'NOTICE_TIMELINE_ORDER'],
    ['同一个时间写两条', notice => { notice.timeline[1] = { ...notice.timeline[0]! }; }, 'NOTICE_TIMELINE_ORDER'],
    ['补偿还是旧的', notice => { notice.compensationDays = 3; }, 'NOTICE_COMPENSATION'],
    ['出现了阿桂', notice => { notice.timeline[2]!.event = '阿桂来信报告'; }, 'NOTICE_ANONYMOUS'],
    ['照日志写成码头线', notice => { notice.firstBrokenLine = '码头线'; }, 'NOTICE_FIRST_LINE'],
    ['把信寄完当成线路恢复', notice => { notice.allRecoveredAt = '05:30'; }, 'NOTICE_RECOVERED'],
  ])('%s：指出是哪一条', (_name, change, code) => { const notice = good(); change(notice); expect(codes(notice)).toEqual([code]); });
  it('格式：代码围栏、多余字段、缺字段都说清楚', () => {
    const text = JSON.stringify(good()), first = (output: string) => { const result = parseRainNotice(output); return result.ok ? null : result.diagnostics[0]!; };
    expect(first(text)).toBeNull(); expect(first('```json\n' + text + '\n```')?.code).toBe('NOTICE_JSON');
    expect(first(JSON.stringify({ ...good(), note: '多的' }))?.message).toContain('note'); const { title: _title, ...rest } = good(); expect(first(JSON.stringify(rest))?.message).toContain('title');
  });
});
