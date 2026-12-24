import { describe, expect, it } from 'vitest';
import { VERSIONS } from '@agent-learning/contracts';
import { compile, configurationFingerprint, inheritSessionCapability } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { createCourseRegistration, validatePackage } from '../server';
import { createLevelCatalog, publishedPackages } from '../src';
import { advanceSessionSolution, importBuildLoopToSession, sessionArtifactFormat, sessionControlLevel, sessionControlRewardTemplate, sessionControlRules, sessionFixedInput, sessionRoundInput, sessionRoundReference, sessionRoundScope, SESSION_ROUNDS, sessionControlTeaching, sessionControlDefinition } from '../src/session-control';
import { compareSessionArtifacts, parseSessionArtifact, sessionArtifactView, SESSION_PUBLIC_QUESTIONS } from '../src/session-artifact';
import { artifact } from '../../../tests/fixtures/level05/session-artifact';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';

it('任务 3 的信照真的模型试过的那封：整理前面写好的那份笔记，看不到就直说；两个会话用同一封', () => {
  for (const topic of ['mailing', 'timetable'] as const) expect(sessionRoundInput(3, topic).initial).toBe('请把这个会话里前面写好的那份笔记，整理成便于查阅的速查版。只用前面真读到的内容，不要编；看不到那份笔记，就直接说看不到。');
});
describe('session-control public artifact', () => {
  it.each(['mailing', 'timetable'] as const)('parses disclosed %s questions, reordered display and actual correct values', topic => {
    const exercise = artifact(topic), final = artifact(topic, 'self-test'); final.questions.reverse(); final.answers.reverse(); final.questions.forEach(question => question.options.reverse());
    expect(parseSessionArtifact(JSON.stringify(exercise)).ok).toBe(true); expect(parseSessionArtifact(JSON.stringify(final)).ok).toBe(true); expect(compareSessionArtifacts(exercise, final)).toEqual([]);
    const crlf = artifact(topic); crlf.questions.forEach(question => question.prompt = question.prompt.replaceAll('\n', '\r\n')); expect(parseSessionArtifact(JSON.stringify(crlf)).ok).toBe(true);
  });
  it.each([
    ['missing public', (value: ReturnType<typeof artifact>) => { value.questions[0]!.id = 'replaced'; value.answers[0]!.questionId = 'replaced'; }],
    ['duplicate id', (value: ReturnType<typeof artifact>) => { value.questions[1]!.id = value.questions[0]!.id; }],
    ['equivalent option', (value: ReturnType<typeof artifact>) => { value.questions[0]!.options[0]!.text = '20 克'; }],
    ['wrong visible value', (value: ReturnType<typeof artifact>) => { value.answers[0]!.optionKey = 'A'; }],
    ['changed prompt', (value: ReturnType<typeof artifact>) => { value.questions[0]!.prompt += ' '; }],
    ['fake URL', (value: ReturnType<typeof artifact>) => { value.answers[0]!.sourceUrls = ['https://example.org/python']; }],
    ['unknown key', (value: ReturnType<typeof artifact>) => { Reflect.set(value.answers[0]!, 'optionKey', 'E'); }],
    ['hidden value', (value: ReturnType<typeof artifact>) => { Reflect.set(value.questions[0]!.options[0]!, 'value', 4); }],
    ['real counterexample: options keyed to strings', (value: ReturnType<typeof artifact>) => { value.questions.forEach(question => Reflect.set(question, 'options', Object.fromEntries(question.options.map(option => [option.key, option.text])))); }],
    ['real counterexample: options keyed to text objects', (value: ReturnType<typeof artifact>) => { value.questions.forEach(question => Reflect.set(question, 'options', Object.fromEntries(question.options.map(option => [option.key, { text: option.text }])))); }],
    ['missing answer', (value: ReturnType<typeof artifact>) => { value.answers.pop(); }]
  ])('rejects %s', (_label, change) => { const value = artifact('mailing'); change(value); expect(parseSessionArtifact(JSON.stringify(value)).ok).toBe(false); });
  it('rejects truncated JSON, an edited fixed question and final-only question changes', () => {
    expect(parseSessionArtifact('{"formatVersion":').ok).toBe(false); const branch = artifact('timetable'); branch.questions[0]!.prompt = branch.questions[0]!.prompt.replace('每天', '每周'); expect(parseSessionArtifact(JSON.stringify(branch)).ok).toBe(false);
    const final = artifact('mailing', 'self-test'); final.questions[2]!.prompt += ' changed'; expect(compareSessionArtifacts(artifact('mailing'), final)).toHaveLength(1);
  });
});
it('publishes eleven levels and compiles each learned reference; entering a round never touches the wiring already done', async () => {
  const completion = buildLoopCompletion(), initial = importBuildLoopToSession(completion);
  expect(initial.bindings).toEqual(completion.evaluationSnapshot.bindings);
  for (const node of completion.evaluationSnapshot.solution.agents[0]!.flow.nodes) { const actual = initial.agents[0]!.flow.nodes.find(item => item.id === node.id)!; expect(actual.inputs).toEqual(node.inputs); expect(actual.kind).toBe(node.kind); }
  const registry = createCapabilityRegistry(); let learned = initial;
  for (const round of [1, 2, 3, 4, 5] as const) {
    const half = advanceSessionSolution(learned, round), reference = sessionRoundReference(learned, round);
    const rules = sessionControlRules(round, 6, reference);
    expect(compile(reference, rules, registry, { fixedInput: sessionFixedInput() }).ok).toBe(true);
    // 进新的一轮，旧线一根不拆，也不替他放组件：照样跑得了，只是还没做到这一轮。
    expect(half).toEqual(learned); expect(compile(half, rules, registry, { fixedInput: sessionFixedInput() }).ok).toBe(true); expect(sessionControlDefinition.reached!(half)).toBe(Math.max(1, round - 1)); expect(sessionControlDefinition.reached!(reference)).toBe(round);
    const scope = sessionRoundScope(half, round); expect(scope.visibleNodeIds).toEqual(half.agents[0]!.flow.nodes.map(node => node.id));
    // 新组件要的数据，都从画布上的口接，没有别处来的。
    expect(scope.references).toEqual([]); learned = reference;
  }
  const reward = sessionControlRewardTemplate(learned); const expanded = compile(reward, sessionControlRules(5, 6, learned), registry, { fixedInput: sessionFixedInput() }); expect(expanded.ok).toBe(true);
  const registration = createCourseRegistration(); expect(registration.catalog.getCourse(VERSIONS.course)?.levels).toHaveLength(11); expect(registration.catalog.getLevel('context-and-compaction', '2.0.0')).toBeUndefined();
  expect(SESSION_ROUNDS).toHaveLength(5); expect(sessionControlTeaching).toHaveLength(6); expect(sessionRoundInput(5, 'timetable').initial.length).toBeLessThan(2000);
  const profile = registration.getExecutionProfile('session-control', sessionControlLevel.version)!; expect(profile.limits.maxModelCalls).toBe(6); expect(sessionControlLevel.challenge.limits.maxModelCalls).toBe(8);
  if (!expanded.ok) return;
  const material = { schemaVersion: '1.0.0' as const, levelId: 'session-control', levelVersion: sessionControlLevel.version, solution: learned, program: expanded.program, limits: rulesFor(learned) };
  const fingerprint = await configurationFingerprint(material); const shown = structuredClone(material); shown.program.sourceMap.entries = []; expect(await configurationFingerprint(shown)).toBe(fingerprint);
  const receiving = inheritSessionCapability({ schemaVersion: '1.0.0', fromLevelId: 'session-control', toLevelId: 'context-and-compaction', acceptedSnapshotId: 'actual-pass', solution: learned, program: expanded.program, configurationFingerprint: fingerprint, createEmptySessions: true }); expect(receiving.solution.bindings).toEqual(initial.bindings); expect(receiving.createEmptySessions).toBe(true);
  // Receiver exists only in this test; production must not publish level six.
  const receiver = { ...structuredClone(sessionControlLevel), id: 'context-and-compaction', title: '测试接收关', prerequisites: ['session-control'], starter: { template: reward, imports: [{ fromLevelId: 'session-control', select: 'capabilities' as const, capabilityRefs: [{ id: 'session.control', version: '1.0.0' }] }] } };
  const catalog = createLevelCatalog([...publishedPackages, { level: receiver, teaching: [], hints: [] }]);
  expect(validatePackage(receiver, { ...profile, level: { id: receiver.id, version: receiver.version } }, { catalog, levels: [...publishedPackages.map(item => item.level), receiver], capabilities: registry, environments: registration.environments, judges: registration.judges, views: [{ id: 'session', version: '1.0.0' }], tools: [{ id: 'read_webpage', version: '1.0.0' }] }).ok).toBe(true);
  expect(Object.keys(receiving)).not.toContain('history');
});
const rulesFor = (solution: Parameters<typeof sessionControlRules>[2]) => sessionControlRules(5, 6, solution).limits;

