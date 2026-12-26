// 第七关的定义：接线怎么推进、read_skill 怎么加、示例文字，和问答的每条要求。
import { describe, expect, it } from 'vitest';
import { MEMORY_INTRO, SKILL_LIST_INTRO } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits, compile, compileCanvasForExecution } from '../../authoring/src';
import { fixtureRules } from '../../authoring/fixtures';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../capabilities/src';
import { READ_SKILL_DECLARATION } from '../../integrations/src';
import { advanceSkillsSolution, canvasFixedInput, checkParcelsFaq, contextReference, EXAMPLE_SKILLS, findMainMessages, importBuildLoopExecution, parseParcelsFaq, PARCELS_FAQ_PROMPT, publishedPackages, readSkillDeclaration, readSkillEnabled, readSkillReady, READ_SKILL_EXAMPLE, sessionRoundReference, skillListSize, skillsDefinition, skillsInContext, skillsOpened, skillsShelf, withReadSkill, SKILLS_INPUTS, skillsReference, skillsReward, skillsRoundScope, withReadSkillDeclaration, withReadSkillEnabled } from '../src';
import type { ParcelsFaq } from '../src';
import { readFileSync } from 'node:fs';
import { sessionSolution } from '../../../tests/fixtures/level05/page';
import { fixtureCanvas } from '../../../tests/fixtures/canvas';

/** 学员真正带进来的方案：第四关画布上的工具循环，走完第五关、第六关。 */
function passed(): SolutionSpec {
  const registry = createCapabilityRegistry(), source = compileCanvasForExecution(fixtureCanvas('build-loop'), { ...fixtureRules(), limits: canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits), availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) }, registry, { fixedInput: canvasFixedInput('画布上的工具循环'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!source.ok) throw Error(JSON.stringify(source.diagnostics));
  let solution = importBuildLoopExecution(source.solution);
  for (const round of [1, 2, 3, 4, 5] as const) solution = sessionRoundReference(solution, round);
  return contextReference(solution, 5);
}
const flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const messagesOf = (solution: SolutionSpec) => findMainMessages(flow(solution))!;
const listOf = (solution: SolutionSpec) => flow(solution).nodes.find(item => item.kind === 'skills.list')!;
const promptOf = (solution: SolutionSpec) => flow(solution).nodes.find(item => item.kind === 'system.prompt')!;
const compiles = (solution: SolutionSpec, round: number) => compile(solution, skillsDefinition.rules(round, 6, solution), createCapabilityRegistry(), { fixedInput: skillsDefinition.fixedInput('parcels', '检查当前方案', 6) });

