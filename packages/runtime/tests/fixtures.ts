/** Test-only capabilities and adapters. No production registry exports this module. */
import { z } from 'zod';
import { CapabilityDefinitionSchema, JsonValueSchema, PreparedRunSchema } from '@agent-learning/contracts';
import type { CapabilityExecutor, CapabilityRegistration, EdgeSpec, ExternalCallContext, InputRef, JsonValue, ModelRequest, ModelResponse, NodeSpec, PreparedRun, RuntimeDependencies, StepResult } from '@agent-learning/contracts';
import { fixturePreparedRun } from '../../contracts/fixtures';

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((accept, fail) => { resolve = accept; reject = fail; });
  return { promise, resolve, reject };
}

export function result(value: JsonValue = null, exit = 'next', stateChanges: StepResult['stateChanges'] = []): StepResult {
  return { outputs: { value }, exit, stateChanges };
}

export function node(id: string, inputs: Record<string, InputRef> = {}): NodeSpec {
  return { id, kind: `test.${id}`, version: '1.0.0', config: {}, inputs };
}

export function prepared(nodes: NodeSpec[], edges: EdgeSpec[] = [], limits: Partial<PreparedRun['limits']> = {}): PreparedRun {
  return PreparedRunSchema.parse({
    ...fixturePreparedRun,
    bindings: [...fixturePreparedRun.bindings, { bindingId: 'tool-main', kind: 'tool', tool: 'test_tool', version: '1.0.0', schema: { type: 'object' } }],
    input: { inputVersion: '1.0.0', task: {}, messages: [], conversationRevisionId: null, conversationGeneration: null },
    program: {
      ...fixturePreparedRun.program,
      agents: [{ id: 'main', role: 'main', flow: { entryNodeId: nodes[0]!.id, nodes, edges } }],
      dependencies: [], sourceMap: { entries: [] }, loopRegions: [],
      inputAvailability: nodes.flatMap(node => Object.entries(node.inputs).flatMap(([inputPort, ref]) => ref.kind === 'output' ? [{ agentSpecId: 'main', nodeId: node.id, inputPort, producerNodeId: ref.nodeId, producerPort: ref.port, guaranteed: true, regionIds: [] }] : []))
    },
    limits: { ...fixturePreparedRun.limits, ...limits }
  });
}

export function registration(id: string, execute: CapabilityExecutor): CapabilityRegistration {
  return {
    definition: CapabilityDefinitionSchema.parse({
      id: `test.${id}`, version: '1.0.0', kind: 'primitive', title: 'Explicit test capability', description: 'Controlled fixture',
      configSchema: { type: 'object' }, inputs: [{ name: 'value', dataType: 'json', required: false, schema: {} }],
      outputs: [{ name: 'value', dataType: 'json', required: true, schema: {} }], exits: ['next', 'again', 'skip', 'error'], requiredModelCapabilities: [], presentation: { fields: [] }
    }),
    configValidator: z.record(z.string(), JsonValueSchema), inputValidators: { value: JsonValueSchema }, outputValidators: { value: JsonValueSchema },
    projectNode() { return { code: '// Test capability', outputExpressions: { value: 'null' } }; }, execute
  };
}

export function dependencies(executors: Record<string, CapabilityExecutor>, overrides: Partial<RuntimeDependencies> = {}): RuntimeDependencies {
  const registrations = new Map(Object.entries(executors).map(([id, execute]) => [`test.${id}`, registration(id, execute)]));
  return {
    sessionId: 'session-test',
    capabilities: {
      getDefinition: (id, version) => version === '1.0.0' ? registrations.get(id)?.definition : undefined,
      getRegistration: (id, version) => version === '1.0.0' ? registrations.get(id) : undefined,
      listDefinitions: () => [...registrations.values()].map(item => item.definition)
    },
    model: {
      origin: 'test',
      describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }),
      callModel: async () => { throw new Error('Unexpected model call in test'); }
    },
    tools: { origin: 'test', invokeTool: async () => { throw new Error('Unexpected tool call in test'); } },
    authorize: () => ({ ok: true, value: null }), redact: value => value, ...overrides
  };
}

export const modelRequest: ModelRequest = { bindingId: 'model-main', messages: [{ role: 'user', content: 'Hello 🌏' }], maxOutputTokens: 512, tools: [], requiredCapabilities: [] };
export const toolRequest = { bindingId: 'tool-main', request: { id: 'tool-request-1', type: 'function' as const, function: { name: 'test_tool', arguments: '{}' } } };
export function modelResponse(callId: string): ModelResponse {
  return { callId, message: { role: 'assistant', content: 'test response' }, completion: 'complete', finishReason: 'stop', usage: null };
}

export function record(context: ExternalCallContext, callId: string, status: 'sent' | 'completed', kind: 'model' | 'tool' = 'model') {
  const time = new Date().toISOString();
  context.recordCall({
    callId, runId: context.runId, agentId: context.agentId, activationId: context.activationId,
    bindingId: kind === 'model' ? 'model-main' : 'tool-main', kind, origin: 'test', requestedAt: time,
    completedAt: status === 'sent' ? null : time, requestRef: { contentId: `request-${callId}`, digest: 'test-digest', mediaType: 'application/json', byteLength: 10 },
    resultRef: status === 'completed' ? { contentId: `result-${callId}`, digest: 'test-result-digest', mediaType: 'application/json', byteLength: 10 } : null,
    status, finishReason: status === 'sent' ? null : 'stop', error: null
  });
}

export async function flush(): Promise<void> { for (let index = 0; index < 20; index++) await Promise.resolve(); }