it('editable templates fit unchanged input limits and preserve every public question and output requirement', () => {
  for (const topic of ['mailing', 'timetable'] as const) for (const round of [1, 2, 3, 4, 5] as const) {
    const inputs = sessionRoundInput(round, topic);
    for (const text of Object.values(inputs)) expect([...text].length).toBeLessThanOrEqual(2000);
    if (round >= 4) for (const text of [inputs.initial, inputs.followUp]) {
      for (const question of SESSION_PUBLIC_QUESTIONS[topic]) expect(text).toContain(question.prompt);
      for (const requirement of ['完整纯 JSON', 'questions/answers', '24000', 'A–D', 'sourceUrls', 'formatVersion="1.0.0"', 'questions 是恰4个对象的数组', 'options 是恰4个对象的数组', 'answers 是恰4个对象的数组']) expect(text).toContain(requirement);
    }
    expect(inputs.initial).not.toContain(inputs.supplement);
    expect(inputs.initial).not.toContain(inputs.followUp);
  }
});

it('actual initial and queued templates disclose the same legal options array as the public guide', () => {
  const guide = sessionControlTeaching[0]!.markdown;
  for (const topic of ['mailing', 'timetable'] as const) {
    const format = sessionArtifactFormat(topic);
    const options = format.slice(format.indexOf('options 是'), format.indexOf('answers 是'));
    const example = JSON.parse(options.slice(options.indexOf('[{'), options.indexOf('}]') + 2));
    expect(example).toEqual(['A', 'B', 'C', 'D'].map(key => ({ key, text: `原${key}文字` })));
    expect(guide).toContain(options);
    for (const round of [4, 5] as const) {
      const input = sessionRoundInput(round, topic);
      expect(input.initial).toContain(options); expect(input.followUp).toContain(options);
      expect(sessionFixedInput(topic, input.initial).messages).toEqual([{ role: 'user', content: input.initial }]);
      expect(sessionFixedInput(topic, input.followUp).messages).toEqual([{ role: 'user', content: input.followUp }]);
    }
  }
});

