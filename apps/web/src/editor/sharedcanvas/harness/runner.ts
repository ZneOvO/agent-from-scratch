import { compileFixture, registry, limits, input, bindingDescriptions } from './fixture';
import { dependencies, modelResponse, record } from '../../../../../../packages/runtime/tests/fixtures';
import { createRuntimeService } from '../../../../../../packages/runtime/src';
import type { CanvasGraph } from '@agent-learning/contracts';
export async function runFixture(graph: CanvasGraph) {
  const compiled = compileFixture(graph);
  if (!compiled.ok) throw new Error(compiled.diagnostics.map(d => d.message).join(' · '));
  const runtime = createRuntimeService();
  let index = 0;
  const started = runtime.start({ preparedRunId: 'canvas-fixture', program: compiled.program, bindings: graph.bindings, input, limits, environmentId: 'test', evidenceOrigin: 'test' }, dependencies({}, { capabilities: registry, model: { origin: 'test', describeBinding: () => bindingDescriptions[0]!, callModel: async (_binding, request, context) => { const response = { ...modelResponse(`fixture-${++index}`), message: { role: 'assistant' as const, content: `reply-${index}: ${request.messages.at(-1)?.content}` } }; record(context, response.callId, 'completed'); return response; } } }));
  if (!started.ok) throw new Error('Fixture runtime start rejected');
  const report = await runtime.wait(started.value.runId);
  return { runId: report.runId, status: report.status, sourceMap: compiled.sourceMap, evidence: runtime.getExecutionEvidence(report.runId)! };
}
