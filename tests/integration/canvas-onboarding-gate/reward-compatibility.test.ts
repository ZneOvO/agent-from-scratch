import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { CompletionSnapshotSchema } from '@agent-learning/contracts';
import { compile, compileCanvasForExecution, canvasExplorationLimits } from '../../../packages/authoring/src';
import { fixtureRules } from '../../../packages/authoring/fixtures';
import { createCapabilityRegistry, SessionControlConfig, teachingComponentsForLevel } from '../../../packages/capabilities/src';
import { canvasFixedInput, publishedPackages, importBuildLoopExecution, importBuildLoopToSession, sessionControlRewardTemplate, sessionControlRules, sessionFixedInput, sessionRoundReference } from '../../../packages/levels/src';
import { fixtureCanvas } from '../../fixtures/canvas';

const registry = createCapabilityRegistry();
const learn = (source: Parameters<typeof sessionRoundReference>[0]) => {
  let learned = source;
  for (const round of [1, 2, 3, 4, 5] as const) learned = sessionRoundReference(learned, round);
  return learned;
};

it('expands and compiles the actual current canvas loop after all five session rounds', () => {
  const source = compileCanvasForExecution(fixtureCanvas('build-loop'), { ...fixtureRules(), limits: canvasExplorationLimits(publishedPackages.find(p => p.level.id === 'build-loop')!.level.challenge.limits), availableCapabilities: teachingComponentsForLevel(4).map(c => ({id:c.kind,version:c.version})) }, registry, {
    fixedInput: canvasFixedInput('当前画布工具循环'), bindingDescriptions: [{bindingId:'model',capabilities:{streaming:'known',toolCalls:'known',jsonOutput:'known'},diagnostics:[]}]
  });
  expect(source.ok, JSON.stringify(source.diagnostics)).toBe(true);
  if (!source.ok) return;
  const learned = learn(importBuildLoopExecution(source.solution));
  const reward = sessionControlRewardTemplate(learned), composite = reward.agents[0]!.flow.nodes[0]!;
  expect(reward.bindings).toEqual(learned.bindings);
  const expansion = registry.getRegistration(composite.kind, composite.version)!.expand!(composite.config);
  expect(expansion.flow).toEqual(learned.agents[0]!.flow);
  const compiled = compile(reward, sessionControlRules(5,6,learned),registry,{fixedInput:sessionFixedInput()});
  expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
  for (const kind of ['input.current','input.history','system.prompt','tools.define','history.read','branch.tools']) {
    expect(expansion.flow.nodes.some(n=>n.kind===kind&&n.version==='2.0.0')).toBe(true);
    const wrongVersion = SessionControlConfig.parse(composite.config); wrongVersion.flow.nodes.find(n=>n.kind===kind)!.version='1.0.0'; expect(SessionControlConfig.safeParse(wrongVersion).success).toBe(false);
  }
  const unsupported = structuredClone(composite.config); const parsed = SessionControlConfig.parse(unsupported);
  parsed.flow.nodes[0]!.kind = 'future.unpublished'; expect(SessionControlConfig.safeParse(parsed).success).toBe(false);
  const wrongFinish = SessionControlConfig.parse(composite.config); wrongFinish.resultNodeId = wrongFinish.flow.nodes.find(n=>n.kind==='llm.call')!.id; expect(SessionControlConfig.safeParse(wrongFinish).success).toBe(false);
  for (const kind of ['session.load','session.save','session.takeSupplements','session.nextTask']) {
    const missing = SessionControlConfig.parse(composite.config); missing.flow.nodes = missing.flow.nodes.filter(n=>n.kind!==kind); expect(SessionControlConfig.safeParse(missing).success).toBe(false);
  }
});

it('preserves the old published reward definition and compiled method bytes', async () => {
  const proof = JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json','utf8'));
  const learned = learn(importBuildLoopToSession(CompletionSnapshotSchema.parse(proof.completion))), reward = sessionControlRewardTemplate(learned);
  const compiled = compile(reward,sessionControlRules(5,6,learned),registry,{fixedInput:sessionFixedInput()}); expect(compiled.ok).toBe(true);
  const composite = reward.agents[0]!.flow.nodes[0]!, expansion = registry.getRegistration(composite.kind,composite.version)!.expand!(composite.config);
  expect(expansion.flow).toEqual(learned.agents[0]!.flow);
  const sha = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const identity = {definitionSha256:sha(registry.getDefinition('session.control','1.0.0')),compiledSha256:sha(compiled),expansionSha256:sha(expansion),rewardSha256:sha(reward)};
  if (process.env.REWARD_COMPATIBILITY_OUTPUT) {
    await mkdir('docs/work-products/canvas-onboarding-refinement/n04/reward-compatibility',{recursive:true});
    await writeFile(process.env.REWARD_COMPATIBILITY_OUTPUT,JSON.stringify(identity,null,2));
  }
  if (process.env.REWARD_COMPATIBILITY_BASELINE) expect(identity).toEqual(JSON.parse(await readFile(process.env.REWARD_COMPATIBILITY_BASELINE,'utf8')));
});
