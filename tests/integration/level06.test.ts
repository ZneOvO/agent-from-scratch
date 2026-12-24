// 第六关从头到尾：一份一份读到装满、手动压缩、试两种设置、半路自动压缩、交付。页面控制、存储、引擎、判分都是正式代码，只有模型是假线路。
// 方案用玩家的形状（一处叫模型）：检查用量接在每次叫模型之前，压缩完回到循环开头。
import { afterEach, describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { withCompactionOptions } from '../../packages/authoring/src';
import { COMPACTION_TRIALS, CONTEXT_MODEL_CALLS, CONTEXT_STEPS, contextManagementDefinition, contextReference, nextRainInput, piecesRead, RAIN_NIGHT_ANSWERS, RAIN_NIGHT_INPUTS, RAIN_NIGHT_PIECES, RAIN_NIGHT_TIMELINE, unreadPieces } from '../../packages/levels/src';
import { provenContextSteps } from '../../packages/levels/src/context-results';
import { roundPractised } from '../../packages/levels/src/session-level';
import { sessionPage, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';
import { playerSessionSolution } from '../fixtures/level06/player';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const passed = playerSessionSolution(), solution = (round: number) => contextReference(passed, round), calls = { maxModelCalls: CONTEXT_MODEL_CALLS.default };
const piece = (index: number) => RAIN_NIGHT_PIECES[index - 1]!;
async function open(steps: WireStep[]) { const wire = sessionWire({ steps }), page = await sessionPage({ wire, levelId: 'context-management', solution: solution(2) }); pages.push(page); return { page, wire }; }
const say = (text: string, input: number, output = 300): WireStep => ({ text, usage: { input, output } }), read = (index: number, input: number): WireStep => ({ urls: [piece(index).url], usage: { input, output: 40 } });
/** 从第 from 份读到第 to 份，一次读一份；第一次叫她递过去 start，每读一份多 1,300。 */
const readOn = (from: number, to: number, start: number): WireStep[] => Array.from({ length: to - from + 1 }, (_, i) => read(from + i, start + i * 1300));
const notice = (patch: object = {}) => JSON.stringify({ formatVersion: '1.0.0', title: '昨晚暴雨，信晚到了', audience: '普通客人', ...RAIN_NIGHT_ANSWERS, compensationDays: 5, timeline: RAIN_NIGHT_TIMELINE.slice(0, 6), signature: 'AI 驿站站长', ...patch });
const done = (page: SessionPage) => [1, 2, 3, 4, 5].map(round => roundPractised(contextManagementDefinition, round, page.archive()));
const compact = async (page: SessionPage, kind: 'compact' | 'tryCompaction', value: SolutionSpec) => { await page.control[kind](await page.configure(value, calls)); await page.settle(); return page.control.getSnapshot().compaction!; };
const suggested = (page: SessionPage, round: number) => nextRainInput(round, page.archive());
const runner = (page: SessionPage) => async (round: number, text: string) => { const runId = await page.runTask(await page.configure(solution(round), calls), text); return { runId, status: page.run()!.status }; };
const codes = (page: SessionPage) => page.archive().reports.at(-1)!.diagnostics.map(item => item.code);
const readSoFar = (page: SessionPage) => piecesRead(page.archive()).map(item => item.index);

describe('第六关：暴雨夜', () => {
  it('五个任务走完并通关；示例文字跟着进度走；改坏公告就不通过', async () => {
    const { page, wire } = await open([
      read(1, 440), say('第一份整理', 1740), say('提纲', 2180),
      // 顺着往下读：读到第 9 份，再叫她就放不下了
      ...readOn(2, 9, 2620), say('这次回答会被丢掉', 13_020), { text: '第一份摘要', usage: { input: 12_800, output: 400 } }, say('新提纲', 1240),
      { text: '一句话', usage: { input: 13_000 } }, { text: '稳的摘要', usage: { input: 13_000 } },
      // 重读：从第一份起，读到第 8 份过了阈值，自己压缩一次，接着把剩下五份读完
      ...readOn(1, 8, 1700), { text: '自动写的摘要', usage: { input: 11_000 } }, ...readOn(9, 13, 2000), say('山脚线最先断', 8500),
      say(notice(), 1900, 600), say(notice({ compensationDays: 3 }), 2500, 600),
    ]);
    const session = await page.control.create('暴雨夜', 'rain-night'), run = runner(page);
    // 任务 1：读第一份，再跑一次
    expect(suggested(page, 1)).toBe(RAIN_NIGHT_INPUTS.readFirst); await run(1, suggested(page, 1)); expect(done(page)[0]).toBe(false);
    expect(suggested(page, 1)).toBe(RAIN_NIGHT_INPUTS.rules); await run(1, suggested(page, 1)); expect(done(page)).toEqual([true, false, false, false, false]);
    // 任务 2：顺着读到放不下，那次回答没有保存，读到的资料还在；压缩以后接着干
    expect(suggested(page, 2)).toContain(RAIN_NIGHT_INPUTS.readOn); expect(suggested(page, 2)).toContain(`下一份是《${piece(2).title}》，地址 ${piece(2).url}`);
    expect((await run(2, suggested(page, 2))).status).toBe('failed'); expect(codes(page)).toContain('CONTEXT_WINDOW_EXCEEDED'); expect(JSON.stringify(page.archive().history)).not.toContain('这次回答会被丢掉'); expect(readSoFar(page)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(suggested(page, 2)).toBe(RAIN_NIGHT_INPUTS.change); expect(await compact(page, 'compact', solution(2))).toMatchObject({ status: 'completed' }); expect(done(page)[1]).toBe(false);
    expect((await run(2, suggested(page, 2))).status).toBe('completed'); expect(done(page)).toEqual([true, true, false, false, false]);
    // 任务 3：撤销，用两种设置各试一次，选第二份
    await page.control.undoCompaction(); for (const { options } of COMPACTION_TRIALS) await compact(page, 'tryCompaction', withCompactionOptions(solution(2), options)); expect(done(page)[2]).toBe(false);
    const trials = page.control.contextStatus(solution(2))!.trials; expect(trials.map(item => item.summary)).toEqual(['一句话', '稳的摘要']); expect(trials[1]!.userMessages).toContain(RAIN_NIGHT_INPUTS.rules);
    await page.control.chooseCompaction(trials[1]!.compactionId); expect(done(page)).toEqual([true, true, true, false, false]);
    // 任务 4：检查用量接在每次叫她之前。重读到一半过了阈值，她自己压缩了一次，接着把十三份读完
    expect(page.control.contextStatus(solution(4))).toMatchObject({ windowTokens: 12_000, threshold: { percent: 80, tokens: 9_600 } });
    // 摘要里写着读到第几份、留着第一份的地址，都一样：前面读过的不算，从第一份起
    expect(suggested(page, 4)).toBe(RAIN_NIGHT_INPUTS.reread);
    const reread = await run(4, suggested(page, 4)); expect(reread.status, JSON.stringify(page.archive().reports.at(-1)!.diagnostics)).toBe('completed');
    const automatic = page.archive().context!.compactions.filter(record => record.trigger === 'automatic'); expect(automatic).toHaveLength(1); expect(automatic[0]).toMatchObject({ runId: reread.runId, summary: '自动写的摘要' });
    expect(unreadPieces(page.archive())).toEqual([]); expect(done(page)).toEqual([true, true, true, true, false]);
    // 真的压缩过、十三份都读完了：接线的三步照结果也算做到；改了接法，以前的结果就不算了。
    expect([...provenContextSteps(solution(4), [page.archive()])]).toEqual(CONTEXT_STEPS); const other = structuredClone(solution(4)); other.agents[0]!.flow.edges.find(edge => edge.from === 'context-check' && edge.exit === 'over')!.to = 'call'; expect([...provenContextSteps(other, [page.archive()])]).toEqual([]);
    // 任务 5
    expect(suggested(page, 5)).toBe(RAIN_NIGHT_INPUTS.deliver); const final = await run(5, suggested(page, 5)); expect(done(page)).toEqual([true, true, true, true, true]);
    const { configurationFingerprint } = await page.configure(solution(5), calls), sent = wire.requests.length, deliver = (runId: string) => page.control.deliver({ configurationFingerprint, works: [{ topic: 'rain-night', agentSessionId: session.agentSessionId, runs: { notice: runId } }] });
    const ok = await deliver(final.runId); expect(ok.report, JSON.stringify(ok.report)).toMatchObject({ status: 'passed' }); expect(ok.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { levelId: 'context-management' } }); expect(wire.requests).toHaveLength(sent);
    const bad = await run(5, RAIN_NIGHT_INPUTS.deliver), rejected = await deliver(bad.runId); expect(rejected.report).toMatchObject({ status: 'not_passed', works: [{ diagnostics: [{ code: 'NOTICE_COMPENSATION' }] }] });
  }, 300_000);
  it('十三份都摆下了还没满：示例文字换成从头再读一遍，读到满为止', async () => {
    const { page } = await open([read(1, 400), say('整理', 900), say('提纲', 1300), ...Array.from({ length: 12 }, (_, i) => read(i + 2, 1700 + i * 700)), say('三件事', 10_100), read(1, 10_500), read(2, 11_200), say('这次回答会被丢掉', 12_400)]);
    await page.control.create('暴雨夜', 'rain-night'); const run = runner(page);
    await run(1, suggested(page, 1)); await run(1, suggested(page, 1));
    expect((await run(2, suggested(page, 2))).status).toBe('completed'); expect(unreadPieces(page.archive())).toEqual([]); expect(done(page)[1]).toBe(false);
    expect(suggested(page, 2)).toBe(RAIN_NIGHT_INPUTS.readAgain); expect((await run(2, suggested(page, 2))).status).toBe('failed'); expect(codes(page)).toContain('CONTEXT_WINDOW_EXCEEDED');
    expect(suggested(page, 2)).toBe(RAIN_NIGHT_INPUTS.change);
  }, 240_000);
  it('重读完了却没到阈值：算不上练过自动压缩，示例文字换成再读一遍', async () => {
    const { page } = await open([read(1, 400), say('整理', 900), say('提纲', 1300), ...Array.from({ length: 13 }, (_, i) => read(i + 1, 1700 + i * 300)), say('都读完了', 5900)]);
    await page.control.create('暴雨夜', 'rain-night'); const run = runner(page);
    await run(1, suggested(page, 1)); await run(1, suggested(page, 1));
    expect((await run(4, suggested(page, 4))).status).toBe('completed'); expect(unreadPieces(page.archive())).toEqual([]); expect(page.archive().context?.compactions ?? []).toEqual([]);
    expect(done(page)[3]).toBe(false); expect(suggested(page, 4)).toBe(RAIN_NIGHT_INPUTS.reread);
  }, 240_000);
  it('重读到一半自动压缩过、停了：示例文字写明从哪一份接着读，读完就算做完，不用再压缩一次', async () => {
    const { page } = await open([read(1, 400), say('整理', 900), say('提纲', 1300), ...readOn(1, 7, 1700), read(8, 10_000), { text: '自动写的摘要', usage: { input: 11_000 } }, read(9, 2000), { text: '写到一半断了', finishReason: 'length', usage: { input: 2400 } }, ...readOn(10, 13, 2400), say('都读完了', 7600)]);
    await page.control.create('暴雨夜', 'rain-night'); const run = runner(page);
    await run(1, suggested(page, 1)); await run(1, suggested(page, 1)); expect(suggested(page, 4)).toBe(RAIN_NIGHT_INPUTS.reread);
    const stopped = await run(4, suggested(page, 4)); expect(stopped.status).not.toBe('completed');
    expect(page.archive().context!.compactions.filter(record => record.trigger === 'automatic').map(record => record.runId)).toEqual([stopped.runId]); expect(done(page)[3]).toBe(false);
    expect(suggested(page, 4)).toContain(`从第 10 份《${piece(10).title}》 ${piece(10).url} 接着读`);
    expect((await run(4, suggested(page, 4))).status).toBe('completed'); expect(unreadPieces(page.archive())).toEqual([]); expect(done(page)[3]).toBe(true);
  }, 240_000);
  it('一趟里能读完十三份：工具 16 次、叫她 20 次以内都不拦；第 17 次工具才拦', async () => {
    const { page } = await open([...Array.from({ length: 13 }, (_, i) => read(i + 1, 400 + i * 300)), say('读完了', 4400), ...Array.from({ length: 17 }, (_, i) => read(i % 13 + 1, 4800 + i * 100))]);
    await page.control.create('暴雨夜', 'rain-night'); const run = runner(page);
    expect((await run(2, '读完十三份')).status).toBe('completed'); expect(readSoFar(page)).toHaveLength(13);
    expect((await run(2, '再读十七份')).status).toBe('failed'); expect(codes(page)).toContain('TOOL_REQUEST_LIMIT');
  }, 240_000);
  it('改了任务原文、资料没读全，都不通过；后面把剩下的读完可以', async () => {
    const { page } = await open([...readOn(1, 11, 440).map(step => ({ ...step, usage: { input: 400, output: 40 } })), say('读了十一份', 3040), say(notice(), 3400), read(12, 1000), read(13, 1400), say(notice(), 9000)]);
    const session = await page.control.create('暴雨夜', 'rain-night'), configuration = await page.configure(solution(5), calls); await page.runTask(configuration, RAIN_NIGHT_INPUTS.readOn);
    const deliver = async (runId: string) => (await page.control.deliver({ configurationFingerprint: configuration.configurationFingerprint, works: [{ topic: 'rain-night', agentSessionId: session.agentSessionId, runs: { notice: runId } }] })).report.works[0]!;
    const changed = await deliver(await page.runTask(configuration, `${RAIN_NIGHT_INPUTS.deliver}补偿是 5 天。`));
    expect(changed.status).toBe('not_passed'); expect(changed.diagnostics.map(item => item.code)).toEqual(['NOTICE_PROMPT', 'NOTICE_MATERIALS']); expect(changed.diagnostics[1]!.message).toContain(`《${piece(12).title}》《${piece(13).title}》`);
    expect(await deliver(await page.runTask(configuration, RAIN_NIGHT_INPUTS.deliver))).toMatchObject({ status: 'passed' });
  }, 240_000);
});
