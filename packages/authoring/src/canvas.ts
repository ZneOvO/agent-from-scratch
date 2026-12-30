import { CANVAS_DURATION_MS, CANVAS_VERSION, CanvasGraphSchema, FixedInputSchema, MethodRevisionSchema } from '@agent-learning/contracts';
import type { BindingDescription, BuildRules, CanvasGraph, CanvasSourceMap, CompileResult, DependencySnapshot, Diagnostic, FixedInput, InputRef, JsonObject, LimitSpec, MethodRevision, NodeSpec, Program, CapabilityRegistry } from '@agent-learning/contracts';
import { canvasConnectionError, canvasStarts, isDataOnlyKind, teachingComponent, CanvasToolsConfig, stableJson } from '../../capabilities/src';
import { arrangeDataComponents } from './arrange';
import { compile, deepFreeze } from './compiler';
import { diagnostic } from './graph';
import { renderCode } from './projection';
const compareText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const ROUND_KINDS: readonly string[] = ['round.context', 'round.append'];

export interface CanvasCompileOptions { fixedInput: FixedInput; bindingDescriptions: BindingDescription[]; dependencies?: DependencySnapshot[] }
export type CanvasCompileResult = { ok: false; diagnostics: Diagnostic[] } | { ok: true; graph: CanvasGraph; solution: Extract<CompileResult, { ok: true }>['solution']; program: Program; sourceMap: CanvasSourceMap; code: string; diagnostics: Diagnostic[] };
export function canvasExplorationLimits(base: LimitSpec, maxModelCalls = 4): LimitSpec {
  if (!Number.isInteger(maxModelCalls) || maxModelCalls < 2 || maxModelCalls > 6) throw new RangeError('Exploration model limit must be 2–6');
  return { ...base, maxModelCalls, maxToolCalls: 4, maxDurationMs: CANVAS_DURATION_MS };
}