describe('第七关的接线', () => {
  it('进来时方案一点没动：没有替他放“Skill 清单”，组件箱里有一张', () => {
    const before = passed();
    for (const round of [1, 2, 3] as const) expect(advanceSkillsSolution(before, round)).toEqual(before);
    expect(before.agents[0]!.flow.nodes.some(item => item.kind === 'skills.list')).toBe(false);
    expect([skillsShelf(0), skillsShelf(1), skillsShelf(3)]).toEqual([{}, { 'skills.list': 1 }, { 'skills.list': 1 }]);
  });
  it('带来的卡上只放开一处：系统提示到消息组装那根线，别的口都不能动', () => {
    const before = passed();
    expect(skillsOpened(before, 0)).toEqual([]);
    expect(skillsOpened(before, 1)).toEqual([{ nodeId: messagesOf(before).id, port: 'system' }]);
    // 自己拿的那张，口都能接。
    const own = skillsReference(before, 1), scope = skillsRoundScope(own, 1);
    expect(scope.editablePorts.map(port => `${port.nodeId}.${port.port}`)).toEqual(expect.arrayContaining([`${messagesOf(own).id}.system`, `${listOf(own).id}.system`]));
  });
  it('参考答案：系统提示 → Skill 清单 → 消息组装，只加两根数据线；任务 2 起加上 read_skill；都能编译', () => {
    const before = passed(), first = skillsReference(before, 1);
    expect(listOf(first).inputs.system).toEqual({ kind: 'output', nodeId: promptOf(first).id, port: 'text' });
    expect(messagesOf(first).inputs.system).toEqual({ kind: 'output', nodeId: listOf(first).id, port: 'system' });
    expect(flow(first).edges).toEqual(flow(before).edges);
    expect(readSkillEnabled(first)).toBe(false); expect(compiles(first, 1).ok).toBe(true);
    const second = skillsReference(first, 2);
    expect(readSkillDeclaration(second)).toEqual(READ_SKILL_EXAMPLE); expect(readSkillEnabled(second)).toBe(true);
    expect(compiles(second, 2).ok).toBe(true); expect(skillsReference(second, 3)).toEqual(second);
  });
  it('方案里没有系统提示组件（第四关删掉了）也能接上', () => {
    const bare = contextReference(sessionSolution(5), 5), nodes = flow(bare).nodes, compose = nodes.find(node => node.id === 'compose')!, badge = compose.inputs.system;
    if (badge?.kind !== 'output') throw Error('夹具里要有系统提示');
    flow(bare).nodes = nodes.filter(node => node.id !== badge.nodeId); delete compose.inputs.system;
    expect(skillsOpened(bare, 1)).toEqual([{ nodeId: 'compose', port: 'system' }]);
    expect(compiles(skillsReference(bare, 2), 2).ok).toBe(true);
  });
  it('一步写好 read_skill：定义和执行工具一起；去掉也是一起', () => {
    const base = skillsReference(passed(), 1), mine = { ...READ_SKILL_EXAMPLE, function: { ...READ_SKILL_EXAMPLE.function, description: '要照手册办的时候用。' } };
    expect(readSkillReady(base)).toBe(false);
    const on = withReadSkill(base, mine);
    expect(readSkillReady(on)).toBe(true); expect(readSkillDeclaration(on)).toEqual(mine); expect(withReadSkill(on, null)).toEqual(base);
    // 参考方案不改他自己写的用途。
    expect(readSkillDeclaration(skillsReference(on, 3))).toEqual(mine);
  });
  it('read_skill：写定义、勾上、去掉；示例和正式工具的定义一样', () => {
    expect(READ_SKILL_EXAMPLE).toEqual(READ_SKILL_DECLARATION);
    const base = skillsReference(passed(), 1), declared = withReadSkillDeclaration(base, READ_SKILL_EXAMPLE);
    expect(readSkillDeclaration(declared)).toEqual(READ_SKILL_EXAMPLE); expect(readSkillEnabled(declared)).toBe(false);
    const on = withReadSkillEnabled(declared, true); expect(readSkillEnabled(on)).toBe(true);
    expect(on.bindings.filter(item => item.kind === 'tool').map(item => item.kind === 'tool' && item.tool)).toEqual(['read_webpage', 'read_skill']);
    expect(withReadSkillEnabled(on, false)).toEqual(declared);
    const removed = withReadSkillDeclaration(on, null); expect(readSkillDeclaration(removed)).toBeUndefined(); expect(readSkillEnabled(removed)).toBe(false);
  });
  it('通关奖励能展开成通过的方案', () => {
    const solution = skillsReference(passed(), 3), reward = flow(skillsReward(solution)).nodes[0]!;
    expect(createCapabilityRegistry().getRegistration(reward.kind, reward.version)!.expand!(reward.config).flow).toEqual(flow(solution));
  });
});

describe('每一轮怎样算做完', () => {
  it('清单和正文从发给模型的请求里认', () => {
    expect(skillListSize([{ role: 'system', content: `你是驿站的员工。\n\n${SKILL_LIST_INTRO}\n- notice-card：写告示\n- faq-card：出问答` }])).toBe(2);
    expect(skillListSize([{ role: 'system', content: '你是驿站的员工。' }])).toBe(0);
    // 后面接着“长期记忆”组件的一段时，那几行不算进清单。
    expect(skillListSize([{ role: 'system', content: `${SKILL_LIST_INTRO}\n- notice-card：写告示\n\n${MEMORY_INTRO}\n- [m1] 开头写站长您好` }])).toBe(1);
    expect(skillsInContext({ evidence: [], history: { groups: [] } } as never, 'run')).toEqual([]);
  });
});

