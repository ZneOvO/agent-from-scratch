import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import path from 'node:path';
import { INITIAL_LEVEL_LIMITS } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistry, JsonObject, ModelRequest, ModelResponse, Program } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { compile, createProjectionHelpers } from '../src';
import type { ProjectionHelpers } from '../src';
import { continuationFixture, continuationRegistry } from '../fixtures/continuation';
import { chain, compositeFixture, connectModelFixture, fixtureRules, node, solution, toolLoopFixture } from '../fixtures';

const registry = createCapabilityRegistry();
function context() {
  const requests: ModelRequest[] = [];
  const handle: CapabilityContext = {
    runId: 'run', agentId: 'agent', agentSpecId: 'main', activationId: 'activation', signal: new AbortController().signal,
    budget: { steps: 0, modelCalls: 0, toolCalls: 0, elapsedMs: 0, contextCodePoints: 0 }, limits: INITIAL_LEVEL_LIMITS['connect-model'], readState: () => undefined, waitForUser: wait => wait(new AbortController().signal), emit: () => {},
    model: { async callModel(request) { requests.push(structuredClone(request)); const response: ModelResponse = { callId: 'call-1', completion: 'complete', finishReason: 'stop', usage: null, message: { role: 'assistant', content: `Reply to ${request.messages.at(-1)?.content}` } }; return response; } },
    tools: { async invokeTool() { throw new Error('Unexpected tool call'); } }
  };
  return { handle, requests };
}

async function loadProjection(code: string): Promise<{ program: Program; projectedCapabilities(helpers: ProjectionHelpers): CapabilityRegistry }> {
  const compiled = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext }, reportDiagnostics: true });
  expect(compiled.diagnostics).toEqual([]);
  const sourceUrl = `data:text/javascript;base64,${Buffer.from(compiled.outputText).toString('base64')}`;
  return import(/* @vite-ignore */ sourceUrl);
}

/** A fixed three-activation harness: no graph traversal, retry, branching or loop scheduler. */
async function observeThreeActivations(program: Program, capabilities: CapabilityRegistry) {
  const observed = context();
  const [messages, call, finish] = program.agents[0]!.flow.nodes;
  const invoke = async (node: NonNullable<typeof messages>, inputs: JsonObject) => capabilities.getRegistration(node.kind, node.version)!.execute!(node.config, inputs, observed.handle);
  const built = await invoke(messages!, { currentInput: 'Hello' });
  const response = await invoke(call!, { messages: built.outputs.messages! });
  const ended = await invoke(finish!, { value: response.outputs.text! });
  return { requests: observed.requests, stateChanges: [built.stateChanges, response.stateChanges, ended.stateChanges], outputs: ended.outputs, exits: [built.exit, response.exit, ended.exit] };
}

describe('executable TypeScript projection', () => {
  it('typechecks generated manual, composite and loop code against the real platform helper interface', () => {
    const configPath = ts.findConfigFile(process.cwd(), ts.sys.fileExists, 'tsconfig.json')!;
    const config = ts.readConfigFile(configPath, ts.sys.readFile);
    const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, path.dirname(configPath));
    const generated = new Map<string, string>(), all = continuationRegistry(), rules = { ...fixtureRules(true), availableCapabilities: all.listDefinitions().map(({ id, version }) => ({ id, version })) };
    for (const factory of [connectModelFixture, compositeFixture, toolLoopFixture, continuationFixture]) {
      const result = compile(factory(), rules, all);
      expect(result.ok).toBe(true);
      if (result.ok) generated.set(path.resolve('packages/authoring/tests', `${factory.name}.generated.ts`).replaceAll('\\', '/'), result.code);
    }
    const host = ts.createCompilerHost(parsed.options);
    const original = host.getSourceFile.bind(host);
    host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
      const code = generated.get(fileName.replaceAll('\\', '/'));
      return code === undefined ? original(fileName, languageVersion, onError, shouldCreateNewSourceFile) : ts.createSourceFile(fileName, code, languageVersion, true);
    };
    const program = ts.createProgram([...generated.keys()], parsed.options, host);
    expect(ts.getPreEmitDiagnostics(program).map(issue => ts.flattenDiagnosticMessageText(issue.messageText, '\n'))).toEqual([]);
  });
  it('executes projected helper callbacks and matches manual/composite observable inputs, calls, state and output', async () => {
    const manual = compile(connectModelFixture(), fixtureRules(), registry);
    const composite = compile(compositeFixture(), fixtureRules(), registry);
    expect(manual.ok && composite.ok).toBe(true);
    if (!manual.ok || !composite.ok) return;
    const manualCode = await loadProjection(manual.code);
    const compositeCode = await loadProjection(composite.code);
    expect(manualCode.program).toEqual(manual.program);
    expect(compositeCode.program).toEqual(composite.program);
    const primitiveResult = await observeThreeActivations(manual.program, registry);
    const expandedResult = await observeThreeActivations(composite.program, registry);
    const projectedManual = await observeThreeActivations(manualCode.program, manualCode.projectedCapabilities(createProjectionHelpers(registry)));
    const projectedComposite = await observeThreeActivations(compositeCode.program, compositeCode.projectedCapabilities(createProjectionHelpers(registry)));
    expect(expandedResult).toEqual(primitiveResult);
    expect(projectedManual).toEqual(primitiveResult);
    expect(projectedComposite).toEqual(primitiveResult);
    expect(primitiveResult.requests).toEqual([{ bindingId: 'model', maxOutputTokens: 512, tools: [], requiredCapabilities: [], messages: [{ role: 'user', content: 'Hello' }] }]);
    expect(primitiveResult.outputs).toEqual({ result: 'Reply to Hello' });
  });
  it('keeps comment delimiters as user data and refuses schema transformations of reserved data keys', async () => {
    const spec = connectModelFixture();
    spec.agents[0]!.flow.nodes[0]!.inputs.currentInput = { kind: 'input', path: ['task', '*/; throw new Error("injected"); /*'] };
    const result = compile(spec, fixtureRules(), registry);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const module = await loadProjection(result.code);
    expect(module.program).toEqual(result.program);
    const data = JSON.parse('{"__proto__":{"value":"own data"}}') as JsonObject;
    const finish = spec.agents[0]!.flow.nodes[2]!;
    finish.inputs.value = { kind: 'constant', value: data };
    const prototype = compile(spec, fixtureRules(), registry);
    expect(prototype.ok).toBe(false);
    expect(prototype.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'SOLUTION_SCHEMA', message: expect.stringContaining('JSON_RESERVED_KEY'), path: ['agents', 0, 'flow', 'nodes', 2, 'inputs', 'value', 'value', '__proto__'] })]));
  });
  it('preserves per-activation constants when nodes share a capability and identical configuration', async () => {
    const config = { key: 'value', operation: 'set' };
    const spec = solution(chain([node('first', 'state.write', config, { value: { kind: 'constant', value: 1 } }), node('second', 'state.write', config, { value: { kind: 'constant', value: 2 } }), node('finish', 'finish')]));
    const result = compile(spec, fixtureRules(), registry);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const generated = await loadProjection(result.code);
    const projected = generated.projectedCapabilities(createProjectionHelpers(registry));
    const execute = projected.getRegistration('state.write', '1.0.0')!.execute!;
    expect((await execute(config, { value: 1 }, context().handle)).stateChanges).toEqual([{ operation: 'set', key: 'value', value: 1 }]);
    expect((await execute(config, { value: 2 }, context().handle)).stateChanges).toEqual([{ operation: 'set', key: 'value', value: 2 }]);
  });
});
