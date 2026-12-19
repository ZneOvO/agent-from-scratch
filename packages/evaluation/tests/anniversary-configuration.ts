// 测试用：一份编译得过的会话方案，写正式评测记录时当作“锁住的方案”。
import { sessionControlLimits } from '@agent-learning/contracts';
import type { SessionConfigurationSnapshot } from '@agent-learning/contracts';
import { compile } from '../../authoring/src';
import { fixtureRules } from '../../authoring/fixtures';
import { sessionFixtureInput, sessionKernelFixture } from '../../authoring/fixtures/session';
import { createCapabilityRegistry } from '../../capabilities/src';

const registry = createCapabilityRegistry(), solution = sessionKernelFixture(), rules = fixtureRules(true);
rules.availableCapabilities = registry.listDefinitions().map(definition => ({ id: definition.id, version: definition.version })); rules.limits = sessionControlLimits();
const compiled = compile(solution, rules, registry, { fixedInput: sessionFixtureInput });
if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
export const configuration: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: 'integrated', levelVersion: '1.0.0', solution, program: structuredClone(compiled.program), limits: rules.limits };
