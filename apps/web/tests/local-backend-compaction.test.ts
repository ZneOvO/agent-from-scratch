// 上下文压缩在本地后端上从头到尾：用一个只给测试用的五轮关卡，页面、存储、运行引擎都是正式代码，只有模型是假线路。
// 教学窗口 1,000 token，阈值 80%（800）。每次调用用了多少由假线路报。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUMMARY_PREFIX, summaryMessage } from '@agent-learning/contracts';
import type { Message, SolutionSpec } from '@agent-learning/contracts';
import { compactionOptions, withCompactionOptions } from '../../../packages/authoring/src';
import { roundPractised } from '../../../packages/levels/src/session-level';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
import { gate, sessionBrowser, sessionPage, sessionSolution, sessionWire, until } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireOptions, WireStep } from '../../../tests/fixtures/level05/page';
import { COMPACTION_INSTRUCTIONS, compactionAdvance, compactionDefinition, compactionPackage, compactionReference, compactionRule } from '../../../tests/fixtures/session-level/compaction';

const extraLevel = { definition: compactionDefinition, package: compactionPackage, rule: compactionRule }, pages: SessionPage[] = [];
afterEach(async () => { vi.restoreAllMocks(); for (const page of pages.splice(0).reverse()) await page.close().catch(() => undefined); });
const solution = (round: number) => compactionReference(sessionSolution(5), round);
async function open(steps: WireStep[] = [], options: WireOptions = {}) {
  const wire = sessionWire({ steps, ...options }), page = await sessionPage({ wire, extraLevel, levelId: 'test-compaction', solution: solution(2) }); pages.push(page);
  return { page, wire };
}
/** 模型答一句，报多少用量。 */
const say = (text: string, input = 100, output = 10): WireStep => ({ text, usage: { input, output } });
const configure = (page: SessionPage, value: SolutionSpec | number = 2) => page.configure(typeof value === 'number' ? solution(value) : value);
const status = (page: SessionPage, round = 2) => page.control.contextStatus(solution(round))!;
const user = (content: string): Message => ({ role: 'user', content }), model = (content: string): Message => ({ role: 'assistant', content });
/** 手动压缩或试压缩，等它结束。 */
async function compact(page: SessionPage, kind: 'compact' | 'tryCompaction' = 'compact', value: SolutionSpec | number = 2) { await page.control[kind](await configure(page, value)); await page.settle(); return page.control.getSnapshot().compaction!; }
/** 换一套压缩设置。不写就不留近期内容，这样几句短对话也会被整理。 */
const tuned = (options: Partial<NonNullable<ReturnType<typeof compactionOptions>>> = {}, round = 2) => withCompactionOptions(solution(round), { ...compactionOptions(solution(round))!, keepRecentTokens: 0, ...options });
const snapshot = (page: SessionPage) => structuredClone({ ...page.archive(), session: { ...page.archive().session, updatedAt: '' } });
const withoutSystem = (messages: Message[]) => messages.filter(message => message.role !== 'system');
const tutorial = BUILD_LOOP_URLS.mailing;

