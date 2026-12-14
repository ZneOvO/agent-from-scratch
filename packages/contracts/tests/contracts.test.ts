import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  CapabilityDefinitionSchema, checkExecutionVersion, CompileRequestSchema, CompileResponseSchema, ConversationRevisionSchema,
  CredentialFileSchema, DisplayEventSchema, DraftSchema, EvaluationReportSchema, InputRefSchema, JsonObjectSchema, MessageSchema,
  ModelBindingSchema, ModelDeltaSchema, ModelResponseSchema, ProgramSchema, RunEventSchema, RunReportSchema,
  SolutionSpecSchema, StartRunRequestSchema, validateCapabilityRegistration
} from '../src/index';
import {
  fixtureCapability, fixtureCompileRequest, fixtureCompileResponse, fixtureDraft, fixtureIncompleteEvaluation,
  fixtureMessages, fixtureModelResponse, fixtureProgram, fixtureRunEvent, fixtureRunReport, fixtureSolution,
  fixtureStartRequest, fixtureTime, invalidFixtures, syntheticDraftMigration
} from '../fixtures/index';

describe('execution versus recoverable authoring data', () => {
  it('saves an unfinished binding and graph but rejects it at the execution boundary', () => {
    const incomplete = structuredClone(fixtureDraft);
    incomplete.solution.agents[0]!.flow.entryNodeId = '';
    incomplete.solution.agents[0]!.flow.edges = [];
    expect(DraftSchema.parse(incomplete)).toEqual(incomplete);
    expect(SolutionSpecSchema.safeParse(incomplete.solution).success).toBe(false);
    expect(CompileRequestSchema.safeParse(fixtureCompileRequest).success).toBe(true);
    expect(StartRunRequestSchema.safeParse({ ...fixtureStartRequest, solution: incomplete.solution }).success).toBe(false);
  });
  it('rejects unsupported executable versions without silently migrating', () => {
    expect(ProgramSchema.safeParse({ ...fixtureProgram, programVersion: '99.0.0' }).success).toBe(false);
    expect(SolutionSpecSchema.safeParse(invalidFixtures.compile.solution).success).toBe(false);
    expect(checkExecutionVersion('program', '99.0.0')[0]).toMatchObject({ code: 'UNSUPPORTED_VERSION', path: ['programVersion'] });
    expect(checkExecutionVersion('program', '1.0.0')).toEqual([]);
  });
  it('rejects illegal ports and unsupported input forms with paths', () => {
    const port = InputRefSchema.safeParse({ kind: 'output', nodeId: 'ask', port: '' });
    expect(port.success).toBe(false);
    if (!port.success) expect(port.error.issues[0]?.path).toEqual(['port']);
    expect(InputRefSchema.safeParse({ kind: 'javascript', expression: 'globalThis' }).success).toBe(false);
    expect(InputRefSchema.safeParse({ kind: 'input', path: ['__proto__'] }).success).toBe(false);
    expect(InputRefSchema.safeParse({ kind: 'input', path: ['messages', 0, 'content'] }).success).toBe(true);
  });
  it('rejects secret fields in work products, including nested config and draft endpoints', () => {
    const solution = structuredClone(fixtureSolution);
    solution.agents[0]!.flow.nodes[0]!.config = { nested: { apiKey: 'fake-sensitive-value' } };
    const parsed = SolutionSpecSchema.safeParse(solution);
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0]?.message).toContain('SENSITIVE_FIELD');
    expect(SolutionSpecSchema.safeParse({ ...fixtureSolution, credentialRef: 'temporary-ref' }).success).toBe(false);
    const binding = fixtureDraft.solution.bindings[0]!;
    expect(DraftSchema.safeParse({ ...fixtureDraft, solution: { ...fixtureDraft.solution, bindings: [{ ...binding, endpoint: 'https://example.com/?key=fake' }] } }).success).toBe(false);
  });
  it('rejects nonstandard endpoint ports and puts explicit secrets only in credential files', () => {
    const binding = { bindingId: 'model-1', kind: 'model', endpoint: 'https://example.com:8443', model: 'x', options: {} };
    const parsed = ModelBindingSchema.safeParse(binding);
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0]?.message).toContain('ENDPOINT_PORT');
    const connections = [{ bindingId: 'model-1', endpoint: 'https://example.com', model: 'x', options: {}, secret: 'test-only-key' }];
    expect(CredentialFileSchema.safeParse({ configVersion: '1.0.0', connections }).success).toBe(true);
    expect(CredentialFileSchema.safeParse({ configVersion: '1.0.0', connections: [{ ...connections[0], endpoint: 'http://example.com' }] }).success).toBe(false);
  });
  it('migrates a deterministic copy and preserves the source on success and failure', () => {
    const source = JsonObjectSchema.parse({ ...fixtureDraft, storageVersion: '0.0.0' });
    const before = structuredClone(source);
    const first = syntheticDraftMigration.migrate(source);
    expect(first).toEqual(syntheticDraftMigration.migrate(source));
    expect(first.ok).toBe(true);
    expect(source).toEqual(before);
    expect(syntheticDraftMigration.migrate({ storageVersion: '0.0.0' }).ok).toBe(false);
    expect(source).toEqual(before);
  });
});

