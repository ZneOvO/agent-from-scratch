// TEST ONLY: real compiler/runtime, synthetic gateway, no network or acceptance authority.
import { createCapabilityRegistry } from '../../../../../../packages/capabilities/src';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../../../../packages/authoring/src';
import { fixtureRules, solution } from '../../../../../../packages/authoring/fixtures';
import type { CanvasGraph, FixedInput } from '@agent-learning/contracts';
import { emptyCanvas } from '../state';
export const registry = createCapabilityRegistry();
export const limits = canvasExplorationLimits(fixtureRules().limits);
const rules = { ...fixtureRules(), limits, availableCapabilities: [...registry.listDefinitions().map(item => ({ id: item.id, version: item.version })), { id: 'history.loop', version: '2.0.0' }, { id: 'output', version: '2.0.0' }] };
export const input: FixedInput = { inputVersion: '1.0.0', task: { currentInput: 'fixture question', history: [] }, messages: [], conversationRevisionId: null, conversationGeneration: null };
export const bindingDescriptions = [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] satisfies Parameters<typeof compileCanvasForExecution>[3]['bindingDescriptions'];
export function fixtureDocument() { const value = emptyCanvas(); value.graph.bindings = solution({ nodes: [], edges: [], entryNodeId: '' }).bindings; return value; }
export const compileFixture = (graph: CanvasGraph) => compileCanvasForExecution(graph, rules, registry, { fixedInput: input, bindingDescriptions });