describe('手动压缩', () => {
  it('单独一次运行，只调用一次模型；不进对话，原文一条不少；接着干时发的是摘要', async () => {
    const { page, wire } = await open([say('回答一'), say('回答二'), { text: '两轮都说过的事', usage: { input: 5000, output: 50 } }, say('回答三')]);
    await page.control.create('公告', 'notice'); const configuration = await configure(page, tuned());
    await page.runTask(configuration, '第一件事'); await page.runTask(configuration, '第二件事');
    const before = page.archive(), waiting = await page.control.submit('先存着的任务');
    const attempt = await compact(page, 'compact', tuned());
    expect(attempt).toMatchObject({ trigger: 'manual', status: 'completed', reason: null }); expect(page.run()).toMatchObject({ purpose: 'compaction', status: 'completed' });
    // 写摘要的那次调用：旧内容原样在前，压缩要求在最后。它报了 5,000，比窗口大，不拦。
    expect(wire.requests).toHaveLength(3); expect(wire.requests[2]).toEqual([user('第一件事'), model('回答一'), user('第二件事'), model('回答二'), user(COMPACTION_INSTRUCTIONS)]);
    const after = page.archive(); expect(after.history).toEqual(before.history); expect(after.reports).toEqual(before.reports); expect(after.consumptions).toEqual(before.consumptions); expect(after.evidence).toEqual(before.evidence);
    expect(after.inputs.find(input => input.inputId === waiting.inputId)!.state).toBe('pending');
    expect(after.context).toMatchObject({ applied: [attempt.compactionId], runs: [{ purpose: 'compaction', report: { status: 'completed', budget: { modelCalls: 1, toolCalls: 0 } } }], compactions: [{ trigger: 'manual', summary: '两轮都说过的事', usage: { inputTokens: 5000 } }] });
    expect(status(page).messages).toEqual([summaryMessage('两轮都说过的事')]); expect((await page.stored()).context).toEqual(after.context);
    await page.control.start(configuration, waiting.inputId); await page.settle();
    expect(withoutSystem(wire.requests[3]!)).toEqual([user(`${SUMMARY_PREFIX}\n两轮都说过的事`), user('先存着的任务')]);
    expect(page.archive().history.groups).toHaveLength(3); expect(page.archive().history.unverifiableGroupIds).toEqual([]);
  });
  it('保留最近的对话：从最新一段往前留，放得下才留；工具请求和结果不拆开', async () => {
    const { page, wire } = await open([{ urls: [tutorial], usage: { input: 100 } }, say('读完了'), say('短回答'), { text: '摘要' }, say('接着')]);
    await page.control.create('公告', 'notice'); await page.runTask(await configure(page), '读资料'); await page.runTask(await configure(page), '再问一句');
    // 这一关留 600：最近两段很短，放得下；读资料那一段太长，整段换成摘要。
    await compact(page); const old = wire.requests[3]!;
    expect(old.map(message => message.role)).toEqual(['user', 'assistant', 'tool', 'user']); expect(old[2]).toHaveProperty('tool_call_id', (old[1] as { tool_calls: { id: string }[] }).tool_calls[0]!.id);
    const context = [summaryMessage('摘要'), model('读完了'), user('再问一句'), model('短回答')]; expect(status(page).messages).toEqual(context);
    await page.runTask(await configure(page), '然后呢'); expect(page.run()!.status).toBe('completed'); expect(withoutSystem(wire.requests[4]!)).toEqual([...context, user('然后呢')]);
  });
  it('保留用户原话：顺序是用户原话、摘要、近期对话；这次的任务和以前的话一字不差也不会认错', async () => {
    const { page, wire } = await open([say('答一'), say('答二'), { text: '摘要' }, say('答三')]), value = tuned({ keepUserMessages: true });
    await page.control.create('公告', 'notice'); const configuration = await configure(page, value); await page.runTask(configuration, '同一句话'); await page.runTask(configuration, '另一句');
    await compact(page, 'compact', value); const runId = await page.runTask(configuration, '同一句话');
    expect(withoutSystem(wire.requests[3]!)).toEqual([user('同一句话'), user('另一句'), summaryMessage('摘要'), user('同一句话')]);
    const input = page.archive().inputs.find(item => item.consumedByRunId === runId)!; expect(input.effectiveCallId).not.toBeNull();
    expect(page.archive().history.groups.at(-1)).toMatchObject({ runId, inputIds: [input.inputId] });
  });
  it('可以再次压缩：旧摘要和之后的对话一起写成新摘要；撤销一次回到上一份', async () => {
    const { page, wire } = await open([say('答一'), { text: '第一份摘要' }, say('答二'), { text: '第二份摘要' }]), value = tuned({ keepUserMessages: true });
    await page.control.create('公告', 'notice'); const configuration = await configure(page, value); await page.runTask(configuration, '问一'); const first = await compact(page, 'compact', value); await page.runTask(configuration, '问二');
    const second = await compact(page, 'compact', value);
    expect(wire.requests[3]).toEqual([user('问一'), summaryMessage('第一份摘要'), user('问二'), model('答二'), user(COMPACTION_INSTRUCTIONS)]);
    expect(status(page).messages).toEqual([user('问一'), user('问二'), summaryMessage('第二份摘要')]); expect(page.archive().context!.applied).toEqual([first.compactionId, second.compactionId]);
    await page.control.undoCompaction(); expect(status(page).messages).toEqual([user('问一'), summaryMessage('第一份摘要'), user('问二'), model('答二')]);
  });
  it('组件群没接好：主流程照常能运行，点压缩会说去接线；没有对话时不开始', async () => {
    const { page, wire } = await open([say('答一')]), half = compactionAdvance(sessionSolution(5), 2); await page.control.create('公告', 'notice');
    await expect(page.control.compact(await configure(page, half))).rejects.toMatchObject({ code: 'SESSION_COMPACTION_NONE' });
    await page.runTask(await configure(page, half), '问一'); expect(page.run()!.status).toBe('completed');
    await expect(page.control.compact(await configure(page, half))).rejects.toMatchObject({ code: 'SESSION_COMPACTION_UNWIRED', message: expect.stringContaining('接线') });
    expect(page.control.getSnapshot()).toMatchObject({ canStart: true }); expect(page.control.getSnapshot().compaction).toBeUndefined(); expect(wire.requests).toHaveLength(1); expect(page.archive().context!.runs).toEqual([]);
  });
});

