import type { CapabilityRegistry, Diagnostic, EdgeSpec, FlowSpec, SourceMap } from '@agent-learning/contracts';
import { diagnostic } from './graph';

export function expandFlow(source: FlowSpec, agentSpecId: string, registry: CapabilityRegistry): { flow: FlowSpec; sourceMap: SourceMap; diagnostics: Diagnostic[]; finishContinuations: ReadonlySet<EdgeSpec> } {
  const flow = structuredClone(source);
  const diagnostics: Diagnostic[] = [];
  // Compilation-only provenance. A user node/path cannot nominate itself as an exit.
  const finishContinuations = new Set<EdgeSpec>();
  const origins = new Map(source.nodes.map(node => [node.id, { userNodeId: node.id, componentPath: [node.id], ancestors: [] as string[] }]));
  for (let index = 0; index < flow.nodes.length;) {
    const node = flow.nodes[index]!;
    const registration = registry.getRegistration(node.kind, node.version);
    if (!registration || registration.definition.kind !== 'composite') { index++; continue; }
    const origin = origins.get(node.id)!;
    const identity = `${node.kind}@${node.version}`;
    const fail = (message: string) => diagnostics.push({ ...diagnostic('COMPOSITE_EXPANSION', ['agents', agentSpecId, 'flow', 'nodes', origin.userNodeId], message), nodeId: origin.userNodeId, agentSpecId });
    if (origin.ancestors.includes(identity)) { fail('Recursive composite templates cannot be expanded'); index++; continue; }
    try {
      const parsed = registration.configValidator.safeParse(node.config);
      if (!parsed.success) { fail('Invalid composite configuration'); index++; continue; }
      const expansion = registration.expand!(parsed.data);
      const childIds = new Set(expansion.flow.nodes.map(child => child.id));
      if (!childIds.has(expansion.flow.entryNodeId) || childIds.size !== expansion.flow.nodes.length) throw new Error('Composite template requires unique nodes and an existing entry');
      for (const child of expansion.flow.nodes) if (child.kind === 'finish' && expansion.flow.edges.some(edge => edge.from === child.id)) throw new Error('An internal finish must have no outgoing control edge');
      const named = (id: string) => `${node.id}/${id}`;
      const children = expansion.flow.nodes.map(child => ({ ...structuredClone(child), id: named(child.id), inputs: Object.fromEntries(Object.entries(child.inputs).map(([port, ref]) => [port, ref.kind === 'output' && childIds.has(ref.nodeId) ? { ...ref, nodeId: named(ref.nodeId) } : ref])) }));
      for (const [port, ref] of Object.entries(node.inputs)) {
        const targets = expansion.inputTargets[port];
        if (!targets?.length) throw new Error(`Composite input ${port} has no target`);
        for (const target of targets) {
          const child = children.find(candidate => candidate.id === named(target.nodeId));
          if (!child) throw new Error(`Missing input target ${target.nodeId}`);
          child.inputs[target.port] = ref;
        }
      }
      for (const child of children) origins.set(child.id, { userNodeId: origin.userNodeId, componentPath: [...origin.componentPath, child.id], ancestors: [...origin.ancestors, identity] });
      flow.nodes.splice(index, 1, ...children);
      for (const consumer of flow.nodes) for (const [port, ref] of Object.entries(consumer.inputs)) if (ref.kind === 'output' && ref.nodeId === node.id) {
        const mapped = expansion.outputSources[ref.port];
        if (!mapped || !childIds.has(mapped.nodeId)) throw new Error(`Composite output ${ref.port} has no source`);
        consumer.inputs[port] = { kind: 'output', nodeId: named(mapped.nodeId), port: mapped.port };
      }
      flow.edges = flow.edges.flatMap(edge => {
        const to = edge.to === node.id ? named(expansion.flow.entryNodeId) : edge.to;
        if (edge.from !== node.id) {
          const renamed = { ...edge, to };
          if (finishContinuations.has(edge)) finishContinuations.add(renamed);
          return [renamed];
        }
        const sources = expansion.exitSources[edge.exit];
        if (!sources?.length) throw new Error(`Composite exit ${edge.exit} has no source`);
        return sources.map(from => {
          const child = expansion.flow.nodes.find(candidate => candidate.id === from.nodeId);
          if (!child) throw new Error(`Missing exit source ${from.nodeId}`);
          const mapped = { from: named(from.nodeId), exit: from.exit, to };
          if (child.kind === 'finish' && from.exit === 'done') finishContinuations.add(mapped);
          return mapped;
        });
      });
      flow.edges.push(...expansion.flow.edges.map(edge => ({ ...edge, from: named(edge.from), to: named(edge.to) })));
      if (flow.entryNodeId === node.id) flow.entryNodeId = named(expansion.flow.entryNodeId);
    } catch (error) { fail(error instanceof Error ? error.message : 'Composite expansion failed'); index++; }
  }
  const entries: SourceMap['entries'] = [];
  for (const node of flow.nodes) {
    const origin = origins.get(node.id)!;
    const base = { agentSpecId, nodeId: node.id, userNodeId: origin.userNodeId, componentPath: origin.componentPath };
    entries.push(base);
    const visit = (value: unknown, path: string[]) => {
      entries.push({ ...base, configPath: path, slotId: `${origin.userNodeId}/config/${path.join('/') || 'root'}` });
      if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) visit(child, [...path, key]);
    };
    visit(node.config, []);
    for (const port of Object.keys(node.inputs)) entries.push({ ...base, slotId: `${origin.userNodeId}/inputs/${port}` });
  }
  return { flow, sourceMap: { entries }, diagnostics, finishContinuations };
}
