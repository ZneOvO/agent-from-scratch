import { BuildRulesSchema, DELEGATE_TOOL, delegateDescription, FixedInputSchema, ProgramSchema, rosterKeyProblems, SolutionSpecSchema, TOOL_USE_DELEGATE_VERSION, TOOL_USE_PERMISSION_VERSION, ToolDeclarationSchema, validateCapabilityRegistration, VERSIONS } from '@agent-learning/contracts';
import type { BindingDescription, BuildRules, CapabilityRegistry, CompileResult, DependencySnapshot, Diagnostic, FixedInput, FlowSpec, InputRef, JsonObject, JsonValue, NodeSpec, Program, SolutionSpec } from '@agent-learning/contracts';
import { BranchConfig, ConversationConfig, LoopToolsConfig, MessagesConfig, ModelConfig, StateConfig, stableJson } from '../../capabilities/src/schema';
import { PermissionToolsConfig } from '../../capabilities/src/permissions';
import { DelegateToolsConfig } from '../../capabilities/src/subagents';
import { isDataOnlyKind } from '../../capabilities/src/teaching';
import { arrangeDataComponents } from './arrange';
import { checkGroupWires, detachedGroupNodes, findCompactionGroup, groupIssue } from './component-group';
import { expandFlow } from './expand';
import { analyzeFlow, diagnostic } from './graph';
import { renderCode } from './projection';

export interface CompileOptions {
  dependencies?: DependencySnapshot[];
  bindingDescriptions?: BindingDescription[];
  fixedInput?: FixedInput;
  /** Supply the trusted starter to enforce immutable fields as well as the public allowlist. */
  baseline?: SolutionSpec;
}
export type ExecutionCompileOptions = CompileOptions & Required<Pick<CompileOptions, 'baseline' | 'bindingDescriptions' | 'fixedInput'>>;

/** Runtime preparation uses the complete trusted context, unlike an editing-only compile request. */
export function compileForExecution(solution: unknown, rules: BuildRules, registry: CapabilityRegistry, options: ExecutionCompileOptions): CompileResult {
  if (!options?.baseline || !options.bindingDescriptions || !options.fixedInput) return { ok: false, diagnostics: [diagnostic('EXECUTION_COMPILE_CONTEXT', [], 'Execution compilation requires the trusted starter, fixed input and binding capability descriptions')] };
  return compile(solution, rules, registry, options);
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); for (const child of Object.values(value)) deepFreeze(child); }
  return value;
}