describe('失败什么都不改', () => {
  const started = async (step: WireStep, options: WireOptions = {}) => {
    const { page, wire } = await open([say('答一', 900), step], options); await page.control.create('公告', 'notice'); await page.runTask(await configure(page), '问一'); return { page, wire, before: snapshot(page) };
  };
  it.each<[string, WireStep, string, string]>([
    ['写摘要出错', { status: 500 }, '', ''],
    ['摘要被截断', { text: '写到一半', finishReason: 'length' }, 'MODEL_OUTPUT_LENGTH', '没写完'],
    ['摘要是空的', { text: '  \n' }, 'CONTEXT_SUMMARY_EMPTY', '空的'],
    ['摘要超过 1,900 字', { text: '长'.repeat(1901) }, 'CONTEXT_SUMMARY_TOO_LONG', '1901 字'],
  ])('%s：说明原因，不重试，上下文和以前一样', async (_name, step, code, words) => {
    const { page, wire, before } = await started(step), attempt = await compact(page, 'compact', tuned());
    expect(attempt).toMatchObject({ trigger: 'manual', status: 'failed', compactionId: null }); expect(attempt.reason!.message).toMatch(/[一-鿿]/);
    if (code) expect(attempt.reason).toMatchObject({ code, message: expect.stringContaining(words) });
    expect(wire.requests).toHaveLength(2); const after = snapshot(page);
    expect({ ...after, context: { ...after.context!, runs: [] } }).toEqual(before); expect(after.context!.runs).toHaveLength(1);
    expect((await page.stored()).context).toEqual(page.archive().context); expect(page.control.getSnapshot().canStart).toBe(true);
  });
  it('正好 1,900 字可以', async () => { const { page } = await started({ text: '长'.repeat(1900) }); expect(await compact(page, 'compact', tuned())).toMatchObject({ status: 'completed' }); });
  it('没有可以整理的旧内容：一次模型都不调用', async () => {
    const { page, wire } = await started({ text: '不该写' }); expect(await compact(page)).toMatchObject({ status: 'failed', reason: { code: 'CONTEXT_NOTHING_OLD' } }); expect(wire.requests).toHaveLength(1);
  });
  it('写到一半点停止：什么都不改；压缩运行不收补充和下一任务', async () => {
    const held = gate(); let calls = 0; const { page, wire, before } = await started({ text: '不该用上' }, { beforeModel: () => ++calls === 2 ? held.wait : undefined });
    await page.control.compact(await configure(page, tuned())); await until(() => wire.requests.length, count => count === 2); expect(page.run()).toMatchObject({ purpose: 'compaction', status: 'running' }); expect(page.control.getSnapshot().compaction).toMatchObject({ trigger: 'manual', status: 'running' });
    await expect(page.control.submit('补充', 'supplement')).rejects.toMatchObject({ code: 'SESSION_RUN_ENDED' }); await expect(page.control.submit('下一个', 'followUp')).rejects.toMatchObject({ code: 'SESSION_RUN_ENDED' });
    await page.control.stop(); held.release(); await page.settle(); const after = snapshot(page);
    expect(page.control.getSnapshot().compaction).toMatchObject({ status: 'failed', reason: { code: 'RUN_CANCELLED' } }); expect({ ...after, context: { ...after.context!, runs: [] } }).toEqual(before);
  });
  it('开始之前就存不下：一次模型都不调用', async () => {
    const { page, wire, before } = await started({ text: '不该写' });
    vi.spyOn(page.store, 'saveRun').mockRejectedValue(new DOMException('full', 'QuotaExceededError')); await page.control.compact(await configure(page, tuned())); await page.settle(state => state.phase === 'saveFailed' && !page.backend.active());
    expect(wire.requests).toHaveLength(1); vi.restoreAllMocks(); await page.control.retrySave(); expect(page.archive().context!.applied).toEqual(before.context!.applied); expect(page.control.getSnapshot().canStart).toBe(true);
  });
  it('压缩写好了但存不下：先不放开工作区；重试保存以后才生效，不重新调用模型', async () => {
    const { page, wire, before } = await started({ text: '摘要' }); vi.spyOn(page.store, 'persistCompaction').mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
    await page.control.compact(await configure(page, tuned())); await page.settle(state => state.phase === 'saveFailed' && !page.backend.active());
    expect(page.archive().context).toEqual(before.context); expect(page.control.getSnapshot()).toMatchObject({ canStart: false, hasUnsavedResults: true }); await expect(page.control.undoCompaction()).rejects.toThrow();
    await page.control.retrySave(); expect(page.control.getSnapshot().compaction).toMatchObject({ status: 'completed' }); expect(wire.requests).toHaveLength(2); expect(status(page).messages).toEqual([summaryMessage('摘要')]); expect((await page.stored()).context).toEqual(page.archive().context);
  });
});

