/** Explicit test data. Never import this module into a production registry or browser bundle. */
import { z } from 'zod';
import {
  CapabilityDefinitionSchema, CompileRequestSchema, CompileResponseSchema, ContentResponseSchema, DraftSchema, EvaluationReportSchema, EvaluationSnapshotSchema,
  FixedInputSchema, INITIAL_LEVEL_LIMITS, MessageSchema, ModelResponseSchema, PreparedRunSchema, ProgramSchema,
  RunEventSchema, RunReportSchema, SessionResponseSchema, SolutionSpecSchema, StartRunRequestSchema
} from '../src/index';
import type { CapabilityRegistration, CopyMigration, Draft, JsonObject } from '../src/index';

export const fixtureTime = '2026-09-09T00:00:00.000Z';
export const fixtureMessages = z.array(MessageSchema).parse([
  { messageId: 'message-1', role: 'system', content: 'Return a short answer.' },
  { messageId: 'message-2', role: 'user', content: 'Read the documentation.' },
  { messageId: 'message-3', role: 'assistant', content: null, tool_calls: [{ id: 'tool-call-1', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://docs.python.org/3/tutorial/"}' } }] },
  { messageId: 'message-4', role: 'tool', tool_call_id: 'tool-call-1', content: 'The Python Tutorial' }
]);
export const fixtureSolution = SolutionSpecSchema.parse({
  schemaVersion: '1.0.0', entryAgentId: 'main',
  agents: [{ id: 'main', role: 'main', flow: { entryNodeId: 'ask', nodes: [
    { id: 'ask', kind: 'llm.call', version: '1.0.0', config: { bindingId: 'model-main', maxOutputTokens: 512 }, inputs: { messages: { kind: 'input', path: ['messages'] } } },
    { id: 'finish', kind: 'finish', version: '1.0.0', config: {}, inputs: { value: { kind: 'output', nodeId: 'ask', port: 'response' } } }
  ], edges: [{ from: 'ask', exit: 'next', to: 'finish' }] } }],
  bindings: [{ bindingId: 'model-main', kind: 'model', endpoint: 'https://model.example.com/v1', model: 'fixture-model', options: { thinking: 'disabled' } }]
});
export const fixtureProgram = ProgramSchema.parse({
  programVersion: '1.0.0', solutionSchemaVersion: '1.0.0', agents: fixtureSolution.agents, entryAgentId: 'main', bindings: fixtureSolution.bindings,
  dependencies: [{ kind: 'capability', id: 'llm.call', version: '1.0.0', digest: 'fixture-digest', content: { id: 'llm.call', version: '1.0.0', fixture: true } }],
  sourceMap: { entries: fixtureSolution.agents[0]!.flow.nodes.map((node, index) => ({ agentSpecId: 'main', nodeId: node.id, userNodeId: node.id, componentPath: [], code: { file: 'solution.ts', startLine: index + 1, endLine: index + 1 } })) },
  loopRegions: [], inputAvailability: [{ agentSpecId: 'main', nodeId: 'finish', inputPort: 'value', producerNodeId: 'ask', producerPort: 'response', guaranteed: true, regionIds: [] }]
});
export const fixtureInput = FixedInputSchema.parse({ inputVersion: '1.0.0', task: { prompt: 'Hello' }, messages: [{ role: 'user', content: 'Hello' }], conversationRevisionId: 'conversation-1', conversationGeneration: 0 });
export const fixturePreparedRun = PreparedRunSchema.parse({ preparedRunId: 'prepared-1', program: fixtureProgram, bindings: fixtureSolution.bindings, input: fixtureInput, limits: INITIAL_LEVEL_LIMITS['connect-model'], environmentId: 'environment-1', evidenceOrigin: 'test' });
export const fixtureModelResponse = ModelResponseSchema.parse({ callId: 'call-1', message: { role: 'assistant', content: 'Hello!' }, completion: 'complete', finishReason: 'stop', usage: null });
export const fixtureRunEvent = RunEventSchema.parse({ schemaVersion: '1.0.0', eventId: 'event-1', runId: 'run-1', seq: 1, timestamp: fixtureTime, type: 'model.delta', agentId: 'agent-instance-1', agentSpecId: 'main', nodeId: 'ask', activationId: 'activation-1', parentEventId: 'event-start', payload: { callId: 'call-1', delta: { kind: 'text', text: 'Hello!' } } });
export const fixtureRunReport = RunReportSchema.parse({ runId: 'run-1', reportId: 'report-1', preparedRunId: 'prepared-1', status: 'completed', createdAt: fixtureTime, startedAt: fixtureTime, endedAt: fixtureTime, outputs: { value: 'Hello!' }, agentStates: { 'agent-instance-1': {} }, budget: { steps: 2, modelCalls: 1, toolCalls: 0, elapsedMs: 10, contextCodePoints: 5 }, calls: [], diagnostics: [], usage: null, lastSeq: 4 });
export const fixtureSnapshot = EvaluationSnapshotSchema.parse({ snapshotId: 'evaluation-snapshot-1', createdAt: fixtureTime, levelId: 'connect-model', levelVersion: '1.0.0', solution: fixtureSolution, program: fixtureProgram, sourceMap: fixtureProgram.sourceMap, bindings: fixtureSolution.bindings, dependencies: fixtureProgram.dependencies, fixedInput: fixtureInput, cases: [{ caseId: 'case-1', slotId: 'slot-1', seed: 'fixed-seed', input: fixtureInput, scenarioConfig: {} }], scenario: { id: 'fixture', version: '1.0.0' }, evaluator: { id: 'fixture', version: '1.0.0' }, rule: { trials: 1, requiredSuccesses: 1 } });
export const fixtureIncompleteEvaluation = EvaluationReportSchema.parse({ evaluationId: 'evaluation-1', snapshot: fixtureSnapshot, slots: [{ slotId: 'slot-1', caseId: 'case-1', input: fixtureInput, seed: 'fixed-seed', attempts: [], acceptedResult: null }], diagnostics: [], createdAt: fixtureTime, updatedAt: fixtureTime, status: 'incomplete', conclusion: null });
export const fixtureDraft = DraftSchema.parse({ storageVersion: '1.0.0', draftId: 'draft-1', levelId: 'connect-model', levelVersion: '1.0.0', solution: { ...fixtureSolution, bindings: [{ bindingId: 'model-main', kind: 'model', endpoint: 'https://', model: '', options: {} }] }, editorState: { view: 'steps', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: {}, autoHistoryEnabled: false }, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: fixtureTime });
export const fixtureCompileRequest = CompileRequestSchema.parse({ protocolVersion: '1.0.0', levelId: 'connect-model', levelVersion: '1.0.0', solution: fixtureDraft.solution });
export const fixtureCompileResponse = CompileResponseSchema.parse({ protocolVersion: '1.0.0', result: { ok: true, solution: fixtureSolution, program: fixtureProgram, sourceMap: fixtureProgram.sourceMap, code: '// Test contract projection only; not an executable implementation.\nconst key = "<API_KEY>";', diagnostics: [] } });
export const fixtureStartRequest = StartRunRequestSchema.parse({ protocolVersion: '1.0.0', requestId: 'request-1', levelId: 'connect-model', levelVersion: '1.0.0', solution: fixtureSolution, bindingRefs: [{ bindingId: 'model-main', generation: 1 }], input: fixtureInput, purpose: 'evaluation' });
export const fixtureSessionResponse = SessionResponseSchema.parse({ protocolVersion: '1.0.0', sessionId: 'session-1', createdAt: fixtureTime, idleExpiresAt: '2026-09-09T00:30:00.000Z', absoluteExpiresAt: '2026-09-09T08:00:00.000Z', activeRuns: [], activeEvaluations: [], credentials: [] });
const fixtureContent = { text: 'Expanded trace fixture' };
export const fixtureContentResponse = ContentResponseSchema.parse({
  protocolVersion: '1.0.0', runId: 'run-1',
  contentRef: { contentId: 'content-1', digest: 'fixture-content-digest', mediaType: 'application/json', byteLength: new TextEncoder().encode(JSON.stringify(fixtureContent)).byteLength },
  content: fixtureContent
});

export const fixtureCapabilityDefinition = CapabilityDefinitionSchema.parse({ id: 'test.identity', version: '1.0.0', kind: 'primitive', title: 'Identity test fixture', description: 'Explicit test-only identity capability.', configSchema: { type: 'object', additionalProperties: false }, inputs: [{ name: 'value', dataType: 'string', required: true, schema: { type: 'string' } }], outputs: [{ name: 'value', dataType: 'string', required: true, schema: { type: 'string' } }], exits: ['next'], requiredModelCapabilities: [], presentation: { fields: [] } });
export const fixtureCapability: CapabilityRegistration = {
  definition: fixtureCapabilityDefinition,
  configValidator: z.strictObject({}), inputValidators: { value: z.string() }, outputValidators: { value: z.string() },
  projectNode(_node, context) { return { code: `const value = ${context.inputExpressions['value']};`, outputExpressions: { value: 'value' } }; },
  execute(_config, inputs) { return { outputs: { value: inputs['value'] ?? null }, exit: 'next', stateChanges: [] }; }
};
export const invalidFixtures = {
  compile: { ...fixtureCompileRequest, solution: { ...fixtureDraft.solution, schemaVersion: '99.0.0' } },
  api: { ...fixtureStartRequest, executionProfile: { evaluator: 'client-selected' } },
  event: { ...fixtureRunEvent, seq: 0 },
  content: { ...fixtureContentResponse, content: { secret: 'test-only-sensitive-value' } },
  capability: { ...fixtureCapabilityDefinition, outputs: [{ name: '', dataType: 'string', required: true, schema: { type: 'string' } }] }
};

/** Synthetic old version for migration-contract testing; not a historical product claim. */
export const syntheticDraftMigration: CopyMigration<Draft> = {
  kind: 'draft', fromVersion: '0.0.0', toVersion: '1.0.0',
  migrate(source: Readonly<JsonObject>) {
    const parsed = DraftSchema.safeParse({ ...structuredClone(source), storageVersion: '1.0.0' });
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, diagnostics: [{ code: 'MIGRATION_FAILED', source: 'configuration', message: 'Synthetic draft cannot migrate', severity: 'error', path: [], retryable: false }] };
  }
};