export function compile(solutionInput: unknown, rawRules: BuildRules, registry: CapabilityRegistry, options: CompileOptions = {}): CompileResult {
  const diagnostics: Diagnostic[] = [];
  const solutionParse = SolutionSpecSchema.safeParse(solutionInput);
  if (!solutionParse.success) return { ok: false, diagnostics: solutionParse.error.issues.map(issue => diagnostic('SOLUTION_SCHEMA', issue.path.map(part => typeof part === 'number' ? part : String(part)), issue.message)) };
  if (stableJson(solutionInput) !== stableJson(solutionParse.data)) {
    const changes: (string | number)[][] = [];
    const locate = (before: unknown, after: unknown, path: (string | number)[]) => {
      if (stableJson(before) === stableJson(after)) return;
      if (before && after && typeof before === 'object' && typeof after === 'object') {
        for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) locate(Reflect.get(before, key), Reflect.get(after, key), [...path, Array.isArray(before) ? Number(key) : key]);
      } else changes.push(path);
    };
    locate(solutionInput, solutionParse.data, []);
    return { ok: false, diagnostics: changes.map(path => diagnostic('SCHEMA_DATA_CHANGED', path, 'This value cannot be preserved by the versioned schema; reserved data keys are not accepted')) };
  }
  const rulesParse = BuildRulesSchema.safeParse(rawRules);
  if (!rulesParse.success) return { ok: false, diagnostics: rulesParse.error.issues.map(issue => diagnostic('BUILD_RULES', ['rules', ...issue.path.map(String)], issue.message)) };
  const solution = solutionParse.data;
  const rules = rulesParse.data;
  if (options.fixedInput) {
    const fixed = FixedInputSchema.safeParse(options.fixedInput);
    if (!fixed.success) return { ok: false, diagnostics: fixed.error.issues.map(issue => diagnostic('FIXED_INPUT', ['fixedInput', ...issue.path.map(String)], issue.message)) };
  }
  const agent = solution.agents[0]!;
  // 和主流程不相连的压缩组件群没接好时，主流程照常能运行：它的问题单独收着，记成提醒。
  let detached = new Set<string>();
  const warnings: Diagnostic[] = [];
  const warn = (code: string, nodeId: string, path: string[], message: string) => { warnings.push({ ...groupIssue(code, ['agents', agent.id, 'flow', 'nodes', nodeId, ...path], message), nodeId, agentSpecId: agent.id }); };
  const fail = (code: string, nodeId: string, path: string[], message: string) => { if (detached.has(nodeId)) warn(code, nodeId, path, message); else diagnostics.push({ ...diagnostic(code, ['agents', agent.id, 'flow', 'nodes', nodeId, ...path], message), nodeId, agentSpecId: agent.id }); };
  const checkRegistration = (node: NodeSpec, user: boolean) => {
    const registration = registry.getRegistration(node.kind, node.version);
    if (!registration) { fail('UNREGISTERED_CAPABILITY', node.id, ['kind'], `Capability ${node.kind}@${node.version} is not registered`); return; }
    if (user && !rules.availableCapabilities.some(ref => ref.id === node.kind && ref.version === node.version)) fail('CAPABILITY_NOT_ALLOWED', node.id, ['kind'], 'Capability version is not available under these build rules');
    for (const issue of validateCapabilityRegistration(registration)) fail(issue.code, node.id, issue.path.map(String), issue.message);
    const parsed = registration.configValidator.safeParse(node.config);
    if (!parsed.success) for (const issue of parsed.error.issues) fail('NODE_CONFIG', node.id, ['config', ...issue.path.map(String)], issue.message);
    for (const name of Object.keys(node.inputs)) if (!registration.definition.inputs.some(port => port.name === name)) fail('UNKNOWN_INPUT_PORT', node.id, ['inputs', name], 'Input port is not declared');
  };
  for (const node of agent.flow.nodes) checkRegistration(node, true);
  for (const binding of solution.bindings) {
    if (!rules.allowedBindingKinds.includes(binding.kind)) diagnostics.push(diagnostic('BINDING_KIND_NOT_ALLOWED', ['bindings', binding.bindingId], 'Binding kind is not allowed'));
    if (binding.kind === 'tool' && !rules.allowedTools.some(tool => tool.id === binding.tool && tool.version === binding.version)) diagnostics.push(diagnostic('TOOL_NOT_ALLOWED', ['bindings', binding.bindingId], 'Tool version is not allowed'));
  }
  if (options.baseline) validateEditable(solution, options.baseline, rules, diagnostics);
  if (diagnostics.length) return { ok: false, diagnostics };
  const unarranged = expandFlow(agent.flow, agent.id, registry), expanded = arrange(unarranged);
  diagnostics.push(...expanded.diagnostics);
  const flow = withHelperList(expanded.flow);
  const nodes = new Map(flow.nodes.map(node => [node.id, node]));
  detached = detachedGroupNodes(flow);
  if (nodes.size !== flow.nodes.length) fail('DUPLICATE_NODE', flow.entryNodeId || 'entry', [], 'Node IDs must be unique, including composite namespaces');
  if (!nodes.has(flow.entryNodeId)) fail('FLOW_ENTRY', flow.entryNodeId || 'entry', [], 'Flow requires one existing entry node');
  for (const edge of flow.edges) {
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) fail('EDGE_NODE', edge.from, ['edges'], 'Control edge references an unknown node');
    const source = nodes.get(edge.from);
    if (source && !registry.getDefinition(source.kind, source.version)?.exits.includes(edge.exit)) fail('UNKNOWN_EXIT', edge.from, ['edges', edge.exit], 'Control edge uses an undeclared exit');
  }
  for (const node of flow.nodes) {
    checkRegistration(node, false);
    const registration = registry.getRegistration(node.kind, node.version);
    if (!registration) continue;
    if (registration.definition.kind !== 'primitive') { fail('UNEXPANDED_COMPOSITE', node.id, [], 'Program requires fully expanded primitives'); continue; }
    for (const exit of registration.definition.exits) {
      const edges = flow.edges.filter(edge => edge.from === node.id && edge.exit === exit);
      const mappedContinuation = node.kind === 'finish' && exit === 'done' && edges.length === 1 && expanded.finishContinuations.has(edges[0]!);
      const terminal = node.kind === 'finish' && exit === 'done' && !mappedContinuation;
      // 单独的压缩那一串到“换上摘要”为止，它后面不用接；接进主流程以后就要接。
      if (node.kind === 'context.update' && detached.has(node.id) && !edges.length) continue;
      if (edges.length !== (terminal ? 0 : 1)) fail('EXIT_COVERAGE', node.id, ['edges', exit], terminal ? 'Finish must have no outgoing control edge' : 'Every declared exit requires exactly one control edge');
    }
    const config = registration.configValidator.safeParse(node.config);
    if (!config.success) continue;
    const required = new Set(registration.definition.inputs.filter(port => port.required).map(port => port.name));
    if (node.kind === 'messages.build' && node.version !== '2.0.0') required.add(MessagesConfig.parse(node.config).mode === 'provided' ? 'messages' : 'currentInput');
    if (node.kind === 'state.write' && StateConfig.parse(node.config).operation !== 'delete') required.add('value');
    for (const port of required) if (!node.inputs[port]) fail('MISSING_INPUT', node.id, ['inputs', port], 'Required input is not connected');
    for (const [name, ref] of Object.entries(node.inputs)) {
      const validator = registration.inputValidators[name];
      if (ref.kind === 'constant' && validator && !validator.safeParse(ref.value).success) fail('INPUT_TYPE', node.id, ['inputs', name], 'Constant does not match the input port schema');
      if (ref.kind === 'input' && options.fixedInput) {
        const value = resolveFixedPath(JSON.parse(stableJson(options.fixedInput)) as JsonObject, ref.path);
        if (value === undefined) fail('FIXED_INPUT_PATH', node.id, ['inputs', name], 'The referenced path is absent from the fixed task input');
        else if (validator && !validator.safeParse(value).success) fail('INPUT_TYPE', node.id, ['inputs', name], 'Fixed task input does not match the input port schema');
      }
      if (ref.kind === 'output') {
        const producer = nodes.get(ref.nodeId);
        const output = producer && registry.getDefinition(producer.kind, producer.version)?.outputs.find(port => port.name === ref.port);
        const input = registration.definition.inputs.find(port => port.name === name);
        if (!output) fail('OUTPUT_REFERENCE', node.id, ['inputs', name], 'Output reference must name an existing node and output port');
        else if (!output.required) fail('OUTPUT_NOT_GUARANTEED', node.id, ['inputs', name], 'The producer declares this output optional, so its value is not guaranteed on every exit');
        else if (input && input.dataType !== 'json' && !(input.accepts ?? [input.dataType]).includes(output.dataType)) fail('INPUT_TYPE', node.id, ['inputs', name], `Cannot connect ${output.dataType} output to ${input.dataType} input`);
      }
    }
    validateNodeBindings(node, solution, rules, options, fail);
    // 第十关：给帮手的工具只能从她自己有的里挑（派活和记东西的工具，帮手卡自己就存不了）。
    const delegating = isDelegating(node) ? DelegateToolsConfig.parse(node.config) : null;
    if (delegating) for (const problem of rosterKeyProblems(delegating, delegating.bindings.map(binding => binding.name).filter(name => name !== DELEGATE_TOOL))) fail('HELPER_KEYS', node.id, ['config', 'helpers'], problem.message);
  }
  // 排之前查：一份“划分历史”用到两处会各做一份，看的是学习者接的线。
  checkGroupWires(unarranged.flow, fail);
  const located = () => locateDiagnostics([...diagnostics, ...warnings], expanded.sourceMap);
  if (diagnostics.length) return { ok: false, diagnostics: located() };
  const within = (ids: ReadonlySet<string>): FlowSpec => ({ entryNodeId: flow.entryNodeId, nodes: flow.nodes.filter(node => ids.has(node.id)), edges: flow.edges.filter(edge => ids.has(edge.from) && ids.has(edge.to)) });
  const mainIds = new Set(flow.nodes.map(node => node.id).filter(id => !detached.has(id)));
  const analysis = analyzeFlow(detached.size ? within(mainIds) : flow, agent.id, fail);
  if (diagnostics.length) return { ok: false, diagnostics: located() };
  // 单个组件已经有问题时，不再往下报接线的问题。
  const compaction = warnings.length ? undefined : findCompactionGroup(flow, agent.id, warn);
  const included = new Set([...mainIds, ...compaction?.group.nodeIds ?? []]);
  const unexplained = compaction || !warnings.length ? [...detached].filter(id => !included.has(id)) : [];
  for (const id of unexplained) warn('UNREACHABLE_NODE', id, [], 'Node is not part of the compaction group');
  if (compaction) {
    analysis.loopRegions.push(...compaction.analysis.loopRegions.filter(region => !analysis.loopRegions.some(item => item.regionId === region.regionId)));
    analysis.inputAvailability.push(...compaction.analysis.inputAvailability.filter(item => detached.has(item.nodeId)));
  }
  const omitted = included.size < flow.nodes.length;
  // 下面查的是组件的定义对不对，哪个组件都不能放过。
  detached = new Set();
  const used = [...agent.flow.nodes, ...flow.nodes];
  const dependencies: DependencySnapshot[] = structuredClone(options.dependencies ?? []);
  for (const node of used) {
    const definition = registry.getDefinition(node.kind, node.version)!;
    const content = JSON.parse(stableJson(definition)) as JsonValue;
    const existing = dependencies.find(dependency => dependency.kind === 'capability' && dependency.id === node.kind && dependency.version === node.version);
    if (existing) {
      if (stableJson(existing.content) !== stableJson(content)) fail('DEPENDENCY_MISMATCH', node.id, [], 'Supplied capability dependency content does not match the registered version');
      continue;
    }
    // A full canonical content identity is collision-free and needs no browser crypto or async compilation.
    dependencies.push({ kind: 'capability', id: node.kind, version: node.version, digest: `canonical-json:${stableJson(content)}`, content });
  }
  if (diagnostics.length) return { ok: false, diagnostics };
  for (const binding of solution.bindings) if (binding.kind === 'tool') dependencies.push({ kind: 'tool', id: binding.tool, version: binding.version, digest: `canonical-json:${stableJson(binding)}`, content: JSON.parse(stableJson(binding)) as JsonValue });
  const program: Program = { programVersion: VERSIONS.program, solutionSchemaVersion: VERSIONS.solutionSchema, agents: [{ ...agent, flow: omitted ? within(included) : flow }], entryAgentId: solution.entryAgentId, bindings: structuredClone(solution.bindings), dependencies, sourceMap: omitted ? { entries: expanded.sourceMap.entries.filter(entry => included.has(entry.nodeId)) } : expanded.sourceMap, ...analysis, ...(compaction ? { groups: [compaction.group] } : {}) };
  const projection = renderCode(program, registry);
  if (!projection.ok) return { ok: false, diagnostics: projection.diagnostics };
  program.sourceMap = projection.value.sourceMap;
  const checked = ProgramSchema.safeParse(program);
  if (!checked.success) return { ok: false, diagnostics: checked.error.issues.map(issue => diagnostic('PROGRAM_SCHEMA', issue.path.map(String), issue.message)) };
  return deepFreeze({ ok: true, solution, program, sourceMap: program.sourceMap, code: projection.value.code, diagnostics: located() });
}