describe('撤销和试压缩', () => {
  it('试两种设置：结果都存着，现在的上下文不变；选定以后才生效，撤销回到选定之前；刷新以后都还在', async () => {
    const browser = sessionBrowser(), wire = sessionWire({ steps: [say('答一', 700, 100), say('答二', 850, 50), { text: '短摘要' }, { text: '稳摘要' }, say('答三', 300)] }), options = { wire, browser, extraLevel, levelId: 'test-compaction', solution: solution(2) };
    const page = await sessionPage(options); pages.push(page);
    await page.control.create('公告', 'notice'); await page.runTask(await configure(page), '问一'); await page.runTask(await configure(page), '问二'); const full = status(page, 4).messages;
    // 超过了阈值，可是这两句话都在“保留近期内容”以内，没有旧内容可以整理：不会自动压缩。把保留调成 0 才会。
    expect(status(page, 4)).toMatchObject({ usedTokens: 900, estimated: false, willCompact: false }); expect(page.control.contextStatus(tuned({}, 4))).toMatchObject({ usedTokens: 900, willCompact: true });
    const short = await compact(page, 'tryCompaction', tuned({ instructions: '用一句话概括上面的对话' })), steady = await compact(page, 'tryCompaction', tuned({ keepUserMessages: true }));
    expect([short.trigger, steady.trigger]).toEqual(['trial', 'trial']); expect(wire.requests[2]!.at(-1)).toEqual(user('用一句话概括上面的对话')); expect(wire.requests[3]!.slice(0, -1)).toEqual(full);
    const tried = status(page, 4); expect(tried.messages).toEqual(full); expect(tried).toMatchObject({ compaction: null, canUndo: false, usedTokens: 900, willCompact: false }); expect(page.control.contextStatus(tuned({}, 4))!.willCompact).toBe(true); expect(tried.trials.map(record => record.summary)).toEqual(['短摘要', '稳摘要']);
    expect(tried.trials[0]!.estimatedTokens.after).toBeLessThan(tried.trials[1]!.estimatedTokens.after); expect(tried.trials[0]!.estimatedTokens.before).toBe(tried.estimatedTokens);
    await page.control.chooseCompaction(steady.compactionId!); expect(status(page, 4)).toMatchObject({ canUndo: true, usedTokens: null, willCompact: false, messages: [user('问一'), user('问二'), summaryMessage('稳摘要')] });
    // 换成另一份；撤销回到刚才那份，再撤销回到没压缩。
    await page.control.chooseCompaction(short.compactionId!); await page.control.undoCompaction(); expect(status(page, 4).compaction!.compactionId).toBe(steady.compactionId); await page.control.undoCompaction();
    expect(status(page, 4)).toMatchObject({ messages: full, usedTokens: 900, willCompact: false }); expect(page.control.contextStatus(tuned({}, 4))!.willCompact).toBe(true);
    await expect(page.control.undoCompaction()).rejects.toMatchObject({ code: 'SESSION_COMPACTION_NONE' }); await expect(page.control.chooseCompaction('没有这份')).rejects.toMatchObject({ code: 'SESSION_COMPACTION_NONE' });
    await page.control.chooseCompaction(steady.compactionId!); const saved = page.archive().context; pages.splice(pages.indexOf(page), 1); await page.close();
    const next = await sessionPage(options); pages.push(next); expect(next.archive().context).toEqual(saved); expect(status(next).messages).toHaveLength(3);
    await next.runTask(await configure(next), '问三'); expect(withoutSystem(wire.requests[4]!)).toEqual([user('问一'), user('问二'), summaryMessage('稳摘要'), user('问三')]); expect(status(next, 4).usedTokens).toBe(310);
  });
  it('运行时不能压缩、撤销、选定', async () => {
    const held = gate(); let calls = 0; const { page, wire } = await open([say('答一'), { text: '摘要' }], { beforeModel: () => ++calls === 3 ? held.wait : undefined });
    await page.control.create('公告', 'notice'); const configuration = await configure(page, tuned()); await page.runTask(configuration, '问一'); const { compactionId } = await compact(page, 'compact', tuned());
    await page.begin(configuration, '问二'); await until(() => wire.requests.length, count => count === 3);
    for (const attempt of [() => page.control.compact(configuration), () => page.control.undoCompaction(), () => page.control.chooseCompaction(compactionId!)]) await expect(attempt()).rejects.toMatchObject({ code: 'SESSION_WORKSPACE_ACTIVE' });
    held.release(); await page.settle();
  });
});

