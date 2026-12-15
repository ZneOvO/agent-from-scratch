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
  'connect-model': ['sha256:ab83215423c4474f7996c8f107f472b8f1d46c9406a618a26e1d3b80b24469b4', 'sha256:90be38f4da4438abb0b2683c556a9576e2559d857fc186c024b8af3eacf057c7'],
  'compose-messages': ['sha256:7e3c0fe29e24ff4908395dd8d8da4bb21698e3e61f532721f91a84d170306616', 'sha256:21aa561688899f13109335f5df0606e712971b571cb20af9afab7566ba5d6d87'],
  'call-tools': ['sha256:6cae91fb5b2840ca13fa8cca40e7e455eca3cc041e822e9d60ce943e6a59e1f6', 'sha256:4fd481066f83759185a2ec7a5dab4f4c102da5282224f94ba4866c21386ed5ad'],
  'build-loop': ['sha256:766d9a96e5492c1b530ad56dc60ac8f3a2a254f3d9c24da2356ad3cf58415697', 'sha256:b7e72e687487f82bbc098ee189e5495168be8c2489073efafeee08059bd57963'],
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
it.each([[2, '5c9537e776eb7578c15eb035335bdc0ad9776aff4a5ddeb4e5f2e6b8013d4217'], [5, '83f5306930041a22796fe8693e8329d0911dfb6fe182639aac3fd856f4c9fe85']] as const)('第五关第 %i 轮参考方案的配置指纹没有变', async (round, expected) => {
  const solution = sessionRoundReference(solvedBuildLoop(3), round), input = { ...sessionFixedInput('arithmetic', 'i') };
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
  const profile = createCourseRegistration().resolveProfile(sessionControlLevel, input, 'session'); if (!profile.ok) throw Error(JSON.stringify(profile.diagnostics));
  const model = solution.bindings.find(binding => binding.kind === 'model')!;
  const compiled = compileSessionForExecution({ solution, baseline: solution, rules: { ...sessionControlRules(5, 6, solution), limits: profile.value.limits }, fixedInput: input, profile: profile.value, capabilities: createCapabilityRegistry(), bindingDescriptions: [{ bindingId: model.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  expect(await configurationFingerprint({ schemaVersion: '1.0.0', levelId: sessionControlLevel.id, levelVersion: sessionControlLevel.version, solution: compiled.solution, program: compiled.program, limits: profile.value.limits })).toBe(expected);
});