/**
 * 会话关里学习者自己拿组件：这几种拿出来还一根线都没接的，当没放。拿去编译、交给下一关以前先拿掉它们，草稿里还留着。
 * 接了一根就不算闲着，编译照样报哪里没接。
 */
export function withoutSpares(solution: SolutionSpec, kinds: readonly string[]): SolutionSpec {
  if (!kinds.length) return solution;
  const agents = solution.agents.map(agent => {
    const { flow } = agent, wired = new Set([flow.entryNodeId, ...flow.edges.flatMap(edge => [edge.from, edge.to])]);
    for (const node of flow.nodes) for (const ref of Object.values(node.inputs)) if (ref.kind === 'output') { wired.add(node.id); wired.add(ref.nodeId); }
    const nodes = flow.nodes.filter(node => wired.has(node.id) || !kinds.includes(node.kind));
    return nodes.length === flow.nodes.length ? agent : { ...agent, flow: { ...flow, nodes } };
  });
  return agents.every((agent, index) => agent === solution.agents[index]) ? solution : { ...solution, agents };
}

/**
 * 排数据组件：方案里没接执行线的只给数据组件，插到要用它的做事组件前面，用到两处就各做一份，没人用的不跑。
 * 展开组合组件以后、分析流程以前做。副本在来源表里指回原组件；原来的执行线换了指向，也还认得是不是组合组件的“结束后接着”。
 */