/** Only this entry point authorizes free canvas graphs. Legacy starter/session compilation keeps its policy. */
export function compileCanvasForExecution(raw: unknown, rules: BuildRules, registry: CapabilityRegistry, options: CanvasCompileOptions): CanvasCompileResult {
  if (!options?.fixedInput || !options.bindingDescriptions) return { ok: false, diagnostics: [diagnostic('EXECUTION_COMPILE_CONTEXT', [], 'Canvas execution needs frozen task input and trusted binding descriptions')] };
  const parsed = CanvasGraphSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, diagnostics: parsed.error.issues.map(issue => diagnostic('CANVAS_SCHEMA', issue.path.map(String), issue.message)) };
  const graph = parsed.data, errors: Diagnostic[] = [];
  const fail = (code: string, id: string, port: string, message: string) => errors.push({ ...diagnostic(code, ['nodes', id, 'ports', port], message), nodeId: id });
  if (new Set(graph.nodes.map(node => node.id)).size !== graph.nodes.length || new Set(graph.edges.map(edge => edge.id)).size !== graph.edges.length) fail('CANVAS_DUPLICATE_ID', 'graph', '', 'Node and edge IDs must be unique');
  if (graph.nodes.some(node => node.id.includes('/'))) fail('CANVAS_RESERVED_ID', 'graph', '', 'Visible node IDs cannot contain slash; projection owns nested namespaces');
  for (const node of graph.nodes) {
    const definition = teachingComponent(node.kind, node.version);
    if (!definition) { fail('CANVAS_COMPONENT', node.id, '', 'Unknown teaching component version'); continue; }
    if (!rules.availableCapabilities.some(ref => ref.id === node.kind && ref.version === node.version)) fail('CAPABILITY_NOT_ALLOWED', node.id, '', 'This component is not unlocked');
    for (const port of definition.ports.filter(port => port.direction === 'input' && port.type !== 'control' && port.required)) if (!graph.edges.some(edge => edge.to.nodeId === node.id && edge.to.port === port.name)) fail('MISSING_INPUT', node.id, port.name, 'Required input is not connected');
    const connected = (port: string) => graph.edges.some(edge => edge.to.nodeId === node.id && edge.to.port === port);
    if (node.kind === 'llm.call' && Number(connected('messages')) + Number(connected('text')) !== 1) fail('LLM_INPUT_EXCLUSIVE', node.id, 'messages', 'Connect exactly one of messages or text; text becomes one user message');
    if (node.kind === 'llm.call' && connected('tools') && !(Array.isArray(node.config.requiredCapabilities) && node.config.requiredCapabilities.includes('toolCalls'))) fail('MODEL_CAPABILITY_REQUIREMENT', node.id, 'tools', 'Tools input requires verified toolCalls support');
    if (node.kind === 'output' && ['text', 'toolResults'].filter(connected).length !== 1) fail('OUTPUT_INPUT_EXCLUSIVE', node.id, '', 'Connect exactly one typed actual output');
    if (ROUND_KINDS.includes(node.kind) && graph.nodes.filter(item => item.kind === 'round.context').length !== 1) fail('ROUND_CONTEXT', node.id, '', 'The canvas needs exactly one round context, and the round updates write into it');
    if (['history.loop', 'output', ...ROUND_KINDS].includes(node.kind) && Object.keys(node.config).length) fail('NODE_CONFIG', node.id, '', 'This component has no configuration');
    if (node.kind === 'tools.define') {
      const tools = CanvasToolsConfig.safeParse(node.config);
      for (const tool of tools.success ? tools.data.tools : []) if (!rules.allowedTools.some(ref => ref.id === tool.function.name)) fail('TOOL_NOT_ALLOWED', node.id, 'tools', 'Only unlocked tools may be declared');
    }
  }
  const occupied = new Set<string>(), controlExits = new Set<string>();
  for (const edge of graph.edges) {
    const error = canvasConnectionError(graph, edge);
    if (error) { fail(error, edge.to.nodeId, edge.to.port, 'Connection must join an output to a matching input type'); continue; }
    const key = `${edge.to.nodeId}/${edge.to.port}`;
    if (occupied.has(key)) fail('MULTIPLE_INPUT_SOURCES', edge.to.nodeId, edge.to.port, 'An input has one explicit source');
    occupied.add(key);
    if (edge.kind === 'control') {
      const exit = `${edge.from.nodeId}/${edge.from.port}`;
      if (controlExits.has(exit)) fail('CONTROL_FANOUT', edge.from.nodeId, edge.from.port, 'A control exit has one successor');
      controlExits.add(exit);
    }
  }
  const outputNodes = graph.nodes.filter(node => node.kind === 'output');
  if (!outputNodes.length) fail('CANVAS_OUTPUT', 'graph', '', 'Connect an actual output before running');
  if (errors.length) return { ok: false, diagnostics: errors };
  const explicit = graph.edges.some(edge => edge.kind === 'control');
  if (!explicit && graph.nodes.some(node => ['history.loop', 'branch.tools'].includes(node.kind))) return { ok: false, diagnostics: [diagnostic('EXPLICIT_CONTROL_REQUIRED', [], 'Loop and branch require learner-connected control edges between acting components')] };
  const sourceMap: CanvasSourceMap = { version: CANVAS_VERSION, nodes: [], ports: [], edges: [], dataEdges: [] };
  const nodes: NodeSpec[] = [], edges: Program['agents'][number]['flow']['edges'] = [];
  const dataInput = (id: string, port: string): InputRef | undefined => {
    const edge = graph.edges.find(edge => edge.kind === 'data' && edge.to.nodeId === id && edge.to.port === port);
    return edge ? { kind: 'output', nodeId: edge.from.nodeId, port: edge.from.port } : undefined;
  };
  const add = (node: NodeSpec, userNodeId: string, role = 'component', portAliases: Record<string, string> = {}) => {
    nodes.push(node); sourceMap.nodes.push({ runtimeNodeId: node.id, userNodeId, role });
    const definition = registry.getDefinition(node.kind, node.version);
    for (const direction of ['input', 'output'] as const) for (const port of definition?.[direction === 'input' ? 'inputs' : 'outputs'] ?? []) sourceMap.ports.push({ runtimeNodeId: node.id, direction, runtimePort: port.name, userNodeId, userPort: portAliases[port.name] ?? port.name });
  };
  // 新的“本轮新增上下文”是一份状态：它自己读，“更新本轮上下文”往后接，循环历史每圈开工前清空。三处用同一个名字。
  const round = graph.nodes.find(node => node.kind === 'round.context'), roundKey = `canvas/${round?.id}/round`;
  for (const node of graph.nodes) {
    const inputs: NodeSpec['inputs'] = {};
    for (const port of teachingComponent(node.kind, node.version)!.ports.filter(port => port.direction === 'input' && port.type !== 'control')) { const ref = dataInput(node.id, port.name); if (ref) inputs[port.name] = ref; }
    if (node.kind === 'input.current') inputs.text = { kind: 'input', path: ['task', 'currentInput'] };
    if (node.kind === 'input.history') inputs.messages = { kind: 'input', path: ['task', 'history'] };
    if (node.kind === 'output') {
      const port = Object.keys(inputs)[0]!;
      add({ id: node.id, kind: 'finish', version: '1.0.0', config: {}, inputs: { value: inputs[port]! } }, node.id, 'output', { value: port, result: port });
    } else if (node.kind === 'history.loop') {
      // 存入历史上下文：整份换掉。存入新增上下文：接在后面。然后读出整叠交给 LLM Call。
      const key = `canvas/${node.id}/messages`;
      add({ id: `${node.id}/init`, kind: 'state.write', version: '1.0.0', config: { key, operation: 'set' }, inputs: { value: inputs.initial! } }, node.id, 'history-initialize', { value: 'initial' });
      add({ id: `${node.id}/update`, kind: 'state.write', version: '1.0.0', config: { key, operation: 'append' }, inputs: { value: inputs.update! } }, node.id, 'history-update', { value: 'update' });
      add({ id: node.id, kind: 'history.read', version: CANVAS_VERSION, config: { key, operation: 'set' }, inputs: { messages: { kind: 'state', key } } }, node.id, 'history-current');
      const inner = (from: string, to: string) => { edges.push({ from, exit: 'next', to }); sourceMap.edges.push({ runtimeFrom: from, runtimeExit: 'next', runtimeTo: to, userEdgeId: null, role: 'loop-internal' }); };
      if (round) {
        // 收走就清空：“进入”和“再次执行”两条路都先过它，第一圈是空的，收走以后又是空的。来源记在“本轮新增上下文”那张卡上。
        add({ id: `${node.id}/empty`, kind: 'state.write', version: '1.0.0', config: { key: roundKey, operation: 'set' }, inputs: { value: { kind: 'constant', value: [] } } }, round.id, 'round-empty', { value: 'messages' });
        inner(`${node.id}/empty`, node.id);
      }
      for (const id of [`${node.id}/init`, `${node.id}/update`]) inner(id, round ? `${node.id}/empty` : node.id);
    } else if (node.kind === 'round.context') add({ id: node.id, kind: node.kind, version: CANVAS_VERSION, config: { key: roundKey, operation: 'set' }, inputs: { messages: { kind: 'state', key: roundKey } } }, node.id);
    else if (node.kind === 'round.append') add({ id: node.id, kind: node.kind, version: CANVAS_VERSION, config: { key: roundKey, operation: 'append' }, inputs }, node.id);
    else add({ ...node, inputs }, node.id);
  }
  let entryNodeId: string, copies: Record<string, string> = {};
  if (explicit) {
    // 起点自动定：做事的组件里，没有执行线接进“进入”的那个（“再次执行”不算）。
    const starts = canvasStarts(graph).map(id => graph.nodes.find(node => node.id === id)!);
    if (starts.length > 1) errors.push({ ...diagnostic('CANVAS_ENTRY_MULTIPLE', ['nodes', starts[0]!.id, 'entry', starts[1]!.id], `Exactly one acting component may have no incoming control edge; found ${starts.map(node => node.id).join(', ')}`), nodeId: starts[0]!.id });
    if (!starts.length) errors.push(diagnostic('CANVAS_ENTRY_CYCLE', [], 'Control edges form a cycle with no starting component'));
    if (errors.length) return { ok: false, diagnostics: errors };
    const entry = starts[0]!;
    entryNodeId = entry.kind === 'history.loop' ? `${entry.id}/init` : entry.id;
    for (const edge of graph.edges.filter(edge => edge.kind === 'control')) {
      const target = graph.nodes.find(node => node.id === edge.to.nodeId)!;
      const to = target.kind === 'history.loop' ? `${target.id}/${edge.to.port === 'repeat' ? 'update' : 'init'}` : target.id;
      edges.push({ from: edge.from.nodeId, exit: edge.from.port, to });
      sourceMap.edges.push({ runtimeFrom: edge.from.nodeId, runtimeExit: edge.from.port, runtimeTo: to, userEdgeId: edge.id, role: 'control' });
    }
    // 尚未搭循环也可以先沿直线更新本轮消息。独立运行从空记录开始；有循环历史时仍由每圈的入口负责清空。
    if (round && graph.nodes.some(node => node.kind === 'round.append') && !graph.nodes.some(node => node.kind === 'history.loop')) {
      const first = `${round.id}/empty`;
      add({ id: first, kind: 'state.write', version: '1.0.0', config: { key: roundKey, operation: 'set' }, inputs: { value: { kind: 'constant', value: [] } } }, round.id, 'round-empty', { value: 'messages' });
      edges.push({ from: first, exit: 'next', to: entryNodeId });
      sourceMap.edges.push({ runtimeFrom: first, runtimeExit: 'next', runtimeTo: entryNodeId, userEdgeId: null, role: 'data-order' });
      entryNodeId = first;
    }
    // 排数据组件：只给数据的组件插到要用它的做事组件前面，用到两处就做两份；没人用的这次不跑。
    const arranged = arrangeDataComponents({ entryNodeId, nodes, edges }, node => isDataOnlyKind(node.kind));
    if (arranged.diagnostics.length) return { ok: false, diagnostics: arranged.diagnostics };
    copies = arranged.copies;
    arranged.flow.edges.slice(0, sourceMap.edges.length).forEach((edge, index) => { sourceMap.edges[index]!.runtimeTo = edge.to; });
    for (const edge of arranged.inserted) sourceMap.edges.push({ runtimeFrom: edge.from, runtimeExit: edge.exit, runtimeTo: edge.to, userEdgeId: null, role: 'data-order' });
    for (const [copy, original] of Object.entries(copies)) if (copy !== original) {
      const source = sourceMap.nodes.find(item => item.runtimeNodeId === original)!;
      sourceMap.nodes.push({ runtimeNodeId: copy, userNodeId: source.userNodeId, role: source.role });
      sourceMap.ports.push(...sourceMap.ports.filter(item => item.runtimeNodeId === original).map(item => ({ ...item, runtimeNodeId: copy })));
    }
    nodes.splice(0, nodes.length, ...arranged.flow.nodes); edges.splice(0, edges.length, ...arranged.flow.edges); entryNodeId = arranged.flow.entryNodeId;
    const terminating = new Set(nodes.filter(node => node.kind === 'finish').map(node => node.id));
    let changed = true;
    while (changed) { changed = false; for (const edge of edges) if (terminating.has(edge.to) && !terminating.has(edge.from)) { terminating.add(edge.from); changed = true; } }
    // 只查做事的组件；只给数据的那一份跟着用它的组件走。
    const stuck = new Set(nodes.filter(node => !terminating.has(node.id)).map(node => sourceMap.nodes.find(item => item.runtimeNodeId === node.id)!.userNodeId));
    for (const id of stuck) if (!isDataOnlyKind(graph.nodes.find(node => node.id === id)!.kind)) fail('NO_REACHABLE_END', id, '', 'Every acting component must reach an actual output');
  } else {
    if (outputNodes.length !== 1) fail('CANVAS_OUTPUT', 'graph', '', 'Data-order execution needs one actual output');
    // Compile the output's dependency closure; disconnected decorations never execute or prove a mechanism.
    const needed = new Set<string>();
    const visit = (id: string) => { if (needed.has(id)) return; needed.add(id); for (const edge of graph.edges.filter(edge => edge.kind === 'data' && edge.to.nodeId === id)) visit(edge.from.nodeId); };
    visit(outputNodes[0]!.id);
    const pending = nodes.filter(node => needed.has(node.id)), ordered: NodeSpec[] = [], done = new Set<string>();
    while (ordered.length < pending.length) {
      const ready = pending.filter(node => !done.has(node.id) && Object.values(node.inputs).every(ref => ref.kind !== 'output' || done.has(ref.nodeId))).sort((a, b) => compareText(a.id, b.id));
      if (!ready.length) { fail('DATA_CYCLE', pending.find(node => !done.has(node.id))!.id, '', 'Data cycles require explicit initialized loop history and control'); break; }
      for (const node of ready) { ordered.push(node); done.add(node.id); }
    }
    nodes.splice(0, nodes.length, ...ordered); entryNodeId = nodes[0]?.id ?? '';
    for (let i = 0; i < nodes.length - 1; i++) { const from = nodes[i]!.id, to = nodes[i + 1]!.id; edges.push({ from, exit: 'next', to }); sourceMap.edges.push({ runtimeFrom: from, runtimeExit: 'next', runtimeTo: to, userEdgeId: null, role: 'data-order' }); }
  }
  if (errors.length) return { ok: false, diagnostics: errors };
  for (const edge of graph.edges.filter(edge => edge.kind === 'data')) {
    const target = graph.nodes.find(node => node.id === edge.to.nodeId)!;
    const consumerNodeId = target.kind === 'history.loop' ? `${target.id}/${edge.to.port === 'initial' ? 'init' : 'update'}` : target.id;
    const consumerPort = target.kind === 'history.loop' || target.kind === 'output' ? 'value' : edge.to.port;
    // A data-only component used in two places runs as two copies; each copy keeps its own producer.
    for (const consumer of nodes.filter(node => node.id === consumerNodeId || copies[node.id] === consumerNodeId)) {
      const ref = consumer.inputs[consumerPort];
      sourceMap.dataEdges.push({ userEdgeId: edge.id, producerNodeId: ref?.kind === 'output' ? ref.nodeId : edge.from.nodeId, producerPort: edge.from.port, consumerNodeId: consumer.id, consumerPort });
    }
  }
  // Only visible capabilities are gated above. These are the explicitly documented projection primitives.
  const projectionRules: BuildRules = { ...rules, availableCapabilities: [...rules.availableCapabilities, ...nodes.map(node => ({ id: node.kind, version: node.version }))] };
  const result = compile({ schemaVersion: '1.0.0', entryAgentId: 'main', agents: [{ id: 'main', role: 'main', flow: { entryNodeId, nodes, edges } }], bindings: graph.bindings }, projectionRules, registry, options);
  if (!result.ok) return { ok: false, diagnostics: result.diagnostics.map(issue => ({ ...issue, ...(issue.nodeId ? { nodeId: sourceMap.nodes.find(item => item.runtimeNodeId === issue.nodeId)?.userNodeId ?? issue.nodeId } : {}) })) };
  const program = structuredClone(result.program);
  program.sourceMap.entries = program.sourceMap.entries.map(location => ({ ...location, userNodeId: sourceMap.nodes.find(item => item.runtimeNodeId === location.nodeId)?.userNodeId ?? location.userNodeId }));
  const projection = renderCode(program, registry);
  if (!projection.ok) return projection;
  program.sourceMap = projection.value.sourceMap;
  sourceMap.nodes = sourceMap.nodes.filter(item => nodes.some(node => node.id === item.runtimeNodeId));
  sourceMap.ports = sourceMap.ports.filter(item => nodes.some(node => node.id === item.runtimeNodeId));
  return deepFreeze({ ok: true, graph, solution: result.solution, program, sourceMap, code: projection.value.code, diagnostics: [] });
}

