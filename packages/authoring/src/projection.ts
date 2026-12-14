import { ProgramSchema, StepResultSchema, validateCapabilityRegistration } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistry, CodeProjection, JsonObject, JsonValue, NodeSpec, Program, Result, StepResult } from '@agent-learning/contracts';
import { javascriptLiteral, stableJson } from '../../capabilities/src/schema';
import { diagnostic } from './graph';

export interface ProjectionInputs {
  readFixed(path: (string | number)[]): JsonValue | undefined;
  readOutput(nodeId: string, port: string): JsonValue | undefined;
  readPort(port: string): JsonValue | undefined;
}
export type ProjectedStep = (inputs: ProjectionInputs, context: CapabilityContext) => Promise<StepResult>;
export interface ProjectionHelpers {
  step(kind: string, version: string, config: JsonObject, inputs: JsonObject, context: CapabilityContext): Promise<StepResult>;
  registry(program: Program, steps: Record<string, ProjectedStep>): CapabilityRegistry;
}

/** Projection changes only per-node executors; the injected RuntimeService remains the sole scheduler. */
export function createProjectionHelpers(base: CapabilityRegistry): ProjectionHelpers {
  return {
    async step(kind, version, config, inputs, context) {
      const registration = base.getRegistration(kind, version);
      if (!registration?.execute) throw new Error(`MISSING_EXECUTOR: ${kind}@${version}`);
      if (!registration.configValidator.safeParse(config).success) throw new Error('NODE_CONFIG');
      for (const port of registration.definition.inputs) {
        const value = inputs[port.name];
        if (value === undefined && !port.required) continue;
        if (!registration.inputValidators[port.name]!.safeParse(value).success) throw new Error(`INPUT_TYPE: ${port.name}`);
      }
      const result = StepResultSchema.parse(await registration.execute(config, inputs, context));
      if (!registration.definition.exits.includes(result.exit)) throw new Error('UNKNOWN_EXIT');
      for (const port of registration.definition.outputs) {
        if (result.outputs[port.name] === undefined && !port.required) continue;
        if (!registration.outputValidators[port.name]!.safeParse(result.outputs[port.name]).success) throw new Error(`OUTPUT_TYPE: ${port.name}`);
      }
      return result;
    },
    registry(program, steps) {
      const nodes = program.agents.flatMap(agent => agent.flow.nodes);
      return {
        getDefinition: (kind, version) => base.getDefinition(kind, version),
        listDefinitions: () => base.listDefinitions(),
        getRegistration(kind, version) {
          const registration = base.getRegistration(kind, version);
          if (!registration) return undefined;
          return { ...registration, execute: async (config, resolvedInputs, context) => {
            const candidates = nodes.filter(candidate => candidate.kind === kind && candidate.version === version && stableJson(candidate.config) === stableJson(config) && stableJson(Object.keys(candidate.inputs).sort()) === stableJson(Object.keys(resolvedInputs).sort()));
            const node = context.nodeId ? candidates.find(candidate => candidate.id === context.nodeId) : candidates[0];
            const projected = node && steps[node.id];
            if (!node || !projected) throw new Error('MISSING_NODE_PROJECTION');
            const find = (predicate: (ref: NodeSpec['inputs'][string]) => boolean) => {
              const port = Object.entries(node.inputs).find(([, ref]) => predicate(ref))?.[0];
              return port === undefined ? undefined : resolvedInputs[port];
            };
            return projected({
              readFixed: path => find(ref => ref.kind === 'input' && stableJson(ref.path) === stableJson(path)),
              readOutput: (nodeId, port) => find(ref => ref.kind === 'output' && ref.nodeId === nodeId && ref.port === port),
              readPort: port => resolvedInputs[port]
            }, context);
          } };
        }
      };
    }
  };
}

export function renderCode(program: Program, registry: CapabilityRegistry): Result<CodeProjection> {
  const parsed = ProgramSchema.safeParse(program);
  if (!parsed.success) return { ok: false, diagnostics: parsed.error.issues.map(issue => diagnostic('PROGRAM_SCHEMA', issue.path.map(String), issue.message)) };
  const sourceMap = structuredClone(program.sourceMap);
  const lines = [
    '// Read-only TypeScript. Uses the same Program and the platform runtime for scheduling.',
    "import type { Program, PreparedRun, RuntimeService, RuntimeDependencies, CapabilityRegistry } from '@agent-learning/contracts';",
    "import type { ProjectionHelpers } from '@agent-learning/authoring';",
    '',
    `export const credentialPlaceholders = ${JSON.stringify(Object.fromEntries(program.bindings.filter(binding => binding.kind === 'model').map(binding => [binding.bindingId, '<credential supplied by the session>'])), null, 2)};`,
    '',
    'export function projectedCapabilities(helpers: ProjectionHelpers): CapabilityRegistry {',
    '  return helpers.registry(program, {'
  ].flatMap(line => line.split('\n'));
  for (const agent of program.agents) for (const node of agent.flow.nodes) {
    const registration = registry.getRegistration(node.kind, node.version);
    if (!registration) return { ok: false, diagnostics: [diagnostic('UNREGISTERED_CAPABILITY', ['nodes', node.id], `Unknown capability ${node.kind}@${node.version}`)] };
    const issues = validateCapabilityRegistration(registration);
    if (issues.length) return { ok: false, diagnostics: issues };
    if (registration.definition.kind !== 'primitive') return { ok: false, diagnostics: [diagnostic('UNEXPANDED_COMPOSITE', ['nodes', node.id], 'Project an expanded Program')] };
    const expressions = Object.fromEntries(Object.keys(node.inputs).map(port => [port, `inputs.readPort(${JSON.stringify(port)})!`]));
    try {
      const projection = registration.projectNode(node, { inputExpressions: expressions, bindingExpression: id => `program.bindings.find(binding => binding.bindingId === ${JSON.stringify(id)})!` });
      if (!projection.code.trim()) throw new Error('Empty projection');
      const startLine = lines.length + 1;
      const inputComment = stableJson(node.inputs).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
      lines.push(`    ${JSON.stringify(node.id)}: async (inputs, context) => {`, `      // Input bindings: ${inputComment}`, ...projection.code.split('\n').map(line => `      ${line}`), '    },');
      const endLine = lines.length;
      for (const location of sourceMap.entries) if (location.agentSpecId === agent.id && location.nodeId === node.id) location.code = { file: 'solution.ts', startLine, endLine };
    } catch { return { ok: false, diagnostics: [diagnostic('PROJECTION_FAILED', ['nodes', node.id], 'The registered node projection failed')] }; }
  }
  lines.push('  });', '}', '', 'export function start(prepared: PreparedRun, runtime: RuntimeService, dependencies: RuntimeDependencies, helpers: ProjectionHelpers) {', '  return runtime.start({ ...prepared, program }, { ...dependencies, capabilities: projectedCapabilities(helpers) });', '}', '');
  lines.push('// Fixed Program metadata: the same graph, bindings, dependency contents and source map.', `export const program: Program = ${javascriptLiteral({ ...program, sourceMap })};`, '');
  return { ok: true, value: { code: lines.join('\n'), sourceMap } };
}