function arrange(expanded: ReturnType<typeof expandFlow>): ReturnType<typeof expandFlow> {
  const arranged = arrangeDataComponents(expanded.flow, node => isDataOnlyKind(node.kind));
  if (arranged.diagnostics.length) return { ...expanded, diagnostics: [...expanded.diagnostics, ...arranged.diagnostics] };
  if (arranged.flow === expanded.flow) return expanded;
  const finishContinuations = new Set(expanded.flow.edges.flatMap((edge, index) => expanded.finishContinuations.has(edge) ? [arranged.flow.edges[index]!] : []));
  // 原组件的来源也留着：排之前查出的问题还写着原编号。
  const entries = [...expanded.sourceMap.entries];
  for (const [copy, original] of Object.entries(arranged.copies)) if (copy !== original) entries.push(...expanded.sourceMap.entries.filter(entry => entry.nodeId === original).map(entry => ({ ...entry, nodeId: copy })));
  return { ...expanded, flow: arranged.flow, sourceMap: { entries }, finishContinuations };
}

function locateDiagnostics(diagnostics: Diagnostic[], sourceMap: Program['sourceMap']): Diagnostic[] {
  return diagnostics.map(issue => {
    const location = sourceMap.entries.find(entry => entry.nodeId === issue.nodeId && !entry.slotId);
    return location ? { ...issue, nodeId: location.userNodeId } : issue;
  });
}