export async function semanticDigest(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(stableJson(value));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return `sha256:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}
export async function canvasInputDigest(input: FixedInput): Promise<string> { const checked = FixedInputSchema.parse(input); return semanticDigest({ task: checked.task, messages: checked.messages }); }
/** No task data, credentials or editor state can enter this API. Source-node values come from FixedInput. */
export async function createMethodRevision(levelId: string, graphInput: CanvasGraph, dependencies: DependencySnapshot[], sharedConfig: JsonObject, limits: LimitSpec): Promise<MethodRevision> {
  const graph = CanvasGraphSchema.parse(graphInput);
  const canonicalSolution = { ...graph, nodes: [...graph.nodes].sort((a, b) => compareText(a.id, b.id)), edges: [...graph.edges].sort((a, b) => compareText(stableJson([a.kind, a.from, a.to]), stableJson([b.kind, b.from, b.to]))), bindings: [...graph.bindings].sort((a, b) => compareText(a.bindingId, b.bindingId)) };
  const dependencyVersions = [...dependencies].sort((a, b) => compareText(stableJson([a.kind, a.id, a.version]), stableJson([b.kind, b.id, b.version])));
  const semanticGraph = { ...canonicalSolution, entryNodeId: null, edges: canonicalSolution.edges.map(({ id: _id, ...edge }) => edge) };
  const methodHash = await semanticDigest({ version: CANVAS_VERSION, levelId, graph: semanticGraph, dependencies: dependencyVersions, sharedConfig, limits });
  return deepFreeze(MethodRevisionSchema.parse({ version: CANVAS_VERSION, levelId, methodHash, canonicalSolution, dependencyVersions, modelBindingConfig: canonicalSolution.bindings, sharedConfig, limits }));
}
