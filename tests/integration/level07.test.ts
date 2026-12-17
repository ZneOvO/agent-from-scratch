// 第七关从头到尾：只看清单、读取正文、换个会话出问答、交付。页面控制、存储、引擎、判分都是正式代码，只有模型和网页是假线路。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import { contextReference, EXAMPLE_SKILLS, PARCELS_FAQ_PROMPT, skillBodyIn, skillsDefinition, skillsInContext, skillsReference, SKILLS_INPUTS, STATION_CABINET } from '../../packages/levels/src';
import { roundPractised } from '../../packages/levels/src/session-level';
import { sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const parcels = STATION_CABINET.parcels.url, [notice, faqCard] = EXAMPLE_SKILLS.map(item => item.name) as [string, string];
/** 《代收包裹须知》的原文，做成一页网页给假线路。 */
const material = readFileSync('packages/levels/materials/cabinet/parcels.md', 'utf8').split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => `<p>${line.replace(/^- /, '')}</p>`).join('');
const html = `<html><head><meta charset="utf-8"><title>代收包裹须知</title></head><body><article><h1>代收包裹须知</h1>${material}</article></body></html>`;
const solution = (round: number) => skillsReference(contextReference(sessionSolution(5), 5), round);
const skills = async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill));
async function open(steps: WireStep[]) { const wire = sessionWire({ steps, pages: { [parcels]: html } }), page = await sessionPage({ wire, levelId: 'skills-resources', solution: solution(2), skills }); pages.push(page); return { page, wire }; }
const say = (text: string, input = 1200): WireStep => ({ text, usage: { input, output: 200 } });
const faq = (patch: Partial<{ answer: string }> = {}) => JSON.stringify({ formatVersion: '1.0.0', kind: 'faq', title: '问答：代收包裹', items: [
  { question: '包裹能免费放几天？', answer: '3 天，到站那天算第 1 天。', basis: '包裹到站以后，免费保管 3 天。', source: '代收包裹须知' },
  { question: '过了免费的日子怎么收钱？', answer: '第 4 天起每天 1 元。', basis: '第 4 天起，每天收 1 元保管费。', source: '代收包裹须知' },
  { question: '能不能托人代领？', answer: '可以，代领的人要带取件条。', basis: '可以托人代领，代领的人要带上那张取件条', source: '代收包裹须知', ...patch },
] });
const done = (page: SessionPage) => [1, 2, 3].map(round => roundPractised(skillsDefinition, round, page.archive()));

describe('第七关：代收包裹', () => {
  it('三轮走完并通关：清单只有名字和用途；正文读了才进上下文；新会话出的问答通过', async () => {
    const { page, wire } = await open([
      say('有两份：写告示和出问答。'),
      { skills: [notice], usage: { input: 1300, output: 30 } }, say('告示写好了。', 2100),
      { skills: [faqCard], usage: { input: 1300, output: 30 } }, { urls: [parcels], usage: { input: 2200, output: 30 } }, say(faq(), 3000),
      say(faq({ answer: '不可以，要本人来取。' }), 3000),
    ]);
    const first = await page.control.create('糖糖的告示', 'parcels'), run = async (round: number, text: string) => page.runTask(await page.configure(solution(round)), text);
    // 第 1 轮：清单接在系统提示后面，正文不在里面
    await run(1, SKILLS_INPUTS.list); expect(done(page)).toEqual([true, false, false]);
    const system = wire.requests[0]!.find(message => message.role === 'system')!.content as string;
    expect(system).toContain(notice); expect(system).toContain(faqCard); expect(system).not.toContain(EXAMPLE_SKILLS[0]!.skill.body);
    // 第 2 轮：读了“写告示”，下一次请求里才有正文
    const runId = await run(2, SKILLS_INPUTS.notice); expect(done(page)).toEqual([true, true, false]);
    expect(skillsInContext(page.archive(), runId)).toEqual([{ name: notice, fromRequest: 2 }]);
    const hasBody = (messages: typeof wire.requests[number]) => messages.some(message => skillBodyIn(message) === notice);
    expect(hasBody(wire.requests[1]!)).toBe(false); expect(hasBody(wire.requests[2]!)).toBe(true);
    // 第 3 轮：换个新会话，读“出问答”和资料，交出问答
    const second = await page.control.create('周老师的问答', 'parcels'); await page.control.select(second.agentSessionId);
    const final = await run(3, PARCELS_FAQ_PROMPT); expect(done(page)).toEqual([true, true, true]);
    expect(page.control.getSnapshot().archives.find(item => item.session.agentSessionId === first.agentSessionId)!.history.groups.length).toBeGreaterThan(0);
    const { configurationFingerprint } = await page.configure(solution(3)), calls = wire.requests.length;
    const deliver = (runId: string) => page.control.deliver({ configurationFingerprint, works: [{ topic: 'parcels', agentSessionId: second.agentSessionId, runs: { faq: runId } }] });
    const passed = await deliver(final); expect(passed.report, JSON.stringify(passed.report)).toMatchObject({ status: 'passed' });
    expect(passed.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { levelId: 'skills-resources' } }); expect(wire.requests).toHaveLength(calls);
    // 同一个会话里再出一份：会话里有了别的运行，答案也错了
    const rejected = await deliver(await run(3, PARCELS_FAQ_PROMPT));
    expect(rejected.report).toMatchObject({ status: 'not_passed' }); expect(rejected.report.works[0]!.diagnostics.map(item => item.code)).toEqual(expect.arrayContaining(['FAQ_FRESH_SESSION']));
  }, 120_000);
  it('改了任务原文就不通过；照原文、读了资料就通过', async () => {
    const { page } = await open([say(faq(), 2000), { urls: [parcels], usage: { input: 2000, output: 30 } }, say(faq(), 2600)]);
    const configuration = await page.configure(solution(3));
    const deliver = async (text: string) => { const session = await page.control.create('问答', 'parcels'); await page.control.select(session.agentSessionId); const runId = await page.runTask(configuration, text); return (await page.control.deliver({ configurationFingerprint: configuration.configurationFingerprint, works: [{ topic: 'parcels', agentSessionId: session.agentSessionId, runs: { faq: runId } }] })).report.works[0]!; };
    const changed = await deliver(`${PARCELS_FAQ_PROMPT}再加一道。`);
    expect(changed.status).toBe('not_passed'); expect(changed.diagnostics.map(item => item.code)).toEqual(expect.arrayContaining(['FAQ_PROMPT']));
    const work = await deliver(PARCELS_FAQ_PROMPT); expect(work, JSON.stringify(work.diagnostics)).toMatchObject({ status: 'passed' });
  }, 60_000);
});