describe('教学窗口', () => {
  it('一次调用返回后真实输入超过窗口：停下，回答不保存，用专门的错误码；真实用量记下来了', async () => {
    const { page, wire } = await open([{ urls: [tutorial], usage: { input: 400, output: 20 } }, say('放不下的回答', 1001, 30)]);
    await page.control.create('公告', 'notice'); await page.runTask(await configure(page), '读资料');
    const [report] = page.archive().reports; expect(report).toMatchObject({ status: 'failed' }); expect(report!.diagnostics.at(-1)).toMatchObject({ code: 'CONTEXT_WINDOW_EXCEEDED', source: 'limit', message: expect.stringContaining('1001') });
    // 读到的资料已经存下，超出那次的回答没有。
    expect(page.archive().history.groups.map(group => group.kind)).toEqual(['toolBatch']); expect(JSON.stringify(page.archive().history)).not.toContain('放不下的回答'); expect(wire.requests).toHaveLength(2);
    expect(status(page, 4)).toMatchObject({ lastUsage: { inputTokens: 1001, outputTokens: 30 }, usedTokens: 1031, willCompact: true, remainingTokens: null }); expect((await page.stored()).context!.usage).toMatchObject({ inputTokens: 1001 });
  });
  it('刚好等于窗口不算超', async () => {
    const { page } = await open([say('正好', 1000)]); await page.control.create('公告', 'notice'); await page.runTask(await configure(page, 4), '问一'); expect(page.run()!.status).toBe('completed');
  });
  it('思考不算进窗口：传回去的按字数去掉，回答里的按服务商报的数去掉', async () => {
    // 400 个汉字的思考，估 300 token。第二次报 1,200，去掉它是 900，放得下。
    const steps = [{ ...say('回答一', 100, 320), reasoning: '想'.repeat(400), usage: { input: 100, output: 320, reasoning: 300 } }, { ...say('回答二'), reasoning: '再想', usage: { input: 1200, output: 60, reasoning: 50 } }];
    const thinking = solution(4); for (const binding of thinking.bindings) if (binding.kind === 'model') binding.options = { thinking: 'enabled' };
    const { page, wire } = await open(steps); await page.control.create('公告', 'notice'); const configuration = await configure(page, thinking);
    await page.runTask(configuration, '问一'); expect(status(page, 4)).toMatchObject({ lastUsage: { inputTokens: 100, outputTokens: 20 }, usedTokens: 120 });
    await page.runTask(configuration, '问二'); expect(page.run()!.status).toBe('completed'); expect(status(page, 4)).toMatchObject({ lastUsage: { inputTokens: 900, outputTokens: 10 }, usedTokens: 910 });
    expect(wire.requests[1]!.find(message => message.role === 'assistant')).toEqual({ role: 'assistant', content: '回答一', reasoning_content: '想'.repeat(400) });
  });
  it('服务商没返回用量：按课程的估算数判窗口和阈值，页面上标明是估的', async () => {
    const { page, wire } = await open([{ text: '没有用量' }, { text: '还是没有' }, { text: '放不下了' }]); await page.control.create('公告', 'notice'); await page.runTask(await configure(page, 4), '问一');
    const first = status(page, 4), usage = first.lastUsage!; expect(usage).toMatchObject({ inputTokens: null, outputTokens: null }); expect(usage.estimatedInputTokens).toBeGreaterThan(0);
    expect(first).toMatchObject({ usedTokens: usage.estimatedInputTokens + usage.estimatedOutputTokens!, estimated: true, willCompact: false }); expect(first.remainingTokens).toBe(800 - first.usedTokens!);
    await page.runTask(await configure(page, 4), '问二'); expect(page.run()!.status).toBe('completed'); expect(wire.requests).toHaveLength(2);
    // 估出来超过窗口，和真实数超过一样停下。
    await page.runTask(await configure(page, 4), '雨'.repeat(1400)); expect(page.archive().reports.at(-1)).toMatchObject({ status: 'failed' }); expect(page.archive().reports.at(-1)!.diagnostics.at(-1)).toMatchObject({ code: 'CONTEXT_WINDOW_EXCEEDED', message: expect.stringContaining('按字数估') });
  });
});