it.each(['mailing', 'timetable'] as const)('projects both %s kinds without changing raw questions, keys or answer links', topic => {
  for (const kind of ['exercise', 'self-test'] as const) {
    const source = artifact(topic, kind); source.questions[0]!.options.reverse();
    const original = JSON.stringify(source), view = sessionArtifactView(source);
    expect(view.title).toBe(`${topic === 'mailing' ? '寄信' : '线路'}${kind === 'exercise' ? '练习' : '最终自测卷'}`);
    expect(view.questions).toEqual(source.questions); expect(view.answers).toEqual(source.answers); expect(JSON.stringify(source)).toBe(original);
  }
});

it.each([2, 3, 4, 5] as const)('completes round %s from what the learner carried in, without changing the learner graph or earned configuration', async round => {
  let learned = importBuildLoopToSession(buildLoopCompletion());
  // Distinct actual state keys and model configuration must survive; no template replacement.
  for (const node of learned.agents[0]!.flow.nodes) {
    if (typeof node.config.key === 'string') node.config.key = `earned.${node.config.key}`;
    for (const ref of Object.values(node.inputs)) if (ref.kind === 'state') ref.key = `earned.${ref.key}`;
  }
  const model = learned.bindings.find(binding => binding.kind === 'model'); if (!model) throw Error('Expected actual inherited model'); model.options.temperature = 0.17;
  learned.agents[0]!.flow.nodes.find(node => node.kind === 'messages.build')!.inputs.system = { kind: 'constant', value: '保留我的实际系统提示。' };
  for (const previous of [2, 3, 4] as const) if (previous < round) learned = sessionRoundReference(learned, previous);
  const half = advanceSessionSolution(learned, round), original = structuredClone(half), reference = sessionRoundReference(half, round), registry = createCapabilityRegistry(), rules = sessionControlRules(round, 6, reference);
  expect(half).toEqual(learned);
  const compiled = compile(reference, rules, registry, { fixedInput: sessionFixedInput() }); expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
  expect(half).toEqual(original); expect(reference.bindings).toEqual(learned.bindings); expect(sessionRoundReference(reference, round)).toEqual(reference);
  expect(reference.agents[0]!.flow.nodes.find(node => node.kind === 'messages.build')!.inputs.system).toEqual(learned.agents[0]!.flow.nodes.find(node => node.kind === 'messages.build')!.inputs.system);
  for (const previousNode of learned.agents[0]!.flow.nodes) {
    const current = reference.agents[0]!.flow.nodes.find(node => node.id === previousNode.id)!;
    expect(current.config).toEqual(previousNode.config);
    if (previousNode.kind !== 'messages.build') expect(current.inputs).toEqual(previousNode.inputs);
  }
  // 新卡插在旧线中间：带来的几样，出口接着的东西只多不少。
  for (const edge of half.agents[0]!.flow.edges) expect(reference.agents[0]!.flow.edges.some(item => item.from === edge.from && item.exit === edge.exit)).toBe(true);
});

