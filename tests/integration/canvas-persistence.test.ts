import { expect, it } from 'vitest';
import { fixtureCanvasService, fixtureCanvas } from '../fixtures/canvas';
import { CanvasStore } from '../../apps/web/src/local-backend/store';
import { connectCanvasEdge } from '../../packages/capabilities/src';
import { validateEditor } from '../../apps/web/src/local-backend/canvas-service';
import { connectDocument, emptyCanvas } from '../../apps/web/src/editor/sharedcanvas/state';
import { CanvasWorkspaceStore, newCanvasLearningDraft } from '../../apps/web/src/workspace/canvas-store';
import { officialConnection } from '../../apps/web/src/credentials/connection-controller';
it('reproduces old curve/selection scope failure, then saves, compiles, runs, evaluates and reopens the replacement',async()=>{
  const h=await fixtureCanvasService();
  const namespace=`n02-regression-${crypto.randomUUID()}`;
  const store=new CanvasWorkspaceStore(namespace);
  try {
    const before=emptyCanvas();before.graph=fixtureCanvas('connect-model');
    before.editorState.edgeCurves.input=[{x:250,y:150}];before.editorState.selectedEdgeIds=['input'];
    // Replacing the same port pair with a new edge identity reproduces stale
    // curve/selection references without violating the teaching singleton rule.
    const replacement={id:'replacement',kind:'data' as const,from:{nodeId:'current',port:'text'},to:{nodeId:'call',port:'text'}};
    const oldBehavior={...before,graph:connectCanvasEdge(before.graph,replacement)};
    expect(()=>validateEditor(oldBehavior.editorState,oldBehavior.graph)).toThrow();
    const bad=h.request('connect-model',{kind:'teaching',round:1,currentInput:'n02 regression',history:[]},oldBehavior.graph);bad.editorState=oldBehavior.editorState;
    await expect(h.service.start(h.sessionId,bad)).rejects.toMatchObject({code:'EDITOR_STATE_SCOPE'});expect(h.counts()).toEqual({model:0,tool:0});
    const after=connectDocument(before,replacement);expect(after.editorState.edgeCurves).toEqual({});expect(after.editorState.selectedEdgeIds).toEqual([]);
    after.editorState.edgeCurves.replacement=Array.from({length:8},(_,i)=>({x:250+i*12,y:180+i*3}));
    await store.save(h.storeOptions.workspaceId,'connect-model',newCanvasLearningDraft(officialConnection(),'n02 regression',after));await store.flush();
    const draft=await new CanvasWorkspaceStore(namespace).load(h.storeOptions.workspaceId,'connect-model'), restored=draft&&{...emptyCanvas(),graph:draft.graph,editorState:draft.editorState};expect(restored).toEqual(after);
    const request=h.request('connect-model',{kind:'teaching',round:1,currentInput:'n02 regression',history:[]},restored!.graph);request.editorState=restored!.editorState;
    const compiled=await h.service.compile(h.sessionId,request);expect(compiled.ok).toBe(true);if(!compiled.ok)throw Error('compile');
    const moved=structuredClone(request);moved.editorState.positions.call={x:912,y:701};moved.editorState.edgeCurves.replacement=[{x:600,y:0}];
    const layoutCompile=await h.service.compile(h.sessionId,moved);expect(layoutCompile.ok&&layoutCompile.method.methodHash).toBe(compiled.method.methodHash);
    const run=await h.run(request);expect(run.report?.status).toBe('completed');const evaluation=await h.service.evaluate(h.sessionId,run.runId,{canvasVersion:'2.0.0',workspaceId:request.workspaceId,methodHash:run.method.methodHash,input:run.input,requestId:crypto.randomUUID(),editorState:request.editorState});expect(evaluation.judgment.outcome).toBe('success');
    expect(h.counts()).toEqual({model:1,tool:0});
    await h.close();const reopenedService=await CanvasStore.open(h.storeOptions);const durable=await reopenedService.get(run.runId);expect(durable?.snapshot.editorState).toEqual(after.editorState);expect(durable?.payload?.report.status).toBe('completed');await reopenedService.close();
  } finally {
    await h.close().catch(()=>{});await h.remove();
  }
});
