import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { CompletionSnapshotSchema, VERSIONS } from '@agent-learning/contracts';
import { compile, configurationFingerprint, inheritSessionCapability } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { createCourseRegistration, validatePackage } from '../server';
import { createLevelCatalog, publishedPackages } from '../src';
import { advanceSessionSolution, importBuildLoopToSession, importSessionToContext, sessionArtifactFormat, sessionControlLevel, sessionControlRewardTemplate, sessionControlRules, sessionFixedInput, sessionRoundInput, sessionRoundReference, sessionRoundScope, SESSION_ROUNDS, sessionControlTeaching } from '../src/session-control';
import { compareSessionArtifacts, parseSessionArtifact, sessionArtifactView, SESSION_PUBLIC_QUESTIONS } from '../src/session-artifact';
import { artifact } from '../../../tests/fixtures/level05/session-artifact';
import { fixtureIncompleteEvaluation } from '../../contracts/fixtures';

describe('session-control public artifact', () => {
  it.each(['arithmetic', 'conditionals'] as const)('parses disclosed %s questions, reordered display and actual correct values', topic => {
    const exercise = artifact(topic), final = artifact(topic, 'self-test'); final.questions.reverse(); final.answers.reverse(); final.questions.forEach(question => question.options.reverse());
    expect(parseSessionArtifact(JSON.stringify(exercise)).ok).toBe(true); expect(parseSessionArtifact(JSON.stringify(final)).ok).toBe(true); expect(compareSessionArtifacts(exercise, final)).toEqual([]);
    const crlf = artifact(topic); crlf.questions.forEach(question => question.prompt = question.prompt.replaceAll('\n', '\r\n')); expect(parseSessionArtifact(JSON.stringify(crlf)).ok).toBe(true);
  });
  it.each([
    ['missing public', (value: ReturnType<typeof artifact>) => { value.questions[0]!.id = 'replaced'; value.answers[0]!.questionId = 'replaced'; }],
    ['duplicate id', (value: ReturnType<typeof artifact>) => { value.questions[1]!.id = value.questions[0]!.id; }],
    ['equivalent option', (value: ReturnType<typeof artifact>) => { value.questions[0]!.options[0]!.text = '4.0'; }],
    ['wrong visible value', (value: ReturnType<typeof artifact>) => { value.answers[0]!.optionKey = 'A'; }],
    ['changed prompt', (value: ReturnType<typeof artifact>) => { value.questions[0]!.prompt += ' '; }],
    ['fake URL', (value: ReturnType<typeof artifact>) => { value.answers[0]!.sourceUrls = ['https://example.org/python']; }],
    ['unknown key', (value: ReturnType<typeof artifact>) => { Reflect.set(value.answers[0]!, 'optionKey', 'E'); }],
    ['hidden value', (value: ReturnType<typeof artifact>) => { Reflect.set(value.questions[0]!.options[0]!, 'value', 4); }],
    ['real counterexample: options keyed to strings', (value: ReturnType<typeof artifact>) => { value.questions.forEach(question => Reflect.set(question, 'options', Object.fromEntries(question.options.map(option => [option.key, option.text])))); }],
    ['real counterexample: options keyed to text objects', (value: ReturnType<typeof artifact>) => { value.questions.forEach(question => Reflect.set(question, 'options', Object.fromEntries(question.options.map(option => [option.key, { text: option.text }])))); }],
    ['missing answer', (value: ReturnType<typeof artifact>) => { value.answers.pop(); }]
  ])('rejects %s', (_label, change) => { const value = artifact('arithmetic'); change(value); expect(parseSessionArtifact(JSON.stringify(value)).ok).toBe(false); });
  it('rejects truncated JSON, edited code and final-only question changes', () => {
    expect(parseSessionArtifact('{"formatVersion":').ok).toBe(false); const branch = artifact('conditionals'); branch.questions[0]!.prompt = branch.questions[0]!.prompt.replace('x > 0', 'x >= 0'); expect(parseSessionArtifact(JSON.stringify(branch)).ok).toBe(false);
    const final = artifact('arithmetic', 'self-test'); final.questions[2]!.prompt += ' changed'; expect(compareSessionArtifacts(artifact('arithmetic'), final)).toHaveLength(1);
  });
});
it('publishes five levels and compiles each learned reference while keeping each new round half built', async () => {
  const proof = JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8'));
  const completion = CompletionSnapshotSchema.parse(proof.completion), initial = importBuildLoopToSession(completion);
  expect(initial.bindings).toEqual(completion.evaluationSnapshot.bindings);
  for (const node of completion.evaluationSnapshot.solution.agents[0]!.flow.nodes) { const actual = initial.agents[0]!.flow.nodes.find(item => item.id === node.id)!; expect(actual.inputs).toEqual(node.inputs); expect(actual.kind).toBe(node.kind); }
  const registry = createCapabilityRegistry(); let learned = initial;
  for (const round of [1, 2, 3, 4, 5] as const) {
    const half = advanceSessionSolution(learned, round), reference = sessionRoundReference(learned, round);
    const rules = sessionControlRules(round, 6, reference);
    expect(compile(reference, rules, registry, { fixedInput: sessionFixedInput() }).ok).toBe(true);
    if (round > 1) expect(compile(half, rules, registry, { fixedInput: sessionFixedInput() }).ok).toBe(false);
    const scope = sessionRoundScope(half, round); expect(scope.visibleNodeIds).toEqual(half.agents[0]!.flow.nodes.map(node => node.id));
    expect(scope.references.find(item => item.id === 'loop-response')?.ref).toEqual(half.agents[0]!.flow.nodes.find(node => node.kind === 'tools.execute')!.inputs.response); learned = reference;
  }
  const reward = sessionControlRewardTemplate(learned); const expanded = compile(reward, sessionControlRules(5, 6, learned), registry, { fixedInput: sessionFixedInput() }); expect(expanded.ok).toBe(true);
  const registration = createCourseRegistration(); expect(registration.catalog.getCourse(VERSIONS.course)?.levels).toHaveLength(5); expect(registration.catalog.getLevel('context-and-compaction', '1.0.0')).toBeUndefined();
  expect(SESSION_ROUNDS).toHaveLength(5); expect(sessionControlTeaching).toHaveLength(6); expect(sessionRoundInput(5, 'conditionals').initial.length).toBeLessThan(2000);
  const profile = registration.getExecutionProfile('session-control', '1.0.0')!; expect(profile.limits.maxModelCalls).toBe(6); expect(sessionControlLevel.challenge.limits.maxModelCalls).toBe(8);
  if (!expanded.ok) return;
  const material = { schemaVersion: '1.0.0' as const, levelId: 'session-control', levelVersion: '1.0.0', solution: learned, program: expanded.program, limits: rulesFor(learned) };
  const fingerprint = await configurationFingerprint(material); const shown = structuredClone(material); shown.program.sourceMap.entries = []; expect(await configurationFingerprint(shown)).toBe(fingerprint);
  const receiving = inheritSessionCapability({ schemaVersion: '1.0.0', fromLevelId: 'session-control', toLevelId: 'context-and-compaction', acceptedSnapshotId: 'actual-pass', solution: learned, program: expanded.program, configurationFingerprint: fingerprint, createEmptySessions: true }); expect(receiving.solution.bindings).toEqual(initial.bindings); expect(receiving.createEmptySessions).toBe(true);
  // Receiver exists only in this test; production must not publish level six.
  const receiver = { ...structuredClone(sessionControlLevel), id: 'context-and-compaction', title: '测试接收关', prerequisites: ['session-control'], starter: { template: reward, imports: [{ fromLevelId: 'session-control', select: 'capabilities' as const, capabilityRefs: [{ id: 'session.control', version: '1.0.0' }] }] } };
  const catalog = createLevelCatalog([...publishedPackages, { level: receiver, teaching: [], hints: [] }]);
  expect(validatePackage(receiver, { ...profile, level: { id: receiver.id, version: receiver.version } }, { catalog, capabilities: registry, environments: registration.environments, judges: registration.judges, views: [{ id: 'session', version: '1.0.0' }], tools: [{ id: 'read_webpage', version: '1.0.0' }] }).ok).toBe(true);
  expect(Object.keys(receiving)).not.toContain('history');
  expect(() => importSessionToContext({ ...completion, levelId: 'session-control', evaluationSnapshot: fixtureIncompleteEvaluation.snapshot })).toThrow();
});
const rulesFor = (solution: Parameters<typeof sessionControlRules>[2]) => sessionControlRules(5, 6, solution).limits;

