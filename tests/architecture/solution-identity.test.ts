// 方案身份：第 1–4 关的 methodHash 和第五关的配置指纹。
// 学习者的成绩和作品都记在身份名下。组件定义（连说明文字）、上限和关卡内容都算在里面，改一个字身份就变，
// 以前的成绩和作品会变成"旧方案"做的。所以这里把现在的值钉住：
// 测试不过，先想清楚是不是真的要让大家重做；确实要改，再更新下面的值，并在实施计划里记一笔。
import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { compileSessionForExecution, configurationFingerprint } from '../../packages/authoring/src';
import { createCapabilityRegistry } from '../../packages/capabilities/src';
import { createCourseRegistration } from '../../packages/levels/server';
import { sessionControlLevel, sessionControlRules, sessionFixedInput, sessionRoundReference } from '../../packages/levels/src';
import { localBackendFixture } from '../../apps/web/tests/local-backend-fixture';
import { solvedBuildLoop } from '../fixtures/level04/solved';

const canvas: Record<string, [four: string, six: string]> = {
  'connect-model': ['sha256:634fc685b4ca829e1a6a4994cdfe7efd9a19a643015cd2fff0a29b3faa996251', 'sha256:43c42b6d1a2012ffcdfa6d078fb3bac8eabf07b44f7a29a5a9bf5df5f10f22c0'],
  'compose-messages': ['sha256:bf2c0d39cfba34ec45188cdc17ffd48546127255f96aca31ad8eef4ec2df371d', 'sha256:816a3552542c0a40326d11a5e4f9bd2bbf20cc07ea8744b95c6f81f6da24dead'],
  'call-tools': ['sha256:c2b295ca114d528acd4bdcd788b849fa228ccc3e9716844a61f850efe00dfa2b', 'sha256:1f070a95ab6beaec723e421611abd1ae885eaecec0b10b4c14d6920c43b46dee'],
  'build-loop': ['sha256:f1ebb18bfda4272cb894b5f8745fe63d0dc5dee9da8a1bd68dbf130ec985a59e', 'sha256:f1f75123bf10d7efc0e141ac2af32f1468da531c6ffa0ad1f7713958ede8ce03'],
};
it.each(Object.entries(canvas))('%s 的方案身份没有变', async (levelId, expected) => {
  const fixture = await localBackendFixture(); await fixture.connect();
  const hashes = [];
  for (const maxModelCalls of [4, 6]) {
    const { requestId: _request, editorState: _editor, bindingRefs: _refs, ...body } = { ...fixture.request(levelId, { kind: 'teaching', round: 1, currentInput: 'x', history: [] }), maxModelCalls };
    hashes.push((await fixture.ok('/canvas/compile', body)).method.methodHash);
  }
  await fixture.backend.close(); expect(hashes).toEqual(expected);
});
it.each([[2, '8b71899f16ace1f17b8bcfc947d1e4195759f4a759043d712a72afb8531321c7'], [5, 'ba9cc5c6a55820469d16961ec06759bcc09ab9b5a7c6cb5036ad73f222191b24']] as const)('第五关第 %i 轮参考方案的配置指纹没有变', async (round, expected) => {
  const solution = sessionRoundReference(solvedBuildLoop(3), round), input = { ...sessionFixedInput('mailing', 'i') };
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
  const profile = createCourseRegistration().resolveProfile(sessionControlLevel, input, 'session'); if (!profile.ok) throw Error(JSON.stringify(profile.diagnostics));
  const model = solution.bindings.find(binding => binding.kind === 'model')!;
  const compiled = compileSessionForExecution({ solution, baseline: solution, rules: { ...sessionControlRules(5, 6, solution), limits: profile.value.limits }, fixedInput: input, profile: profile.value, capabilities: createCapabilityRegistry(), bindingDescriptions: [{ bindingId: model.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  expect(await configurationFingerprint({ schemaVersion: '1.0.0', levelId: sessionControlLevel.id, levelVersion: sessionControlLevel.version, solution: compiled.solution, program: compiled.program, limits: profile.value.limits })).toBe(expected);
});