it('第 4 轮接错了，参考方案照样回到该接的样子：两张卡接反、把转回去的线直接接到了 LLM Call', () => {
  let learned = importBuildLoopToSession(buildLoopCompletion()); for (const round of [2, 3] as const) learned = sessionRoundReference(learned, round);
  const right = sessionRoundReference(learned, 4), edges = (solution: typeof right) => solution.agents[0]!.flow.edges.map(edge => `${edge.from}.${edge.exit}>${edge.to}`).sort();
  expect(edges(right)).toEqual(expect.arrayContaining(['session-save-tool.next>session-read-tool', 'session-read-tool.take>round-append-tool', 'session-read-tool.empty>history/update', 'round-append-tool.next>history/update', 'session-read-answer.take>round-append-answer', 'session-read-answer.empty>output', 'round-append-answer.next>history/update']));
  // 两张“读取补充”换了位置，各自后面接的也跟着错。
  const crossed = structuredClone(right), swap: Record<string, string> = { 'session-read-tool': 'session-read-answer', 'session-read-answer': 'session-read-tool' }; for (const edge of crossed.agents[0]!.flow.edges) if (swap[edge.to]) edge.to = swap[edge.to]!;
  // 按接在哪认，不看编号：哪张在哪条路上就用在哪条路上。
  const mended = sessionRoundReference(crossed, 4); expect(sessionControlDefinition.reached!(crossed)).toBeLessThan(4); expect(sessionControlDefinition.reached!(mended)).toBe(4); expect(mended.agents[0]!.flow.nodes.map(node => node.id).sort()).toEqual(right.agents[0]!.flow.nodes.map(node => node.id).sort());
  expect(compile(mended, sessionControlRules(4, 6, mended), createCapabilityRegistry(), { fixedInput: sessionFixedInput() }).ok).toBe(true);
  // 看完补充没转到“再次执行”，直接叫她：新添的没人收走。
  const astray = structuredClone(right); for (const edge of astray.agents[0]!.flow.edges) if (edge.from === 'session-save-tool') edge.to = 'call';
  expect(edges(sessionRoundReference(astray, 4))).toEqual(edges(right));
});

it('换主线以前建的会话还能取到示例文字', () => {
  expect(sessionControlDefinition.inputs(2, 'arithmetic')).toEqual(sessionControlDefinition.inputs(2, 'mailing'));
  expect(sessionControlDefinition.inputs(5, 'conditionals')).toEqual(sessionControlDefinition.inputs(5, 'timetable'));
  expect(() => sessionControlDefinition.inputs(2, 'unknown')).toThrow(RangeError);
});
