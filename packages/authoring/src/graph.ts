import type { Diagnostic, FlowSpec, InputAvailability, LoopRegion } from '@agent-learning/contracts';

export function analyzeFlow(flow: FlowSpec, agentSpecId: string, fail: (code: string, nodeId: string, path: string[], message: string) => void): { loopRegions: LoopRegion[]; inputAvailability: InputAvailability[] } {
  const ids = flow.nodes.map(node => node.id);
  const predecessors = (id: string) => flow.edges.filter(edge => edge.to === id);
  const reachable = new Set<string>();
  const visit = (id: string) => { if (reachable.has(id)) return; reachable.add(id); flow.edges.filter(edge => edge.from === id).forEach(edge => visit(edge.to)); };
  visit(flow.entryNodeId);
  for (const id of ids) if (!reachable.has(id)) fail('UNREACHABLE_NODE', id, [], 'Node is not reachable from the flow entry');
  const intersect = (sets: Set<string>[]) => new Set(sets[0] ? [...sets[0]].filter(value => sets.every(set => set.has(value))) : []);
  const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every(value => b.has(value));
  const dominators = new Map(ids.map(id => [id, new Set(id === flow.entryNodeId ? [id] : ids)]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of ids) {
      if (id === flow.entryNodeId) continue;
      const next = intersect(predecessors(id).map(edge => dominators.get(edge.from)!));
      next.add(id);
      if (!same(next, dominators.get(id)!)) { dominators.set(id, next); changed = true; }
    }
  }
  const backEdges = flow.edges.filter(edge => dominators.get(edge.from)!.has(edge.to));
  const remaining = flow.edges.filter(edge => !backEdges.includes(edge));
  const done = new Set<string>();
  let progress = true;
  while (progress) {
    progress = false;
    for (const id of ids) if (!done.has(id) && remaining.filter(edge => edge.to === id).every(edge => done.has(edge.from))) { done.add(id); progress = true; }
  }
  if (done.size !== ids.length) fail('IRREDUCIBLE_LOOP', flow.entryNodeId, [], 'Every cycle requires a back edge to a dominating, single-entry loop header');
  const regions = new Map<string, Set<string>>();
  for (const edge of backEdges) {
    const members = regions.get(edge.to) ?? new Set([edge.to]);
    const pending = edge.from === edge.to ? [] : [edge.from];
    while (pending.length) {
      const id = pending.pop()!;
      if (members.has(id)) continue;
      members.add(id);
      pending.push(...predecessors(id).map(previous => previous.from));
    }
    regions.set(edge.to, members);
  }
  const entries = [...regions.entries()];
  for (const [header, members] of entries) {
    for (const edge of flow.edges) if (!members.has(edge.from) && members.has(edge.to) && edge.to !== header) fail('LOOP_ENTRY', edge.to, [], 'Loop regions can only be entered through their header');
    for (const [otherHeader, other] of entries) if (header !== otherHeader && [...members].some(id => other.has(id)) && ![...members].every(id => other.has(id)) && ![...other].every(id => members.has(id))) fail('OVERLAPPING_LOOPS', header, [], 'Loop regions must be disjoint or properly nested');
  }
  const loopRegions: LoopRegion[] = entries.map(([header, members]) => {
    const parent = entries.filter(([otherHeader, other]) => otherHeader !== header && other.size > members.size && [...members].every(id => other.has(id))).sort((a, b) => a[1].size - b[1].size)[0];
    return { regionId: `${agentSpecId}/loop/${header}`, agentSpecId, headerNodeId: header, nodeIds: ids.filter(id => members.has(id)), backEdges: backEdges.filter(edge => edge.to === header), parentRegionId: parent ? `${agentSpecId}/loop/${parent[0]}` : null };
  });
  // Must-availability includes the reset on each back edge, not merely static dominance.
  const available = new Map(ids.map(id => [id, new Set(id === flow.entryNodeId ? [] : ids)]));
  changed = true;
  while (changed) {
    changed = false;
    for (const id of ids) {
      const incoming = predecessors(id).map(edge => {
        const visible = new Set(available.get(edge.from));
        visible.add(edge.from);
        for (const region of loopRegions) if (region.backEdges.includes(edge)) for (const member of region.nodeIds) visible.delete(member);
        return visible;
      });
      if (id === flow.entryNodeId) incoming.push(new Set());
      const next = intersect(incoming);
      if (!same(next, available.get(id)!)) { available.set(id, next); changed = true; }
    }
  }
  const inputAvailability: InputAvailability[] = [];
  for (const node of flow.nodes) for (const [port, ref] of Object.entries(node.inputs)) if (ref.kind === 'output') {
    if (!available.get(node.id)!.has(ref.nodeId)) fail('INPUT_NOT_AVAILABLE', node.id, ['inputs', port], `Output ${ref.nodeId}.${ref.port} is not defined on every path in the current iteration; accumulate across iterations with explicit state`);
    else inputAvailability.push({ agentSpecId, nodeId: node.id, inputPort: port, producerNodeId: ref.nodeId, producerPort: ref.port, guaranteed: true, regionIds: loopRegions.filter(region => region.nodeIds.includes(ref.nodeId)).map(region => region.regionId) });
  }
  const keys = flow.nodes.filter(node => node.kind === 'state.write').map(node => String(node.config.key));
  const stateAvailable = new Map(ids.map(id => [id, new Set(id === flow.entryNodeId ? [] : keys)]));
  changed = true;
  while (changed) {
    changed = false;
    for (const id of ids) {
      const incoming = predecessors(id).map(edge => {
        const visible = new Set(stateAvailable.get(edge.from));
        const producer = flow.nodes.find(node => node.id === edge.from)!;
        if (producer.kind === 'state.write') {
          // append 接在后面，存没存过不因它而变。
          if (producer.config.operation === 'set') visible.add(String(producer.config.key));
          else if (producer.config.operation === 'delete') visible.delete(String(producer.config.key));
        }
        return visible;
      });
      if (id === flow.entryNodeId) incoming.push(new Set());
      const next = intersect(incoming);
      if (!same(next, stateAvailable.get(id)!)) { stateAvailable.set(id, next); changed = true; }
    }
  }
  for (const node of flow.nodes) for (const [port, ref] of Object.entries(node.inputs)) if (ref.kind === 'state' && !stateAvailable.get(node.id)!.has(ref.key)) fail('STATE_NOT_AVAILABLE', node.id, ['inputs', port], `State ${ref.key} must be explicitly set on every incoming path before it can be read`);
  for (const node of flow.nodes) if ((['state.write', 'round.append'].includes(node.kind) && node.config.operation === 'append' || node.kind === 'context.update') && !stateAvailable.get(node.id)!.has(String(node.config.key))) fail('STATE_NOT_AVAILABLE', node.id, ['config', 'key'], `State ${String(node.config.key)} must be explicitly set on every incoming path before it can be changed`);
  return { loopRegions, inputAvailability };
}

export function diagnostic(code: string, path: (string | number)[], message: string): Diagnostic { return { code, path, message, source: 'solution', severity: 'error', retryable: false }; }