describe('示例文字', () => {
  it('第 3 轮的任务就是交付用的原文，不说格式', () => {
    expect(SKILLS_INPUTS.faq).toBe(PARCELS_FAQ_PROMPT); expect(PARCELS_FAQ_PROMPT).not.toMatch(/JSON|kind|问答：/);
    expect(skillsDefinition.inputs(3, 'parcels').initial).toBe(PARCELS_FAQ_PROMPT); expect(skillsDefinition.inputs(1, 'parcels').initial).toBe(SKILLS_INPUTS.list);
  });
});

const material = readFileSync(new URL('../materials/cabinet/parcels.md', import.meta.url), 'utf8');
const good = (): ParcelsFaq => ({ formatVersion: '1.0.0', kind: 'faq', title: '问答：代收包裹', items: [
  { question: '包裹能免费放几天？', answer: '3 天，到站那天算第 1 天。', basis: '包裹到站以后，免费保管 3 天。', source: '代收包裹须知' },
  { question: '过了免费的日子怎么收钱？', answer: '第 4 天起每天 1 元。', basis: '第 4 天起，每天收 1 元保管费。', source: '《代收包裹须知》' },
  { question: '能不能托人代领？', answer: '可以，代领的人要带取件条。', basis: '可以托人代领，代领的人要带取件条。', source: '代收包裹须知' },
] });
const codes = (faq: ParcelsFaq, materials = [material]) => checkParcelsFaq(faq, materials).map(item => item.code);
const withItem = (index: number, patch: Partial<ParcelsFaq['items'][number]>): ParcelsFaq => { const faq = good(); faq.items[index] = { ...faq.items[index]!, ...patch }; return faq; };

