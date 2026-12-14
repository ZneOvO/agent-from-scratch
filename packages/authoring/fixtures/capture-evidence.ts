/** Explicit offline evidence command; never imported by a production entry point. */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import { INITIAL_LEVEL_LIMITS } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistry, JsonObject, ModelRequest, Program } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { compile, createProjectionHelpers } from '../src';
import type { ProjectionHelpers } from '../src';
import { compositeFixture, connectModelFixture, fixtureRules, nestedLoopFixture, toolLoopFixture } from './index';

const directory = path.resolve('docs/work-products/v0.1-local-first-three/N02');
await mkdir(directory, { recursive: true });
const registry = createCapabilityRegistry();
const observed: unknown[] = [];
for (const [name, factory] of [['manual', connectModelFixture], ['composite', compositeFixture], ['loop', toolLoopFixture], ['nested-loop', nestedLoopFixture]] as const) {
  const compiled = compile(factory(), fixtureRules(true), registry);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  await writeFile(path.join(directory, `${name}.ts`), compiled.code, 'utf8');
  observed.push({ fixture: name, nodes: compiled.program.agents[0]!.flow.nodes.map(node => ({ id: node.id, kind: node.kind })), loopRegions: compiled.program.loopRegions, inputAvailability: compiled.program.inputAvailability, codeBytes: Buffer.byteLength(compiled.code) });
  if (name !== 'manual' && name !== 'composite') continue;
  const transpiled = ts.transpileModule(compiled.code, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } });
  const generated: { program: Program; projectedCapabilities(helpers: ProjectionHelpers): CapabilityRegistry } = await import(`data:text/javascript;base64,${Buffer.from(transpiled.outputText).toString('base64')}`);
  for (const [mode, capabilities] of [['primitive', registry], ['projected', generated.projectedCapabilities(createProjectionHelpers(registry))]] as const) {
    const calls: ModelRequest[] = [];
    let toolCalls = 0;
    const context: CapabilityContext = {
      runId: 'evidence-test', agentId: 'main-instance', agentSpecId: 'main', activationId: 'evidence-activation', signal: new AbortController().signal,
      budget: { steps: 0, modelCalls: 0, toolCalls: 0, elapsedMs: 0, contextCodePoints: 0 }, limits: INITIAL_LEVEL_LIMITS['connect-model'], readState: () => undefined, emit: () => {},
      model: { async callModel(request) { calls.push(structuredClone(request)); return { callId: 'test-call', completion: 'complete', finishReason: 'stop', usage: null, message: { role: 'assistant', content: 'Hello back' } }; } },
      tools: { async invokeTool() { toolCalls++; throw new Error('Unexpected tool call'); } }
    };
    const [build, call, finish] = generated.program.agents[0]!.flow.nodes;
    const invoke = (node: NonNullable<typeof build>, inputs: JsonObject) => capabilities.getRegistration(node.kind, node.version)!.execute!(node.config, inputs, context);
    const built = await invoke(build!, { currentInput: 'Hello' });
    const replied = await invoke(call!, { messages: built.outputs.messages! });
    const finished = await invoke(finish!, { value: replied.outputs.text! });
    observed.push({ fixture: name, mode, origin: 'test', modelCalls: calls.length, toolCalls, actualModelRequests: calls, stateChanges: [built.stateChanges, replied.stateChanges, finished.stateChanges], outputs: finished.outputs, exits: [built.exit, replied.exit, finished.exit] });
  }
}
await writeFile(path.join(directory, 'observations.json'), JSON.stringify(observed, null, 2) + '\n', 'utf8');
console.log(`Captured ${observed.length} fixture/activation observations in ${directory}; no network or credentials.`);
