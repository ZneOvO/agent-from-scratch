// 用 Skill 的关卡：运行开始时把可用列表存一份进运行记录。中途改 Skill，不影响这次运行。
// 这里只看会话控制存的那一份；模型真的读 Skill 要等第七关接进页面。
import { afterEach, describe, expect, it } from 'vitest';
import type { SkillSnapshot } from '@agent-learning/contracts';
import { gate, sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage } from '../../../tests/fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close().catch(() => undefined); });
async function open(options: Parameters<typeof sessionPage>[0]) { const page = await sessionPage(options); pages.push(page); return page; }
const SKILLS: SkillSnapshot = [{ name: 'notice-card', description: '把资料写成告示。', body: '# 写告示' }, { name: 'faq-card', description: '把资料写成问答。', body: '# 出问答' }];
const fromPage: SkillSnapshot = [{ name: 'from-page', description: '页面传来的', body: '不该被用' }];
const saved = async (page: SessionPage, runId: string) => (await page.store.readRun(runId))!.request!;

describe('运行开始时存一份可用列表', () => {
  it('存进运行记录的是启动那一刻的列表；页面传来的那一份不算数', async () => {
    const list = structuredClone(SKILLS), page = await open({ wire: sessionWire(), skills: async () => structuredClone(list) });
    await page.control.create('A', 'mailing');
    const runId = await page.runTask({ ...await page.configure(), skills: fromPage }, '任务');
    expect((await saved(page, runId)).skills).toEqual(SKILLS);
  });
  it('运行中途改了 Skill：这次运行和自动接着做的任务，用的还是开始时那一份', async () => {
    const list = structuredClone(SKILLS), held = gate(), wire = sessionWire({ beforeModel: () => held.wait });
    const page = await open({ wire, skills: async () => structuredClone(list) });
    await page.control.create('A', 'mailing'); const configuration = await page.configure();
    await page.begin(configuration); await page.control.submit('排着的任务', 'followUp');
    list[0]!.body = '改过的正文'; list.pop(); held.release(); await page.settle();
    const reports = page.archive().reports; expect(reports).toHaveLength(2);
    for (const report of reports) expect((await saved(page, report.runId)).skills).toEqual(SKILLS);
    // 下一次自己点开始，才用改过以后的列表。
    const next = await page.runTask(configuration, '新任务');
    expect((await saved(page, next)).skills).toEqual([{ name: 'notice-card', description: '把资料写成告示。', body: '改过的正文' }]);
  });
  it('可用列表超过上限：不启动，输入还在', async () => {
    const many = Array.from({ length: 5 }, (_item, index) => ({ ...SKILLS[0]!, name: `skill-${index}` })), wire = sessionWire();
    const page = await open({ wire, skills: async () => many });
    await page.control.create('A', 'mailing'); const input = await page.control.submit('任务');
    await expect(page.control.start(await page.configure(), input.inputId)).rejects.toThrow();
    expect(wire.requests).toHaveLength(0); expect(page.control.getSnapshot()).toMatchObject({ canStart: true, run: null });
  });
  it('不用 Skill 的关卡：运行记录里没有这一项，页面硬传也不存', async () => {
    const page = await open({ wire: sessionWire() });
    await page.control.create('A', 'mailing');
    const runId = await page.runTask({ ...await page.configure(), skills: fromPage }, '任务');
    expect(await saved(page, runId)).not.toHaveProperty('skills');
  });
});
