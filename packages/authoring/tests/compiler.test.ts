import { describe, expect, it } from 'vitest';
import { DraftSolutionSchema, ProgramSchema } from '@agent-learning/contracts';
import type { CapabilityRegistration, CapabilityRegistry, FlowSpec } from '@agent-learning/contracts';
import { builtinRegistrations, createCapabilityRegistry, StaticCapabilityRegistry } from '../../capabilities/src';
import { compile, compileForExecution, expandFlow, renderCode, resolveFixedPath, validate } from '../src';
import type { ExecutionCompileOptions } from '../src';
import { callToolsFixture, chain, compositeFixture, composeMessagesFixture, connectModelFixture, fixtureInput, fixtureRules, nestedLoopFixture, node, solution, toolLoopFixture } from '../fixtures';

const registry = createCapabilityRegistry();
const rules = fixtureRules(true);
const compileFixture = (fixture = connectModelFixture()) => compile(fixture, rules, registry);
const codes = (fixture: unknown) => validate(fixture, rules, registry).map(issue => issue.code);

describe('deterministic authoring pipeline', () => {
  it('requires complete trusted context for the execution entry point', () => {
    const spec = connectModelFixture();
    expect(compileForExecution(spec, rules, registry, {} as ExecutionCompileOptions).diagnostics.map(issue => issue.code)).toContain('EXECUTION_COMPILE_CONTEXT');
    const result = compileForExecution(spec, rules, registry, { baseline: spec, fixedInput: fixtureInput, bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'unknown', toolCalls: 'unknown', jsonOutput: 'unknown' }, diagnostics: [] }] });
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  });
  it.each([connectModelFixture, composeMessagesFixture, callToolsFixture, compositeFixture, toolLoopFixture, nestedLoopFixture])('compiles supported skeleton %s into an immutable Program and source map', factory => {
    const spec = factory();
    const result = compileFixture(spec);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;
    expect(ProgramSchema.safeParse(result.program).success).toBe(true);
    expect(Object.isFrozen(result.program.agents[0]!.flow.nodes[0]!.config)).toBe(true);
    expect(compileFixture(spec)).toEqual(result);
    expect(renderCode(result.program, registry)).toEqual({ ok: true, value: { code: result.code, sourceMap: result.sourceMap } });
    expect(result.sourceMap.entries.every(entry => entry.code && entry.code.startLine <= entry.code.endLine)).toBe(true);
    expect(result.code).toContain('<credential supplied by the session>');
    expect(result.code).not.toContain('fetch(');
    expect(result.code).toContain('runtime.start(');
  });
  it('allows saving disconnected or empty drafts while refusing to compile them', () => {
    const missing = connectModelFixture();
    missing.agents[0]!.flow.edges = [];
    expect(DraftSolutionSchema.safeParse(missing).success).toBe(true);
    expect(codes(missing)).toContain('EXIT_COVERAGE');
    missing.agents[0]!.flow.entryNodeId = '';
    expect(DraftSolutionSchema.safeParse(missing).success).toBe(true);
    expect(codes(missing)).toContain('FLOW_ENTRY');
  });
  it('reports unknown versions, missing registrations and missing code projections', () => {
    const spec = connectModelFixture();
    spec.agents[0]!.flow.nodes[1]!.version = '9.0.0';
    expect(codes(spec)).toContain('UNREGISTERED_CAPABILITY');
    const broken = registry.getRegistration('llm.call', '1.0.0')!;
    const badRegistration = { ...broken, projectNode: undefined } as unknown as CapabilityRegistration;
    const bad: CapabilityRegistry = { ...registry, getDefinition: registry.getDefinition.bind(registry), listDefinitions: registry.listDefinitions.bind(registry), getRegistration: (id, version) => id === 'llm.call' ? badRegistration : registry.getRegistration(id, version) };
    expect(compile(connectModelFixture(), rules, bad).diagnostics.map(issue => issue.code)).toContain('MISSING_PROJECTION');
    expect(() => new StaticCapabilityRegistry([badRegistration])).toThrow('MISSING_PROJECTION');
  });
  it('checks all incoming paths rather than accepting a result from one branch', () => {
    const flow: FlowSpec = { entryNodeId: 'branch', nodes: [node('branch', 'branch', { predicate: { kind: 'countCompare', input: 'value', operator: 'eq', value: 1 } }, { value: { kind: 'constant', value: 1 } }), node('write', 'state.write', { key: 'value', operation: 'set' }, { value: { kind: 'constant', value: 'branch-only' } }), node('finish', 'finish', {}, { value: { kind: 'output', nodeId: 'write', port: 'value' } })], edges: [{ from: 'branch', exit: 'true', to: 'write' }, { from: 'branch', exit: 'false', to: 'finish' }, { from: 'write', exit: 'next', to: 'finish' }] };
    expect(codes(solution(flow))).toContain('INPUT_NOT_AVAILABLE');
    flow.nodes[2]!.inputs.value = { kind: 'state', key: 'value' };
    expect(codes(solution(flow))).toContain('STATE_NOT_AVAILABLE');
  });
  it('rejects previous-iteration output defaults while preserving explicit state accumulation', () => {
    const spec = toolLoopFixture();
    const valid = compileFixture(spec);
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;
    expect(valid.program.loopRegions).toEqual([expect.objectContaining({ headerNodeId: 'empty', parentRegionId: null, backEdges: [{ from: 'write', exit: 'next', to: 'empty' }] })]);
    expect(valid.program.loopRegions[0]!.nodeIds).not.toContain('init');
    // 工具结果是这一圈后面才有的。
    spec.agents[0]!.flow.nodes.find(item => item.id === 'said')!.inputs.content = { kind: 'output', nodeId: 'execute', port: 'results' };
    expect(codes(spec)).toContain('INPUT_NOT_AVAILABLE');
  });
  it('describes properly nested loop regions and rejects multi-entry irreducible cycles', () => {
    const nested = compileFixture(nestedLoopFixture());
    expect(nested.ok).toBe(true);
    if (!nested.ok) return;
    const outer = nested.program.loopRegions.find(region => region.headerNodeId === 'outer')!;
    const inner = nested.program.loopRegions.find(region => region.headerNodeId === 'inner')!;
    expect(inner.parentRegionId).toBe(outer.regionId);
    expect(inner.nodeIds.every(id => outer.nodeIds.includes(id))).toBe(true);
    const branchNode = (id: string) => node(id, 'branch', { predicate: { kind: 'countCompare', input: 'value', operator: 'eq', value: 1 } }, { value: { kind: 'constant', value: 1 } });
    const irreducible = solution({ entryNodeId: 'entry', nodes: [branchNode('entry'), branchNode('a'), branchNode('b'), node('finish', 'finish')], edges: [{ from: 'entry', exit: 'true', to: 'a' }, { from: 'entry', exit: 'false', to: 'b' }, { from: 'a', exit: 'true', to: 'b' }, { from: 'a', exit: 'false', to: 'finish' }, { from: 'b', exit: 'true', to: 'a' }, { from: 'b', exit: 'false', to: 'finish' }] });
    expect(codes(irreducible)).toContain('IRREDUCIBLE_LOOP');
  });
  it('validates ports, constant types, required mode inputs and public binding limits', () => {
    const spec = connectModelFixture();
    spec.agents[0]!.flow.nodes[0]!.inputs.currentInput = { kind: 'constant', value: 7 };
    expect(codes(spec)).toContain('INPUT_TYPE');
    delete spec.agents[0]!.flow.nodes[0]!.inputs.currentInput;
    expect(codes(spec)).toContain('MISSING_INPUT');
    const binding = connectModelFixture();
    binding.bindings = [];
    expect(codes(binding)).toContain('MODEL_BINDING');
    const limit = connectModelFixture();
    limit.agents[0]!.flow.nodes[1]!.config.maxOutputTokens = 1_000_000;
    expect(codes(limit)).toContain('OUTPUT_TOKEN_LIMIT');
    // 没试过的型号照样能编译，确定不支持的才拦。
    const described = (toolCalls: 'unknown' | 'unsupported') => compile(callToolsFixture(), rules, registry, { bindingDescriptions: [{ bindingId: 'model', capabilities: { toolCalls, streaming: 'unknown', jsonOutput: 'unknown' }, diagnostics: [] }] }).diagnostics.map(issue => issue.code);
    expect(described('unsupported')).toContain('MODEL_CAPABILITY_UNSUPPORTED'); expect(described('unknown')).not.toContain('MODEL_CAPABILITY_UNSUPPORTED');
  });
  it('expands a composite into namespaced primitives and maps user slots and code lines', () => {
    const result = compileFixture(compositeFixture());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.agents[0]!.flow.nodes.map(item => item.id)).toEqual(['conversation/messages', 'conversation/call', 'finish']);
    expect(result.sourceMap.entries).toEqual(expect.arrayContaining([expect.objectContaining({ userNodeId: 'conversation', nodeId: 'conversation/call', configPath: ['bindingId'], slotId: 'conversation/config/bindingId' })]));
    const mapped = result.sourceMap.entries.find(entry => entry.nodeId === 'conversation/call')!;
    expect(result.code.split('\n').slice(mapped.code!.startLine - 1, mapped.code!.endLine).join('\n')).toContain('llm.call');
    expect(result.program.dependencies.some(dependency => dependency.id === 'conversation.call' && typeof dependency.content === 'object')).toBe(true);
  });
  it('fails recursive composites and does not silently change editable fields', () => {
    const recursive = builtinRegistrations().find(item => item.definition.id === 'conversation.call')!;
    recursive.expand = config => ({ flow: chain([node('again', 'conversation.call', config)]), inputTargets: {}, outputSources: {}, exitSources: {} });
    const custom = new StaticCapabilityRegistry([...builtinRegistrations().filter(item => item.definition.id !== 'conversation.call'), recursive]);
    const spec = compositeFixture();
    spec.agents[0]!.flow.nodes[0]!.inputs = {};
    expect(expandFlow(spec.agents[0]!.flow, 'main', custom).diagnostics.map(issue => issue.code)).toContain('COMPOSITE_EXPANSION');
    const baseline = connectModelFixture();
    const edited = structuredClone(baseline);
    edited.agents[0]!.flow.nodes[1]!.config.maxOutputTokens = 100;
    const locked = { ...rules, editableSlots: [] };
    expect(compile(edited, locked, registry, { baseline }).diagnostics.map(issue => issue.code)).toContain('FIELD_NOT_EDITABLE');
  });
  it('rejects secret fields and resolves only own data properties', () => {
    const spec = connectModelFixture();
    spec.agents[0]!.flow.nodes[1]!.config.apiKey = 'must-not-project';
    const result = compileFixture(spec);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain('must-not-project');
    expect(resolveFixedPath({ task: { items: ['zero'] } }, ['task', 'items', 0])).toBe('zero');
    expect(resolveFixedPath({}, ['constructor'])).toBeUndefined();
    expect(resolveFixedPath({}, ['missing'])).toBeUndefined();
    const missingInput = connectModelFixture();
    missingInput.agents[0]!.flow.nodes[0]!.inputs.currentInput = { kind: 'input', path: ['task', 'missing'] };
    expect(compile(missingInput, rules, registry, { fixedInput: fixtureInput }).diagnostics.map(issue => issue.code)).toContain('FIXED_INPUT_PATH');
  });
});