describe('自动压缩', () => {
  it('上一次的输入加输出超过阈值：运行开始时先压缩，再用新的上下文干活；刚压缩完不会接着再压', async () => {
    const { page, wire } = await open([say('答一', 700, 100), say('答二', 790, 11), { text: '自动写的摘要', usage: { input: 3000, output: 20 } }, say('答三', 200, 20), say('答四', 220, 20), { text: '手动写的摘要' }]);
    await page.control.create('公告', 'notice'); const value = tuned({}, 4), configuration = await configure(page, value), next = () => page.control.contextStatus(value)!;
    await page.runTask(configuration, '问一'); expect(next()).toMatchObject({ threshold: { percent: 80, tokens: 800 }, usedTokens: 800, willCompact: false, remainingTokens: 0 });
    await page.runTask(configuration, '问二'); expect(wire.requests).toHaveLength(2); expect(next()).toMatchObject({ usedTokens: 801, willCompact: true });
    const runId = await page.runTask(configuration, '问三');
    expect(wire.requests[2]).toEqual([user('问一'), model('答一'), user('问二'), model('答二'), user(COMPACTION_INSTRUCTIONS)]); expect(withoutSystem(wire.requests[3]!)).toEqual([summaryMessage('自动写的摘要'), user('问三')]);
    expect(page.archive().reports.find(report => report.runId === runId)).toMatchObject({ status: 'completed', budget: { modelCalls: 2 } }); expect(page.control.getSnapshot().compaction).toMatchObject({ trigger: 'automatic', status: 'completed', runId });
    const { context } = page.archive(); expect(context).toMatchObject({ compactions: [{ trigger: 'automatic', runId }], runs: [], usage: { inputTokens: 200, compactionId: context!.applied[0] } }); expect((await page.stored()).context).toEqual(context);
    expect(next()).toMatchObject({ usedTokens: 220, willCompact: false }); await page.runTask(configuration, '问四'); expect(wire.requests).toHaveLength(5); expect(page.archive().history.unverifiableGroupIds).toEqual([]);
    // 接进主流程以后，“压缩”照样只运行这一组。
    expect(await compact(page, 'compact', value)).toMatchObject({ trigger: 'manual', status: 'completed' }); expect(wire.requests).toHaveLength(6); expect(page.archive().context!.runs[0]!.report.budget.modelCalls).toBe(1);
  });
  it('自动接着做的下一任务，开始时也先检查用量', async () => {
    const held = gate(); let calls = 0; const { page, wire } = await open([say('答一', 900), { text: '摘要' }, say('答二', 100)], { beforeModel: () => ++calls === 1 ? held.wait : undefined }); await page.control.create('公告', 'notice');
    await page.begin(await configure(page, tuned({}, 4)), '问一'); await page.control.submit('排着的任务', 'followUp'); held.release(); await page.settle(state => state.canStart && page.archive().reports.length === 2);
    expect(wire.requests[1]).toEqual([user('问一'), model('答一'), user(COMPACTION_INSTRUCTIONS)]); expect(withoutSystem(wire.requests[2]!)).toEqual([summaryMessage('摘要'), user('排着的任务')]); expect(page.archive().reports.map(report => report.status)).toEqual(['completed', 'completed']);
  });
  it('自动压缩失败：那次运行也失败，上下文不变；任务退回“已暂停”，可以手动继续', async () => {
    const { page, wire } = await open([say('答一', 900), { text: '' }, { text: '这次写好了' }, say('答二', 100)]); await page.control.create('公告', 'notice'); const configuration = await configure(page, tuned({}, 4));
    await page.runTask(configuration, '问一'); const { usage } = page.archive().context!, input = await page.begin(configuration, '重要的任务'), runId = page.run()!.connection.runId; await page.settle();
    expect(page.archive().reports.find(report => report.runId === runId)).toMatchObject({ status: 'failed', diagnostics: [{ code: 'CONTEXT_SUMMARY_EMPTY' }] }); expect(page.control.getSnapshot().compaction).toMatchObject({ trigger: 'automatic', status: 'failed', reason: { code: 'CONTEXT_SUMMARY_EMPTY' } });
    expect(page.archive().context).toMatchObject({ applied: [], compactions: [], usage }); const returned = { inputId: input.inputId, state: 'paused', text: '重要的任务', consumedByRunId: null };
    expect(page.archive().inputs.find(item => item.inputId === input.inputId)).toMatchObject(returned); expect((await page.stored()).inputs.find(item => item.inputId === input.inputId)).toMatchObject(returned);
    await page.control.start(configuration, input.inputId); await page.settle(); expect(page.run()!.status).toBe('completed'); expect(wire.requests.at(-1)!.at(-1)).toEqual(user('重要的任务')); expect(page.archive().history.unverifiableGroupIds).toEqual([]);
  });
  it('自动压缩写到一半点停止：运行停下，上下文不变，任务退回“已暂停”', async () => {
    const held = gate(); let calls = 0; const { page, wire } = await open([say('答一', 900)], { beforeModel: () => ++calls === 2 ? held.wait : undefined }); await page.control.create('公告', 'notice'); const configuration = await configure(page, tuned({}, 4));
    await page.runTask(configuration, '问一'); const { context } = page.archive(), input = await page.begin(configuration, '问二'); await until(() => wire.requests.length, count => count === 2); await page.control.stop(); held.release(); await page.settle();
    expect(page.archive().context).toEqual(context); expect(page.archive().inputs.find(item => item.inputId === input.inputId)!.state).toBe('paused'); expect(page.control.getSnapshot().compaction).toMatchObject({ trigger: 'automatic', status: 'failed', reason: { code: 'RUN_CANCELLED' } });
  });
  it('任务已经发给模型以后才失败：和第五关一样保持“已读取”，也不算压缩失败', async () => {
    const { page } = await open([say('太大', 1001)]); await page.control.create('公告', 'notice'); const input = await page.begin(await configure(page, 4), '问一'); await page.settle();
    expect(page.archive().inputs.find(item => item.inputId === input.inputId)).toMatchObject({ state: 'consumed' }); expect(page.control.getSnapshot().compaction).toBeUndefined();
  });
});