const isDelegating = (node: Pick<NodeSpec, 'kind' | 'version'>) => node.kind === 'tools.execute' && node.version === TOOL_USE_DELEGATE_VERSION;
/**
 * 第十关：把有哪些帮手接在“派发子代理”的说明后面，她在工具定义里就看得到能派谁。
 * 只换编译结果里的那份，方案里存的还是学习者写的用途。线一根不动：后面按线认“结束”接着去哪。
 */
function withHelperList(flow: FlowSpec): FlowSpec {
  const config = flow.nodes.filter(isDelegating).map(node => DelegateToolsConfig.safeParse(node.config)).find(parsed => parsed.success && parsed.data.helpers.length)?.data;
  if (!config) return flow;
  const isDelegate = (tool: JsonValue) => ToolDeclarationSchema.safeParse(tool).data?.function.name === DELEGATE_TOOL;
  return { ...flow, nodes: flow.nodes.map(node => {
    const tools = node.config.tools;
    if (!Array.isArray(tools) || !tools.some(isDelegate)) return node;
    return { ...node, config: { ...node.config, tools: tools.map(tool => {
      if (!isDelegate(tool)) return tool;
      const declaration = ToolDeclarationSchema.parse(tool);
      return { ...declaration, function: { ...declaration.function, description: delegateDescription(declaration.function.description, config.helpers) } } as unknown as JsonValue;
    }) } };
  }) };
}