describe('wire identity and completion evidence', () => {
  it('preserves message role, order, IDs and tool_call_id across JSON round trips', () => {
    const restored = z.array(MessageSchema).parse(JSON.parse(JSON.stringify(fixtureMessages)));
    expect(restored).toEqual(fixtureMessages);
    expect(restored.map(message => message.role)).toEqual(['system', 'user', 'assistant', 'tool']);
  });
  it('keeps conversation revision and activation identity separate from solution versions', () => {
    const revision = ConversationRevisionSchema.parse({ revisionId: 'revision-2', draftId: 'draft-1', generation: 2, teachingRound: 4, system: 'JSON only', history: fixtureMessages, currentInput: 'Update', sourceRunIds: ['run-1'], createdAt: fixtureTime });
    expect(ConversationRevisionSchema.parse(JSON.parse(JSON.stringify(revision)))).toEqual(revision);
    expect(RunEventSchema.parse(JSON.parse(JSON.stringify(fixtureRunEvent)))).toEqual(fixtureRunEvent);
    expect(fixtureRunEvent.activationId).not.toBe(fixtureRunEvent.agentSpecId);
  });
  it('does not allow a streaming fragment to claim service completion', () => {
    expect(ModelResponseSchema.safeParse({ ...fixtureModelResponse, finishReason: null }).success).toBe(false);
    expect(ModelResponseSchema.safeParse({ ...fixtureModelResponse, completion: 'incomplete', finishReason: null }).success).toBe(true);
    expect(ModelResponseSchema.safeParse({ ...fixtureModelResponse, finishReason: 'length' }).success).toBe(true);
    expect(ModelDeltaSchema.parse({ kind: 'tool_call', index: 0, arguments: '{"url":' })).toEqual({ kind: 'tool_call', index: 0, arguments: '{"url":' });
    expect(fixtureModelResponse.usage).toBeNull();
  });
  it('preserves an unknown display event while refusing to execute it as a known event', () => {
    const unknown = { ...fixtureRunEvent, schemaVersion: '9.0.0', type: 'future.observation', payload: { observed: 'raw text' } };
    expect(DisplayEventSchema.parse(unknown)).toEqual(unknown);
    expect(RunEventSchema.safeParse(unknown).success).toBe(false);
    expect(RunEventSchema.safeParse(invalidFixtures.event).success).toBe(false);
  });
  it('distinguishes an active run from a finalized report and incomplete evaluations from grades', () => {
    expect(RunReportSchema.safeParse({ ...fixtureRunReport, status: 'running' }).success).toBe(false);
    expect(EvaluationReportSchema.safeParse({ ...fixtureIncompleteEvaluation, status: 'completed', conclusion: 'passed' }).success).toBe(false);
    expect(EvaluationReportSchema.safeParse({ ...fixtureIncompleteEvaluation, conclusion: 'passed' }).success).toBe(false);
  });
});

describe('registration and API fixtures', () => {
  it('requires actual validators, executor and projection for registered primitives', () => {
    expect(validateCapabilityRegistration(fixtureCapability)).toEqual([]);
    const { execute: _execute, ...missingExecutor } = fixtureCapability;
    expect(validateCapabilityRegistration(missingExecutor).map(item => item.code)).toContain('MISSING_EXECUTOR');
    expect(validateCapabilityRegistration({ ...fixtureCapability, inputValidators: {} }).map(item => item.code)).toContain('MISSING_PORT_VALIDATOR');
    expect(CapabilityDefinitionSchema.safeParse(invalidFixtures.capability).success).toBe(false);
  });
  it('round-trips compile responses and rejects client-supplied execution profiles/programs', () => {
    expect(CompileResponseSchema.parse(JSON.parse(JSON.stringify(fixtureCompileResponse)))).toEqual(fixtureCompileResponse);
    expect(StartRunRequestSchema.safeParse(invalidFixtures.api).success).toBe(false);
    expect(StartRunRequestSchema.safeParse({ ...fixtureStartRequest, program: fixtureProgram, origin: 'real' }).success).toBe(false);
    expect(StartRunRequestSchema.parse(JSON.parse(JSON.stringify(fixtureStartRequest)))).toEqual(fixtureStartRequest);
  });
});
