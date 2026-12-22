import { describe, expect, it } from 'vitest';
import { VERSIONS, TOOL_LOOP_FIXED_LIMITS } from '@agent-learning/contracts';
import { compile } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { buildLoopRewardTemplate, importCallToolsToBuildLoop, callToolsLevel, advanceBuildLoopSolution, BUILD_LOOP_PROMPTS, FORWARDING, RENEWAL_LETTER, buildLoopInput, buildLoopInputProblem, buildLoopLevel, buildLoopRules, buildLoopSkeleton, forwardingLetterText, getCourse, knowledgeCardsForDisplay, parseKnowledgeCards } from '../src';
import { prepareEvaluation } from '../../evaluation/src';
import { describeChatBinding } from '../../integrations/src';
import { createCourseRegistration } from '../server';
import { correctCards, solvedBuildLoop } from '../../../tests/fixtures/level04/solved';

const capabilities = createCapabilityRegistry();
describe('build-loop public course boundary', () => {
  it('preserves old level and execution/storage versions in the eleven-level course', () => {
    expect(getCourse(VERSIONS.course)?.levels.map(level => level.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control', 'context-management', 'skills-resources', 'long-term-memory', 'coding-permissions', 'subagents', 'integrated']);
    expect(VERSIONS).toMatchObject({ product: '0.11.0', course: '1.3.0', level: '1.0.0', capability: '1.0.0', storage: '1.0.0', solutionSchema: '1.0.0', api: '1.0.0' });
    const registration = createCourseRegistration();
    expect(registration.getExecutionProfile('build-loop', '1.0.0')).toMatchObject({ contextMeasurement: 'wireMessages', limits: { ...TOOL_LOOP_FIXED_LIMITS }, adjustableModelCalls: { minimum: 2, maximum: 6, default: 4 } });
    for (const id of ['connect-model', 'compose-messages', 'call-tools']) expect(registration.catalog.getLevel(id, '1.0.0')?.version).toBe('1.0.0');
    expect(buildLoopLevel.prerequisites).toEqual(['call-tools']);
    expect(buildLoopLevel.authoring.rules.limits.maxModelCalls).toBe(6);
    expect(registration.catalog.getLevel('fifth-level', '1.0.0')).toBeUndefined();
  });
  it.each([1, 2, 3] as const)('keeps round %i initially incomplete; explicit connections compile', round => {
    const skeleton = buildLoopSkeleton(round); const rules = buildLoopRules(round);
    expect(compile(skeleton, rules, capabilities, { baseline: skeleton }).ok).toBe(false);
    const solved = solvedBuildLoop(round);
    expect(compile(solved, rules, capabilities, { baseline: skeleton }).ok).toBe(true);
  });
  it('preserves round1 nodes/edges into round2 and migrates the learned nodes into a minimal actual loop', () => {
    const first = solvedBuildLoop(1), second = advanceBuildLoopSolution(first, 2), third = advanceBuildLoopSolution(second, 3);
    for (const item of first.agents[0]!.flow.nodes) expect(second.agents[0]!.flow.nodes).toContainEqual(item);
    for (const item of first.agents[0]!.flow.edges) expect(second.agents[0]!.flow.edges).toContainEqual(item);
    expect(second.agents[0]!.flow.nodes.find(node => node.id === 'continue')!.inputs).toEqual({});
    for (const id of ['messages', 'call', 'requests', 'execute', 'append', 'finish', 'continue']) expect(third.agents[0]!.flow.nodes.some(node => node.id === id)).toBe(true);
    expect(third.agents[0]!.flow.nodes).toHaveLength(12);
    expect(third.agents[0]!.flow.edges).toContainEqual({ from: 'execute', exit: 'next', to: 'append' });
    expect(third.agents[0]!.flow.nodes.find(node => node.id === 'has-requests')!.inputs).toEqual({});
  });
  it.each([2, 4, 6])('resolves %i model calls identically in rule/profile without changing fixed limits', maxModelCalls => {
    const registration = createCourseRegistration(); const input = buildLoopInput(3, { maxModelCalls });
    const profile = registration.resolveProfile(buildLoopLevel, input, 'evaluation');
    expect(profile.ok && profile.value.limits).toEqual({ ...TOOL_LOOP_FIXED_LIMITS, maxModelCalls });
    expect(buildLoopRules(3, maxModelCalls).limits).toEqual({ ...TOOL_LOOP_FIXED_LIMITS, maxModelCalls });
  });
  it.each([1, 7, 2.5, '4'])('rejects invalid model choice %s', maxModelCalls => {
    const input = buildLoopInput(3); input.task.maxModelCalls = maxModelCalls;
    expect(buildLoopInputProblem(input)).toBeDefined();
    expect(createCourseRegistration().resolveProfile(buildLoopLevel, input, 'evaluation').ok).toBe(false);
  });
  it('rejects purpose spoof, history, extra limit fields and third-round reused source', () => {
    expect(buildLoopInputProblem(buildLoopInput(1), 'evaluation')).toBeDefined();
    expect(buildLoopInputProblem(buildLoopInput(3), 'teaching')).toBeDefined();
    const injected = buildLoopInput(3); injected.task.maxToolCalls = 99; expect(buildLoopInputProblem(injected)).toBeDefined();
    const reused = buildLoopInput(3); reused.task.sourceRunId = 'old'; expect(buildLoopInputProblem(reused)).toBeDefined();
    const fake = buildLoopInput(3); fake.messages.push({ role: 'assistant', content: '已读取' }); expect(buildLoopInputProblem(fake)).toBeDefined();
    expect(() => buildLoopInput(2)).toThrow(/requires/);
  });
  it('freezes effective rule/profile/program/prepared/snapshot budgets and includes measurement policy', () => {
    const registration = createCourseRegistration(); const level = buildLoopLevel;
    for (const maximum of [2, 4, 6]) {
      const fixedInput = buildLoopInput(3, { maxModelCalls: maximum }); const solution = solvedBuildLoop(3);
      const p = registration.resolveProfile(level, fixedInput, 'evaluation'); const a = registration.resolveAuthoring!(level, solution, fixedInput);
      if (!p.ok || !a.ok) throw new Error('expected server boundary');
      const result = prepareEvaluation({ solution, baseline: a.value.baseline, rules: a.value.rules, capabilities, fixedInput, profile: p.value, bindingDescriptions: solution.bindings.flatMap(binding => binding.kind === 'model' ? [describeChatBinding(binding)] : []) });
      expect(result.ok).toBe(true); if (!result.ok) continue;
      expect(result.value.preparedRun.limits).toEqual(a.value.rules.limits); expect(result.value.profile.limits).toEqual(a.value.rules.limits);
      expect(result.value.preparedRun.contextMeasurement).toBe('wireMessages');
      const frozen = result.value.snapshot.dependencies.find(item => item.id === 'execution-profile/build-loop')!;
      expect(frozen.content).toMatchObject({ limits: { maxModelCalls: maximum }, contextMeasurement: 'wireMessages', adjustableModelCalls: { default: 4 } });
      expect(result.value.preparedRun.program.dependencies).toEqual(result.value.snapshot.dependencies);
      fixedInput.task.maxModelCalls = 6; p.value.limits.maxModelCalls = 6;
      expect(result.value.preparedRun.limits.maxModelCalls).toBe(maximum);
    }
  });
  it('imports selected old configuration without history and exposes the intended reward graph for an isolated receiver', () => {
    const old = structuredClone(callToolsLevel.starter.template); const inherited = importCallToolsToBuildLoop(old);
    expect(inherited.bindings).toEqual(old.bindings); expect(inherited.agents[0]!.flow.nodes.find(node => node.id === 'append')!.inputs).toEqual({});
    expect(buildLoopInput(1).messages).not.toContainEqual({ role: 'assistant', content: 'old notes' });
    const reward = buildLoopRewardTemplate(solvedBuildLoop(3));
    expect(reward.agents[0]!.flow.nodes[0]!.kind).toBe('tool.loop');
    expect(reward.agents[0]!.flow.edges).toEqual([{ from: 'loop', exit: 'done', to: 'finish' }]);
    expect(reward.agents[0]!.flow.nodes[1]!.inputs.value).toEqual({ kind: 'output', nodeId: 'loop', port: 'result' });
    expect(reward.agents[0]!.flow.nodes[0]!.config).not.toHaveProperty('limits');
    expect(createCourseRegistration().catalog.getLevel('fifth-level', '1.0.0')).toBeUndefined();
  });
  it('does not unlock identifiers or output budget through editable model fields', () => {
    for (const change of [ (s: ReturnType<typeof solvedBuildLoop>) => { s.bindings[0]!.bindingId = 'other'; }, (s: ReturnType<typeof solvedBuildLoop>) => { s.agents[0]!.flow.nodes.find(node => node.id === 'call')!.config.maxOutputTokens = 9999; } ]) {
      const solution = solvedBuildLoop(3); change(solution); expect(compile(solution, buildLoopRules(3), capabilities, { baseline: buildLoopSkeleton(3) }).ok).toBe(false);
    }
  });
  it('parses exact answers without array-order scoring and uses trusted page titles', () => {
    const parsed = parseKnowledgeCards(JSON.stringify(correctCards(true))); expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(knowledgeCardsForDisplay(parsed.cards, [{ requestedUrl: FORWARDING.form.url, finalUrl: FORWARDING.form.url, title: 'Actual document title' }]).find(card => card.sourceUrl === FORWARDING.form.url)!.title).toBe('Actual document title');
  });
  it('matches cards to materials by address and ignores extra answers', () => {
    const value = correctCards();
    // 她把四项都抄进了每张卡：属于这张卡的那两项对，就算对。
    for (const card of value.cards) Object.assign(card.answers, { formDaysAhead: 2, proxySubmitAllowed: false, renewalFee: 2, renewAfterExpiryAllowed: false, extra: 'x' });
    expect(parseKnowledgeCards(JSON.stringify(value)).ok).toBe(true);
    expect(parseKnowledgeCards(JSON.stringify({ cards: value.cards.map(card => ({ ...card, topic: 'anything' })) })).ok).toBe(true);
    expect(forwardingLetterText(RENEWAL_LETTER)).toBe(BUILD_LOOP_PROMPTS[3]);
  });
  it.each(['wrong-days', 'wrong-proxy', 'wrong-fee', 'wrong-expiry', 'quoted-number', 'answers-on-wrong-card', 'empty-notes', 'duplicate-source', 'other-source', 'bad-json', 'fenced-json'])('rejects %s cards', kind => {
    const value = correctCards();
    const form = value.cards[0]!.answers, renewal = value.cards[1]!.answers;
    if (kind === 'wrong-days') form.formDaysAhead = 3;
    if (kind === 'wrong-proxy') form.proxySubmitAllowed = true;
    if (kind === 'wrong-fee') renewal.renewalFee = 3;
    if (kind === 'wrong-expiry') renewal.renewAfterExpiryAllowed = true;
    if (kind === 'quoted-number') renewal.renewalFee = '2';
    if (kind === 'answers-on-wrong-card') [value.cards[0]!.answers, value.cards[1]!.answers] = [renewal, form];
    if (kind === 'empty-notes') value.cards[0]!.notes = '  ';
    if (kind === 'duplicate-source') value.cards[1] = value.cards[0]!;
    if (kind === 'other-source') value.cards[1]!.sourceUrl = FORWARDING.move.url;
    const text = kind === 'bad-json' ? '{' : kind === 'fenced-json' ? '```json\n' + JSON.stringify(value) + '\n```' : JSON.stringify(value);
    expect(parseKnowledgeCards(text).ok).toBe(false);
  });
});