function validateNodeBindings(node: NodeSpec, solution: SolutionSpec, rules: BuildRules, options: CompileOptions, fail: (code: string, nodeId: string, path: string[], message: string) => void): void {
  if (node.kind === 'llm.call') {
    const config = ModelConfig.parse(node.config);
    const binding = solution.bindings.find(item => item.bindingId === config.bindingId);
    if (binding?.kind !== 'model') fail('MODEL_BINDING', node.id, ['config', 'bindingId'], 'A configured model binding is required');
    if (config.maxOutputTokens > rules.limits.maxOutputTokens) fail('OUTPUT_TOKEN_LIMIT', node.id, ['config', 'maxOutputTokens'], 'Requested output exceeds the published limit');
    const needed = new Set([...config.requiredCapabilities, ...(config.tools.length ? ['toolCalls' as const] : [])]);
    if (config.tools.length && !config.requiredCapabilities.includes('toolCalls')) fail('MODEL_CAPABILITY_REQUIREMENT', node.id, ['config', 'requiredCapabilities'], 'Tool declarations require an explicit toolCalls capability requirement');
    const description = options.bindingDescriptions?.find(item => item.bindingId === config.bindingId);
    if (options.bindingDescriptions && !description) fail('BINDING_DESCRIPTION', node.id, ['config', 'bindingId'], 'No trusted capability description is supplied for this binding');
    for (const capability of needed) if (description?.capabilities[capability] === 'unsupported') fail('MODEL_CAPABILITY_UNSUPPORTED', node.id, ['config', 'bindingId'], `Binding does not support ${capability}`);
  } else if (node.kind === 'tools.execute') {
    const config = (isDelegating(node) ? DelegateToolsConfig : node.version === TOOL_USE_PERMISSION_VERSION ? PermissionToolsConfig : LoopToolsConfig).parse(node.config);
    for (const item of config.bindings) {
      const binding = solution.bindings.find(candidate => candidate.bindingId === item.bindingId);
      if (binding?.kind !== 'tool' || binding.tool !== item.name) fail('TOOL_BINDING', node.id, ['config', 'bindings'], 'Each tool name requires its matching fixed binding');
    }
  } else if (node.kind === 'branch') {
    const { predicate } = BranchConfig.parse(node.config);
    const ref = node.inputs.value;
    if (ref?.kind === 'constant') {
      const value = ref.value;
      if (predicate.kind === 'countCompare' && typeof value !== 'number' && !Array.isArray(value)) fail('PREDICATE_TYPE', node.id, ['inputs', 'value'], 'Count comparison requires a number or array');
    }
  }
}

function validateEditable(solution: SolutionSpec, baseline: SolutionSpec, rules: BuildRules, diagnostics: Diagnostic[]): void {
  const allowed = (path: string[]) => rules.editableSlots.some(slot => {
    const prefix = slot.nodeId ? ['agents', '0', 'flow', 'nodes', baseline.agents[0]!.flow.nodes.findIndex(node => node.id === slot.nodeId).toString(), ...slot.path] : slot.path;
    return prefix.length <= path.length && prefix.every((part, index) => path[index] === part);
  });
  const compare = (before: unknown, after: unknown, path: string[]) => {
    if (stableJson(before) === stableJson(after) || allowed(path)) return;
    if (before && after && typeof before === 'object' && typeof after === 'object') {
      const left = Object.fromEntries(Object.entries(before));
      const right = Object.fromEntries(Object.entries(after));
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) compare(left[key], right[key], [...path, key]);
    } else diagnostics.push(diagnostic('FIELD_NOT_EDITABLE', path, 'Field is fixed by the trusted starter'));
  };
  compare(baseline, solution, []);
}

export function validate(solution: unknown, rules: BuildRules, registry: CapabilityRegistry, options?: CompileOptions): Diagnostic[] { return compile(solution, rules, registry, options).diagnostics; }

/** Discover explicit per-component history policy without modifying a conversation or issuing a call. */
export function messageHistoryPolicies(solution: SolutionSpec): { nodeId: string; autoHistory: boolean }[] {
  return solution.agents[0]!.flow.nodes.flatMap(node => node.kind === 'messages.build' ? [{ nodeId: node.id, autoHistory: node.version === '2.0.0' ? false : MessagesConfig.parse(node.config).autoHistory }] : node.kind === 'conversation.call' ? [{ nodeId: node.id, autoHistory: ConversationConfig.parse(node.config).messages.autoHistory }] : []);
}

export function inputExpression(ref: InputRef): string {
  if (ref.kind === 'constant') return JSON.stringify(ref.value);
  if (ref.kind === 'input') return `inputs.readFixed(${JSON.stringify(ref.path)})`;
  if (ref.kind === 'state') return `context.readState(${JSON.stringify(ref.key)})`;
  return `inputs.readOutput(${JSON.stringify(ref.nodeId)}, ${JSON.stringify(ref.port)})`;
}

export function resolveFixedPath(root: JsonObject, path: (string | number)[]): JsonValue | undefined {
  let value: JsonValue | undefined = root;
  for (const segment of path) {
    if (['__proto__', 'prototype', 'constructor'].includes(String(segment)) || value === null || typeof value !== 'object' || !Object.hasOwn(value, segment)) return undefined;
    value = Array.isArray(value) ? typeof segment === 'number' ? value[segment] : undefined : value[String(segment)];
  }
  return value;
}
