// 体验模式：第七关的演示回放。导入那次没有清单，她照自己的写法写告示；三轮照示例文字走，读对正文，问答通过评测。
import { readFileSync } from 'node:fs';
import { SESSION_CURRENT_BUDGET, skillSnapshot } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { checkParcelsFaq, parseParcelsFaq } from '../../../packages/levels/src/parcels-faq';
import { roundPractised } from '../../../packages/levels/src/session-level';
import { READ_SKILL_EXAMPLE, SKILLS_INPUTS, skillsDefinition as level, skillsInContext } from '../../../packages/levels/src/skills-level';
import { STATION_CABINET } from '../../../packages/levels/src/station-cabinet';
import { parcelsNotice } from '../src/demo/parcels';
import { exactSolution } from '../src/levels/session/presentation';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import type { StartConfiguration } from '../src/workspace/session-db';
import { sessionLevelDraft } from '../src/workspace/session-start';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { presenceDouble, until } from '../../../tests/fixtures/level05/page';
import { sessionControlLevel } from '../../../packages/levels/src/session-control';

let cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; vi.unstubAllGlobals(); });
const material = readFileSync(new URL('../../../packages/levels/materials/cabinet/parcels.md', import.meta.url), 'utf8');
const LIST = `你是驿站的员工。\n你有下面这些 Skill。这里只有名称和用途。要用哪一份，先用 read_skill 读它的正文，再照正文做。\n- notice-card：写告示\n- faq-card：出问答`;
const page = { role: 'tool' as const, content: `读到的网页 ${STATION_CABINET.parcels.url}`, tool_call_id: 'read-page' };
const ask = (system: string, letter: string, tools: string[], after: { role: 'tool'; content: string; tool_call_id: string }[] = []) =>
  parcelsNotice({ model: 'm', tools: tools.map(name => ({ type: 'function', function: { name } })), messages: [{ role: 'system', content: system }, { role: 'user', content: letter }, ...after] });