describe('交出来的问答', () => {
  it('照 faq-card 写的就没有问题；书名号和标点不影响比较', () => { expect(codes(good())).toEqual([]); });
  it('格式：代码围栏、前后多了字、少一栏、多一栏，各说各的', () => {
    const said = (output: string) => { const faq = parseParcelsFaq(output); return faq.ok ? '' : faq.diagnostics.map(item => { expect(item.code).toBe('FAQ_JSON'); return item.message; }).join(''); }, whole = JSON.stringify(good());
    expect(said(`\`\`\`json\n${whole}\n\`\`\``)).toBe('JSON 外面多了代码围栏（```），只交里面那个 JSON 对象。');
    expect(said(`好的，问答出好了：\n${whole}`)).toBe('JSON 前面多了字：“好的，问答出好了：”。只交那个 JSON 对象。'); expect(said(`${whole}\n三道都写了出处。`)).toBe('JSON 后面多了字：“三道都写了出处。”。只交那个 JSON 对象。');
    expect(said(`先说一句。${whole}再说一句。`)).toBe('JSON 前后都多了字：“先说一句。”“再说一句。”。只交那个 JSON 对象。');
    expect(said('问：能免费放几天？答：3 天。')).toBe('交出来的不是 JSON。要的是一个 JSON 对象。'); expect(said('[1]')).toBe('交出来的是 JSON，可不是一个对象。最外面要用花括号 { } 包起来。'); expect(said(whole.slice(0, -5))).toBe('交出来的不是 JSON。要的是一个 JSON 对象。');
    const { title: _title, ...missing } = good(), { items: _items, ...none } = missing;
    expect(said(JSON.stringify(missing))).toBe('少了一栏：title。'); expect(said(JSON.stringify(none))).toBe('少了 2 栏：title、items。'); expect(said(JSON.stringify({ ...good(), extra: 1 }))).toBe('多了一栏：extra。'); expect(said(JSON.stringify({ ...missing, 标题: '' }))).toBe('少了一栏：title。多了一栏：标题。');
    expect(parseParcelsFaq(JSON.stringify(good()))).toEqual({ ok: true, value: good() });
  });
  it('读错了 Skill：种类不对就不往下查', () => {
    expect(codes({ ...good(), kind: 'notice' })).toEqual(['FAQ_KIND']); expect(codes({ ...good(), formatVersion: '2.0.0' })).toEqual(['FAQ_KIND']);
  });
  it('标题、条数和字段', () => {
    expect(codes({ ...good(), title: '代收包裹问答' })).toEqual(['FAQ_TITLE']);
    expect(codes({ ...good(), items: good().items.slice(0, 2) })).toEqual(['FAQ_ITEMS']);
    expect(codes(withItem(0, { basis: ' ' }))).toEqual(['FAQ_ITEMS']);
    // 条数不对说条数，哪一道少了什么、多了什么、哪一栏空着，照实说。
    const said = (items: unknown) => checkParcelsFaq({ ...good(), items: items as ParcelsFaq['items'] }, [material]).map(item => item.message), [first, second, third] = good().items, { basis: _basis, ...short } = second!;
    expect(said([first, second])).toEqual(['周老师要三道，一件事一道。这次是 2 道。']); expect(said('三道')).toEqual(['items 里要是三道问答，一件事一道。']);
    expect(said([first, short, third])).toEqual(['第 2 道少了一栏：basis。']); expect(said([{ ...first, note: '' }, { ...short, tip: '' }, third])).toEqual(['第 1 道多了一栏：note。第 2 道少了一栏：basis。多了一栏：tip。']); expect(said([first, second, { ...third, answer: ' ', source: 1 }])).toEqual(['第 3 道的 answer、source 要写上字。']); expect(said([first, '第二道', third])).toEqual(['第 2 道要是一个对象，写齐四栏：question、answer、basis、source。']);
  });
  it('三件事各自答对；回答不超过 40 个字', () => {
    expect(codes(withItem(0, { answer: '两天。' }))).toEqual(['FAQ_FREE_DAYS']);
    expect(codes(withItem(0, { answer: '三天。' }))).toEqual([]);
    expect(codes(withItem(1, { answer: '每天收 2 元。' }))).toEqual(['FAQ_FEE']);
    expect(codes(withItem(2, { answer: '不可以，要带取件条。' }))).toEqual(['FAQ_PROXY']);
    expect(codes(withItem(2, { answer: '可以。' }))).toEqual(['FAQ_PROXY']);
    expect(codes(withItem(0, { answer: `3 天。${'包裹放在登记台'.repeat(6)}` }))).toEqual(['FAQ_ANSWER_LENGTH']);
  });
  it('依据要是资料里连着的一段，至少 6 个字；出处写资料名', () => {
    expect(codes(withItem(0, { basis: '包裹免费保管三天。' }))).toEqual(['FAQ_BASIS']);
    expect(checkParcelsFaq(withItem(0, { basis: '免费保管' }), [material])[0]!.message).toBe('这一句在资料里找不到：免费保管。');
    expect(checkParcelsFaq(withItem(0, { basis: '包裹放在驿站十天。' }), [material])[0]!.message).toBe('这一句在资料里找不到：包裹放在驿站十天。');
    expect(codes(withItem(1, { basis: '第4天起每天收1元保管费' }))).toEqual([]);
    expect(codes(withItem(2, { source: '驿站须知' }))).toEqual(['FAQ_SOURCE']);
  });
  it('没读过资料：只说一句，不再拿依据去对', () => { expect(codes(good(), [])).toEqual(['FAQ_MATERIAL']); });
  it('示例 Skill faq-card 写的上限和判定一致', () => {
    const body = EXAMPLE_SKILLS.find(item => item.name === 'faq-card')!.skill.body;
    expect(body).toContain('不超过 40 个字'); expect(body).toContain('以“问答：”开头'); expect(body).toContain('kind：固定写 "faq"');
  });
});
