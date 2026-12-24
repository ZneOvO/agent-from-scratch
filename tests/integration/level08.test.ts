// 第八关从头到尾：两个对话互不相通、记下站长的习惯、新对话自动带上、改掉一条划掉一条、在新对话里交回信。
// 页面控制、存储、引擎、记忆、判分都是正式代码，只有模型和网页是假线路。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { memoryNotesIn, skillSnapshot } from '@agent-learning/contracts';
import { contextReference, EXAMPLE_SKILLS, MEMORY_INPUTS, MEMORY_PROMPT, memoryDefinition, memoryReference, skillsReference, STATION_CABINET } from '../../packages/levels/src';
import { roundPractised } from '../../packages/levels/src/session-level';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const { url, name } = STATION_CABINET.lostAndFound;
/** 《失物招领办法》的原文，做成一页网页给假线路。 */
const material = readFileSync('packages/levels/materials/cabinet/lost-and-found.md', 'utf8').split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => `<p>${line.replace(/^- /, '')}</p>`).join('');
const html = `<html><head><meta charset="utf-8"><title>${name}</title></head><body><article><h1>${name}</h1>${material}</article></body></html>`;
const solution = (round: number) => memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), round);
const skills = async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill));
const say = (text: string, input = 1200): WireStep => ({ text, usage: { input, output: 200 } });
const call = (tool: string, args: Record<string, unknown>) => ({ name: tool, arguments: args });
const remember = (content: string, quote: string) => call('remember', { content, quote });
const letter = `${MEMORY_INPUTS.umbrella.slice(0, 3)}您好，蓝伞在驿站保管 30 天，还领得到。领取不收钱，说对伞的两处特征就行。\n出处：${name}`;
async function open(steps: WireStep[]) {
  const wire = sessionWire({ steps, pages: { [url]: html } }), memory = sessionMemory();
  const page = await sessionPage({ wire, levelId: 'long-term-memory', solution: solution(4), skills, memory }); pages.push(page);
  return { page, wire, memory };
}
const done = (page: SessionPage) => [1, 2, 3, 4].map(round => roundPractised(memoryDefinition, round, page.archive(), page.control.getSnapshot().archives));
const notesOf = (messages: Parameters<typeof memoryNotesIn>[0]) => memoryNotesIn(messages).map(note => note.content);