describe('演示回放：第七关', () => {
  it('导入那次没有清单，照自己的写法写；三轮照示例文字走，读对正文，问答通过评测', async () => {
    const h = demoBackend(); cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const binding = await h.connect(), workspace = new IndexedWorkspace(crypto.randomUUID()), canvasStore = new CanvasWorkspaceStore(crypto.randomUUID());
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    const start = exactSolution(await sessionLevelDraft(level, { store: workspace, canvasStore }, true)), solution = (round: number) => level.reference(start, round);
    const control = await h.backend.sessions.open({ store: new IndexedSessionStore(workspace), levelId: 'skills-resources', presence: presenceDouble().presence, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(example => example.skill)) }); await control.recover();
    cleanup.push(async () => { control.shutdown(); await workspace.close(); });
    const settle = () => until(() => control.getSnapshot(), state => state.canStart);
    async function configure(value: SolutionSpec): Promise<StartConfiguration> {
      const base = { levelVersion: sessionControlLevel.version, solution: value, bindingRefs: value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 })), maxModelCalls: 6, budgetPolicy: SESSION_CURRENT_BUDGET };
      const response = await control.compile({ ...base, currentInput: 'initial' });
      if (!response.result.ok || !response.configurationFingerprint) throw Error(JSON.stringify(response.result));
      return { levelId: 'skills-resources', ...base, configurationFingerprint: response.configurationFingerprint };
    }
    const archives = () => control.getSnapshot().archives, current = () => archives().find(item => item.session.agentSessionId === control.getSnapshot().selectedSession)!;
    const practised = (round: number) => roundPractised(level, round, current(), archives());
    async function run(value: SolutionSpec, title: string, letter: string) {
      await control.select((await control.create(title, 'parcels')).agentSessionId);
      const configuration = await configure(value), input = await control.submit(letter); await control.start(configuration, input.inputId); await settle();
      const report = current().reports.at(-1)!;
      expect(report.status, JSON.stringify(report)).toBe('completed');
      return { runId: report.runId, configuration, output: String(report.outputs.result) };
    }
    // 导入：上一关的参考方案，没有清单，也没有 read_skill。读过资料，告示是她自己想的写法。
    const own = await run(start, '导入', SKILLS_INPUTS.notice);
    expect(own.output).toContain('代收包裹告示'); expect(() => JSON.parse(own.output) as unknown).toThrow(); expect(practised(1)).toBe(false);
    // 第 1 轮：只念目录
    const list = await run(solution(1), '只念目录', SKILLS_INPUTS.list); expect(practised(1)).toBe(true); expect(list.output).toContain('这件事该用 notice-card');
    // 第 2 轮：读 notice-card 的正文，照它的格式写
    const notice = await run(solution(2), '要正文', SKILLS_INPUTS.notice); expect(practised(2)).toBe(true);
    expect(skillsInContext(current(), notice.runId).map(item => item.name)).toEqual(['notice-card']);
    expect(JSON.parse(notice.output)).toMatchObject({ formatVersion: '1.0.0', kind: 'notice', title: '告示：代收包裹' });
    // 第 3 轮：新对话读 faq-card，问答通过评测
    const faq = await run(solution(3), '交问答', SKILLS_INPUTS.faq); expect(practised(3)).toBe(true);
    expect(skillsInContext(current(), faq.runId).map(item => item.name)).toEqual(['faq-card']);
    const response = await control.deliver({ configurationFingerprint: faq.configuration.configurationFingerprint, works: [{ topic: 'parcels', agentSessionId: control.getSnapshot().selectedSession!, runs: { faq: faq.runId } }] });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
  }, 120_000);

  it('问答照资料原句写，正式的检查没有问题；告示的要点不超过 20 个字', () => {
    const faq = parseParcelsFaq(ask(LIST, SKILLS_INPUTS.faq, ['read_skill', 'read_webpage'], [{ role: 'tool', tool_call_id: 'read-skill', content: JSON.stringify({ skill: 'faq-card', body: EXAMPLE_SKILLS[1]!.skill.body }) }, page])!.text!);
    expect(faq.ok && checkParcelsFaq(faq.value, [material])).toEqual([]);
    const notice = JSON.parse(ask(LIST, SKILLS_INPUTS.notice, ['read_skill', 'read_webpage'], [{ role: 'tool', tool_call_id: 'read-skill', content: JSON.stringify({ skill: 'notice-card', body: EXAMPLE_SKILLS[0]!.skill.body }) }, page])!.text!) as { items: { point: string }[] };
    expect(notice.items).toHaveLength(3); for (const item of notice.items) expect([...item.point].length).toBeLessThanOrEqual(20);
  });

  it('按收到的东西回答：没有清单不知道有手册；有清单没有 read_skill 读不到正文；有工具先读正文再读资料', () => {
    expect(ask('你是驿站的员工。', SKILLS_INPUTS.list, [])!.text).toContain('没有 Skill 清单');
    expect(ask(LIST, SKILLS_INPUTS.list, [])!.text).toBe('有 2 份：notice-card（写告示）和faq-card（出问答）。这件事该用 notice-card。');
    expect(ask(LIST, SKILLS_INPUTS.notice, ['read_webpage'])!.toolCalls).toEqual([{ name: 'read_webpage', arguments: { url: STATION_CABINET.parcels.url } }]);
    expect(ask(LIST, SKILLS_INPUTS.notice, ['read_webpage'], [page])!.text).toMatch(/^清单里有 notice-card，可这次没有 read_skill/);
    expect(ask(LIST, SKILLS_INPUTS.notice, [READ_SKILL_EXAMPLE.function.name, 'read_webpage'])!.toolCalls).toEqual([{ name: 'read_skill', arguments: { name: 'notice-card' } }]);
    expect(ask('你是驿站的员工。', SKILLS_INPUTS.notice, [])!.text).toContain('没法读');
    expect(ask('你是驿站的员工。', '别的事', [])).toBeUndefined();
  });
});
