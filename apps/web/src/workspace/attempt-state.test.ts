import { afterAll, beforeAll, expect, it } from 'vitest';
import { canvasEdge, canvasNode, fixtureCanvas, fixtureCanvasService, FIXTURE_WORKSPACE } from '../../../../tests/fixtures/canvas';
import { RunDetailReader, attemptScope, scopeKey } from './component-details';
import type { DetailScope } from './component-details';
import { currentAttempt, evaluationBarrier } from './attempt-state';

let h: Awaited<ReturnType<typeof fixtureCanvasService>>;
beforeAll(async () => { h = await fixtureCanvasService(); });
afterAll(async () => { await h.close(); await h.remove(); });
it('latest failed runtime cannot restore an earlier evaluable success; preflight keeps reading separate from selection', async () => {
  const request = h.request('connect-model', { kind:'teaching', round:1, currentInput:'genuine fixture input', history:[] });
  const first = await h.run(request), checked = await h.service.compile(h.sessionId, request);
  if (!checked.ok) throw Error('fixture compile');
  const scope: DetailScope = {canvasVersion:'2.0.0',workspaceId:FIXTURE_WORKSPACE,origin:'test',levelId:'connect-model',scope:attemptScope(first.target)};
  const reader = new RunDetailReader({ latestAttempt: q => h.service.latestAttempt(h.sessionId,q), evidence:id => h.service.evidence(h.sessionId,FIXTURE_WORKSPACE,id), content: async () => {throw Error('not requested');} });
  await reader.select(scope);
  const selection = {scope:scopeKey(scope),phase:'current' as const};
  const compilation = checked;
  expect(evaluationBarrier(currentAttempt(scope,reader.getSnapshot(),selection),compilation,false,reader.getSnapshot())).toBe('');
  for (const phase of ['checking','not-started','unknown'] as const) expect(currentAttempt(scope,reader.getSnapshot(),{...selection,phase})).toBeNull();
  expect(reader.getSnapshot().run?.runId).toBe(first.runId); // available only through explicit old-record entry
  const graph=fixtureCanvas('connect-model'); graph.nodes.push(canvasNode('second','llm.call',graph.nodes[1]!.config),canvasNode('third','llm.call',graph.nodes[1]!.config));
  graph.edges=[graph.edges[0]!,canvasEdge('second-in','call','text','second','text'),canvasEdge('third-in','second','text','third','text'),canvasEdge('answer','third','text','output','text')];
  const failure=await h.run({...h.request('connect-model',request.target,graph),maxModelCalls:2});
  expect(failure.status).toBe('failed');
  await reader.select(scope,failure.runId);
  expect(currentAttempt(scope,reader.getSnapshot(),selection)?.runId).toBe(failure.runId);
  expect(evaluationBarrier(reader.getSnapshot().run,compilation,false,reader.getSnapshot())).toContain('没有正常结束');
  const before=h.counts(); await reader.refresh(); expect(h.counts()).toEqual(before);
  expect(currentAttempt({...scope,origin:'real'},reader.getSnapshot(),selection)).toBeNull();
  expect(currentAttempt({...scope,workspaceId:'foreign'},reader.getSnapshot(),selection)).toBeNull();
  expect(currentAttempt({...scope,scope:{kind:'teaching',round:2}},reader.getSnapshot(),selection)).toBeNull();
  expect(currentAttempt(scope,reader.getSnapshot(),{...selection,expectedRunId:first.runId})).toBeNull();
});