describe('刷新和两个标签页', () => {
  it('压缩到一半刷新：记成中断，什么都不改，不重发', async () => {
    const browser = sessionBrowser(), held = gate(); let calls = 0; const wire = sessionWire({ steps: [say('答一', 900)], beforeModel: () => ++calls === 2 ? held.wait : undefined }), options = { wire, browser, extraLevel, levelId: 'test-compaction', solution: solution(2) };
    const page = await sessionPage(options); await page.control.create('公告', 'notice'); await page.runTask(await configure(page), '问一'); const before = page.archive().context;
    await page.control.compact(await configure(page, tuned())); await until(() => wire.requests.length, count => count === 2); await page.close(); held.release();
    const next = await sessionPage(options); pages.push(next);
    expect(next.control.getSnapshot()).toMatchObject({ canStart: true, run: { status: 'interrupted', purpose: 'compaction' } }); expect((await next.lease())!.ownerId).toBeNull();
    expect(next.archive().context).toEqual({ ...before, runs: [{ purpose: 'compaction', report: expect.objectContaining({ status: 'interrupted' }) }] }); expect(next.archive().reports).toHaveLength(1); expect(wire.requests).toHaveLength(2);
  });
  it('一个标签页在压缩时，另一个不能动；压缩、撤销以后，空闲的那个自动看到', async () => {
    const browser = sessionBrowser(), held = gate(); let calls = 0; const wire = sessionWire({ steps: [say('答一', 900), { text: '摘要' }], beforeModel: () => ++calls === 2 ? held.wait : undefined }), options = { wire, browser, extraLevel, levelId: 'test-compaction', solution: solution(2) };
    const one = await sessionPage(options), other = await sessionPage(options); pages.push(one, other);
    const { agentSessionId } = await one.control.create('公告', 'notice'); await one.runTask(await configure(one), '问一'); await other.settle(state => state.canStart && other.archive(agentSessionId)?.history.groups.length === 1);
    await one.control.compact(await configure(one, tuned())); await until(() => wire.requests.length, count => count === 2); await other.settle(state => state.otherTab); await expect(other.control.undoCompaction(agentSessionId)).rejects.toMatchObject({ code: expect.stringMatching(/SESSION_(OTHER_TAB|COMPACTION_NONE)/) });
    await expect(other.control.compact(await configure(other), agentSessionId)).rejects.toMatchObject({ code: 'SESSION_OTHER_TAB' });
    held.release(); await one.settle(); await other.settle(state => state.canStart && other.archive(agentSessionId).context?.applied.length === 1);
    await one.control.undoCompaction(agentSessionId); await other.settle(state => state.canStart && other.archive(agentSessionId).context?.applied.length === 0);
  });
});

