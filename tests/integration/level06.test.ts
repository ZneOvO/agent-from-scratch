// 第六关从头到尾：装满、手动压缩、试两种设置、自动压缩、交付。页面控制、存储、引擎、判分都是正式代码，只有模型是假线路。
import { afterEach, describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { withCompactionOptions } from '../../packages/authoring/src';
import { COMPACTION_TRIALS, contextManagementDefinition, contextReference, nextRainInput, RAIN_NIGHT_ANSWERS, RAIN_NIGHT_INPUTS, RAIN_NIGHT_MATERIALS, RAIN_NIGHT_TIMELINE } from '../../packages/levels/src';
import { roundPractised } from '../../packages/levels/src/session-level';
import { sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const { log, letters, lines } = RAIN_NIGHT_MATERIALS, solution = (round: number) => contextReference(sessionSolution(5), round);
async function open(steps: WireStep[]) { const wire = sessionWire({ steps }), page = await sessionPage({ wire, levelId: 'context-management', solution: solution(2) }); pages.push(page); return { page, wire }; }
const say = (text: string, input: number, output = 300): WireStep => ({ text, usage: { input, output } }), read = (urls: string[], input: number): WireStep => ({ urls, usage: { input, output: 40 } });
const notice = (patch: object = {}) => JSON.stringify({ formatVersion: '1.0.0', title: '昨晚暴雨，信晚到了', audience: '普通客人', ...RAIN_NIGHT_ANSWERS, compensationDays: 5, timeline: RAIN_NIGHT_TIMELINE.slice(0, 6), signature: 'AI 驿站站长', ...patch });
const done = (page: SessionPage) => [1, 2, 3, 4, 5].map(round => roundPractised(contextManagementDefinition, round, page.archive()));
const compact = async (page: SessionPage, kind: 'compact' | 'tryCompaction', value: SolutionSpec) => { await page.control[kind](await page.configure(value)); await page.settle(); return page.control.getSnapshot().compaction!; };
const suggested = (page: SessionPage, round: number) => nextRainInput(round, page.archive());

describe('第六关：暴雨夜', () => {
  it('五轮走完并通关；示例文字跟着进度走；改坏公告就不通过', async () => {
    const { page, wire } = await open([
      read([log.url], 440), say('日志整理', 3040), say('提纲', 3480), read([letters.url, lines.url], 3920), say('这次回答会被丢掉', 15_540), { text: '第一份摘要', usage: { input: 15_290, output: 400 } }, say('新提纲', 1240),
      { text: '一句话', usage: { input: 15_600 } }, { text: '稳的摘要', usage: { input: 15_600 } }, read([letters.url, lines.url], 1700), say('山脚线最先断', 12_600), { text: '自动写的摘要', usage: { input: 13_100 } }, say('草稿', 1700),
      say(notice(), 1900, 600), say(notice({ compensationDays: 3 }), 2500, 600),
    ]);
    const session = await page.control.create('暴雨夜', 'rain-night'), run = async (round: number, text: string) => { const runId = await page.runTask(await page.configure(solution(round)), text); return { runId, status: page.run()!.status }; };
    // 第 1 轮
    expect(suggested(page, 1)).toBe(RAIN_NIGHT_INPUTS.readLog); await run(1, suggested(page, 1)); expect(done(page)[0]).toBe(false);
    expect(suggested(page, 1)).toBe(RAIN_NIGHT_INPUTS.rules); await run(1, suggested(page, 1)); expect(done(page)).toEqual([true, false, false, false, false]);
    // 第 2 轮：再读两份就超出，那次回答没有保存，资料还在；压缩以后接着干
    expect(suggested(page, 2)).toBe(RAIN_NIGHT_INPUTS.readRest); expect((await run(2, suggested(page, 2))).status).toBe('failed');
    expect(page.archive().reports.at(-1)!.diagnostics.map(item => item.code)).toContain('CONTEXT_WINDOW_EXCEEDED'); expect(JSON.stringify(page.archive().history)).not.toContain('这次回答会被丢掉');
    expect(suggested(page, 2)).toBe(RAIN_NIGHT_INPUTS.change); expect(await compact(page, 'compact', solution(2))).toMatchObject({ status: 'completed' }); expect(done(page)[1]).toBe(false);
    expect((await run(2, suggested(page, 2))).status).toBe('completed'); expect(done(page)).toEqual([true, true, false, false, false]);
    // 第 3 轮：撤销，用两种设置各试一次，选第二份
    await page.control.undoCompaction(); for (const { options } of COMPACTION_TRIALS) await compact(page, 'tryCompaction', withCompactionOptions(solution(2), options)); expect(done(page)[2]).toBe(false);
    const trials = page.control.contextStatus(solution(2))!.trials; expect(trials.map(item => item.summary)).toEqual(['一句话', '稳的摘要']); expect(trials[1]!.userMessages).toContain(RAIN_NIGHT_INPUTS.rules);
    await page.control.chooseCompaction(trials[1]!.compactionId); expect(done(page)).toEqual([true, true, true, false, false]);
    // 第 4 轮：重读两份涨过阈值；下一次运行先自动压缩
    expect(suggested(page, 4)).toBe(RAIN_NIGHT_INPUTS.reread); await run(4, suggested(page, 4)); expect(page.control.contextStatus(solution(4))).toMatchObject({ windowTokens: 14_000, threshold: { percent: 80, tokens: 11_200 }, usedTokens: 12_900, willCompact: true });
    expect(suggested(page, 4)).toBe(RAIN_NIGHT_INPUTS.draft); await run(4, suggested(page, 4)); expect(page.archive().context!.compactions.at(-1)).toMatchObject({ trigger: 'automatic', summary: '自动写的摘要' }); expect(done(page)).toEqual([true, true, true, true, false]);
    // 第 5 轮
    const final = await run(5, suggested(page, 5)); expect(done(page)).toEqual([true, true, true, true, true]);
    const { configurationFingerprint } = await page.configure(solution(5)), calls = wire.requests.length, deliver = (runId: string) => page.control.deliver({ configurationFingerprint, works: [{ topic: 'rain-night', agentSessionId: session.agentSessionId, runs: { notice: runId } }] });
    const passed = await deliver(final.runId); expect(passed.report, JSON.stringify(passed.report)).toMatchObject({ status: 'passed' }); expect(passed.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { levelId: 'context-management' } }); expect(wire.requests).toHaveLength(calls);
    const bad = await run(5, RAIN_NIGHT_INPUTS.deliver), rejected = await deliver(bad.runId); expect(rejected.report).toMatchObject({ status: 'not_passed', works: [{ diagnostics: [{ code: 'NOTICE_COMPENSATION' }] }] });
  }, 120_000);
  it('改了任务原文、资料没读全，都不通过；第 5 轮再读一遍资料可以', async () => {
    const { page } = await open([read([log.url], 440), say('日志整理', 3040), say(notice(), 3400), read([letters.url, lines.url], 1000), say(notice(), 9000)]);
    const session = await page.control.create('暴雨夜', 'rain-night'), configuration = await page.configure(solution(5)); await page.runTask(configuration, RAIN_NIGHT_INPUTS.readLog);
    const deliver = async (runId: string) => (await page.control.deliver({ configurationFingerprint: configuration.configurationFingerprint, works: [{ topic: 'rain-night', agentSessionId: session.agentSessionId, runs: { notice: runId } }] })).report.works[0]!;
    const changed = await deliver(await page.runTask(configuration, `${RAIN_NIGHT_INPUTS.deliver}补偿是 5 天。`));
    expect(changed.status).toBe('not_passed'); expect(changed.diagnostics.map(item => item.code)).toEqual(['NOTICE_PROMPT', 'NOTICE_MATERIALS']); expect(changed.diagnostics[1]!.message).toContain('《客人来信》、《线路记录》');
    expect(await deliver(await page.runTask(configuration, RAIN_NIGHT_INPUTS.deliver))).toMatchObject({ status: 'passed' });
  }, 60_000);
});