describe('第八关：失物招领', () => {
  it('四轮走完并通关：新对话带上站长的习惯；改过的用新的，划掉的不再发', async () => {
    const habits = ['回信开头写“您好”', '一封回信不超过 80 个字', '最后一行写“出处：”加资料名', '信里别写收不收钱、收多少钱，让客人到登记台问'];
    const { page, wire, memory } = await open([
      say('好的，我记住了。'), say('您好，手套请交到登记台。\n出处：失物招领办法'),
      { tools: [remember(habits[0]!, '开头写“您好”'), remember(habits[1]!, '一封回信不超过 80 个字')], usage: { input: 1500, output: 60 } },
      { tools: [remember(habits[2]!, '最后一行写“出处：”加资料名'), remember(habits[3]!, '信里别写收不收钱、收多少钱，让客人到登记台问')], usage: { input: 1700, output: 60 } },
      say('都记下了。', 1800),
      { urls: [url], usage: { input: 2000, output: 30 } }, say('您好，手套交到登记台，保管 30 天。\n出处：失物招领办法', 2600),
      { tools: [call('revise', { id: 'm1', content: '回信开头先写客人的称呼，再写“您好”，比如“李阿姨您好”', quote: '回信开头改成先写客人的称呼，再写“您好”' }), call('forget', { id: 'm4', quote: '钱的那条不用了' })], usage: { input: 1900, output: 60 } },
      say('改好了。', 2000),
      { urls: [url], usage: { input: 2100, output: 30 } }, say(letter, 2700),
    ]);
    const run = async (round: number, text: string, title?: string) => { if (title) await page.control.select((await page.control.create(title, 'lost-and-found')).agentSessionId); return page.runTask(await page.configure(solution(round)), text); };
    // 第 1 轮：在一个对话里交代习惯，再开一个对话，那边不知道
    await run(1, MEMORY_INPUTS.habits, '交代习惯'); await run(1, MEMORY_INPUTS.glove, '王大爷的手套');
    expect(done(page)[0]).toBe(true);
    expect(wire.requests[1]!.some(message => message.content?.includes('您好') && message.role === 'user')).toBe(false);
    // 第 2 轮：接上 remember，一次回复记两条，分两次回复记完四条
    await run(2, MEMORY_INPUTS.habits, '再交代一次'); expect(done(page)[1]).toBe(true);
    expect((await memory.read(page.workspaceId)).entries.map(entry => entry.content)).toEqual(habits);
    // 第 3 轮：新对话第一次请求就带着四条
    const glove = wire.requests.length; await run(3, MEMORY_INPUTS.glove, '手套又来了'); expect(done(page)[2]).toBe(true);
    expect(notesOf(wire.requests[glove]!)).toEqual(habits);
    // 第 4 轮：改一条、划掉一条，再开新对话回李阿姨
    await run(4, MEMORY_INPUTS.change, '站长改主意'); expect(done(page)[3]).toBe(false);
    const umbrella = wire.requests.length, final = await run(4, MEMORY_PROMPT, '李阿姨的伞'); expect(done(page)[3]).toBe(true);
    const sent = notesOf(wire.requests[umbrella]!);
    expect(sent).toHaveLength(3); expect(sent[0]).toContain('李阿姨您好'); expect(sent.some(note => note.includes('收不收钱'))).toBe(false);
    const { configurationFingerprint } = await page.configure(solution(4)), calls = wire.requests.length, sessionId = page.control.getSnapshot().selectedSession!;
    const passed = await page.control.deliver({ configurationFingerprint, works: [{ topic: 'lost-and-found', agentSessionId: sessionId, runs: { reply: final } }] });
    expect(passed.report, JSON.stringify(passed.report)).toMatchObject({ status: 'passed' });
    expect(passed.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { levelId: 'long-term-memory' } }); expect(wire.requests).toHaveLength(calls);
  }, 120_000);
  it('长期记忆没接上、或钱的那条还在，就不通过', async () => {
    const { page, memory } = await open([{ urls: [url], usage: { input: 2000, output: 30 } }, say(letter, 2600), { urls: [url], usage: { input: 2000, output: 30 } }, say(letter, 2600)]);
    const deliver = async () => {
      const session = await page.control.create('李阿姨的伞', 'lost-and-found'); await page.control.select(session.agentSessionId);
      const configuration = await page.configure(solution(4)), runId = await page.runTask(configuration, MEMORY_PROMPT);
      return (await page.control.deliver({ configurationFingerprint: configuration.configurationFingerprint, works: [{ topic: 'lost-and-found', agentSessionId: session.agentSessionId, runs: { reply: runId } }] })).report.works[0]!;
    };
    const empty = await deliver();
    expect(empty.status).toBe('not_passed'); expect(empty.diagnostics.map(item => item.code)).toEqual(expect.arrayContaining(['MEMORY_NOT_SENT']));
    // 学习者在记忆页自己写进两条：称呼那条和钱那条
    await memory.apply(page.workspaceId, { kind: 'remember', content: '回信开头先写客人的称呼，再写“您好”', source: { by: 'panel', at: '2026-12-17T10:00:00.000Z' } });
    await memory.apply(page.workspaceId, { kind: 'remember', content: '信里别写收不收钱', source: { by: 'panel', at: '2026-12-17T10:00:00.000Z' } });
    const money = await deliver();
    expect(money.status).toBe('not_passed'); expect(money.diagnostics.map(item => item.code)).toEqual(expect.arrayContaining(['MEMORY_MONEY_KEPT']));
    expect(money.diagnostics.map(item => item.code)).not.toContain('MEMORY_NOT_SENT');
  }, 60_000);
});