it('editable templates fit unchanged input limits and preserve every public question and output requirement', () => {
  for (const topic of ['arithmetic', 'conditionals'] as const) for (const round of [1, 2, 3, 4, 5] as const) {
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
  for (const topic of ['arithmetic', 'conditionals'] as const) {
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

it.each(['arithmetic', 'conditionals'] as const)('projects both %s kinds without changing raw questions, keys or answer links', topic => {
  for (const kind of ['exercise', 'self-test'] as const) {
    const source = artifact(topic, kind); source.questions[0]!.options.reverse();
    const original = JSON.stringify(source), view = sessionArtifactView(source);
    expect(view.title).toBe(`${topic === 'arithmetic' ? '算术' : '条件分支'}${kind === 'exercise' ? '练习' : '最终自测卷'}`);
    expect(view.questions).toEqual(source.questions); expect(view.answers).toEqual(source.answers); expect(JSON.stringify(source)).toBe(original);
  }
});

it.each([2, 3, 4, 5] as const)('completes round %s help from the actual half-built graph without changing the learner graph or earned configuration', async round => {
  const proof = JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8'));
  let learned = importBuildLoopToSession(CompletionSnapshotSchema.parse(proof.completion));
  // Distinct actual state keys and model configuration must survive; no template replacement.
  for (const node of learned.agents[0]!.flow.nodes) {
    if (node.kind === 'state.write' && typeof node.config.key === 'string') node.config.key = `earned.${node.config.key}`;
    for (const ref of Object.values(node.inputs)) if (ref.kind === 'state') ref.key = `earned.${ref.key}`;
  }
  const model = learned.bindings.find(binding => binding.kind === 'model'); if (!model) throw Error('Expected actual inherited model'); model.options.temperature = 0.17;
  learned.agents[0]!.flow.nodes.find(node => node.kind === 'messages.build')!.inputs.system = { kind: 'constant', value: '保留我的实际系统提示。' };
  for (const previous of [2, 3, 4] as const) if (previous < round) learned = sessionRoundReference(learned, previous);
  const half = advanceSessionSolution(learned, round), original = structuredClone(half), reference = sessionRoundReference(half, round), registry = createCapabilityRegistry(), rules = sessionControlRules(round, 6, reference);
  expect(compile(half, rules, registry, { fixedInput: sessionFixedInput() }).ok).toBe(false);
  const compiled = compile(reference, rules, registry, { fixedInput: sessionFixedInput() }); expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
  expect(half).toEqual(original); expect(reference.bindings).toEqual(learned.bindings); expect(sessionRoundReference(reference, round)).toEqual(reference);
  expect(reference.agents[0]!.flow.nodes.find(node => node.kind === 'messages.build')!.inputs.system).toEqual(learned.agents[0]!.flow.nodes.find(node => node.kind === 'messages.build')!.inputs.system);
  for (const previousNode of learned.agents[0]!.flow.nodes) {
    const current = reference.agents[0]!.flow.nodes.find(node => node.id === previousNode.id)!;
    expect(current.config).toEqual(previousNode.kind === 'messages.build' && round === 3 ? { mode: 'compose', autoHistory: false } : previousNode.config);
    const previousValue = previousNode.inputs.value;
    const changedWriter = round === 4 && previousNode.kind === 'state.write' && previousValue?.kind === 'output' && learned.agents[0]!.flow.nodes.find(node => node.id === previousValue.nodeId)?.kind === 'messages.appendToolResults';
    if (previousNode.kind !== 'messages.build' && !changedWriter) expect(current.inputs).toEqual(previousNode.inputs);
  }
  for (const edge of half.agents[0]!.flow.edges) expect(reference.agents[0]!.flow.edges).toContainEqual(edge);
});