it('五轮都能做完：没有新组件的轮次由关卡自己判断；最后交付通过', async () => {
  const { page } = await open([say('看过日志', 300), say('记住要求', 320), { text: '第 2 轮的摘要' }, say('接着干', 100), { text: '短' }, { text: '稳' }, say('重读', 790, 60), { text: '自动摘要' }, say('草稿', 200), say('正式公告', 260)]);
  const session = await page.control.create('公告', 'notice'), done = () => [1, 2, 3, 4, 5].filter(round => roundPractised(compactionDefinition, round, page.archive()));
  const run = async (round: number, text: string) => page.runTask(await configure(page, round === 1 ? 1 : tuned({}, round)), text);
  await run(1, '读日志'); expect(done()).toEqual([]); await run(1, '记要求'); expect(done()).toEqual([1]);
  await compact(page, 'compact', tuned()); expect(done()).toEqual([1]); await run(2, '接着干'); expect(done()).toEqual([1, 2]);
  await page.control.undoCompaction(); await compact(page, 'tryCompaction', tuned()); const steady = await compact(page, 'tryCompaction', tuned({ keepUserMessages: true })); expect(done()).toEqual([1, 2]);
  await page.control.chooseCompaction(steady.compactionId!); expect(done()).toEqual([1, 2, 3]);
  await run(4, '重读两份'); expect(done()).toEqual([1, 2, 3]); await run(4, '再来一次'); expect(done()).toEqual([1, 2, 3, 4]);
  const configuration = await configure(page, tuned({}, 4)), notice = await page.runTask(configuration, '写正式公告'); expect(done()).toEqual([1, 2, 3, 4, 5]);
  const delivered = await page.control.deliver({ configurationFingerprint: configuration.configurationFingerprint, works: [{ topic: 'notice', agentSessionId: session.agentSessionId, runs: { notice } }] });
  expect(delivered.report, JSON.stringify(delivered.report)).toMatchObject({ status: 'passed' });
});
it('没开上下文管理的关卡：不记用量，没有压缩，存档里也没有这一项', async () => {
  const wire = sessionWire({ steps: [say('答一', 999_999)] }), page = await sessionPage({ wire }); pages.push(page); await page.control.create('A', 'mailing'); const configuration = await page.configure(); await page.runTask(configuration, '问一');
  expect(page.run()!.status).toBe('completed'); expect(page.archive()).not.toHaveProperty('context'); expect(await page.stored()).not.toHaveProperty('context'); expect(page.control.windowTokens).toBeNull(); expect(page.control.contextStatus(page.solution)).toBeNull();
  await expect(page.control.compact(configuration)).rejects.toMatchObject({ code: 'SESSION_COMPACTION_UNWIRED' }); expect(wire.requests).toHaveLength(1);
});
