import { expect, it } from 'vitest';
import { closestCompatiblePort, endpointPoint } from './gestures';
import type { ConnectionDraft } from './gestures';
import { CanvasHistory, connectDocument, defaultConfig, emptyCanvas, parseCanvasDocument, removeElements } from './state';
import { availablePosition, arrangeCanvas, hasCrowdedPorts } from './layout';
import { portTargetSize, projectNodes } from './geometry';
import { TEACHING_COMPONENTS } from '../../../../../packages/capabilities/src';
import { canvasBounds } from './routing';
const fixture = () => { const d=emptyCanvas();d.graph.nodes=[['a','input.current'],['b','llm.call'],['c','llm.call']].map(([id,kind])=>({id:id!,kind:kind!,version:'2.0.0',config:defaultConfig(kind!)}));d.editorState.positions={a:{x:10,y:20},b:{x:450,y:20},c:{x:450,y:210}};return d; };
it('uses screen-space nearest compatible ports, stable hysteresis and explicit invalid-port veto',()=>{
  const d=fixture(), draft:ConnectionDraft={fixed:{nodeId:'a',port:'text',direction:'output'},moving:'input'};
  const b={nodeId:'b',port:'text',direction:'input' as const}, point=endpointPoint(d.graph,d.editorState.positions,b)!;
  for(const zoom of [.8,1,1.5,2]) {
    const result=closestCompatiblePort(d.graph,d.editorState.positions,draft,{x:point.x-35/zoom,y:point.y},zoom);
    expect(result.target?.endpoint).toEqual(b);
    expect(closestCompatiblePort(d.graph,d.editorState.positions,draft,{x:point.x-37/zoom,y:point.y},zoom).target).toBeNull();
    expect(closestCompatiblePort(d.graph,d.editorState.positions,draft,{x:point.x-45/zoom,y:point.y},zoom,undefined,b).target?.endpoint).toEqual(b);
    expect(closestCompatiblePort(d.graph,d.editorState.positions,draft,{x:point.x-47/zoom,y:point.y},zoom,undefined,b).target).toBeNull();
  }
  // Dropping on the card itself finds its nearest free port; a wired one still has to be aimed at.
  const onCard={x:point.x+180,y:point.y-60};
  expect(closestCompatiblePort(d.graph,d.editorState.positions,draft,onCard,1).target?.endpoint).toEqual(b);
  const wired=structuredClone(d);wired.graph.edges=[{id:'old',kind:'data',from:{nodeId:'c',port:'text'},to:{nodeId:'b',port:'text'}}];
  expect(closestCompatiblePort(wired.graph,wired.editorState.positions,draft,onCard,1).target).toBeNull();
  expect(closestCompatiblePort(wired.graph,wired.editorState.positions,draft,{x:point.x-10,y:point.y},1).target?.endpoint).toEqual(b);
  expect(closestCompatiblePort(wired.graph,wired.editorState.positions,{...draft,replacing:'old'},onCard,1).target?.endpoint).toEqual(b);
  expect(closestCompatiblePort(d.graph,d.editorState.positions,draft,point,1,{nodeId:'b',port:'messages',direction:'input'})).toEqual({target:null,rejected:true});
  expect(closestCompatiblePort(d.graph,d.editorState.positions,draft,point,1,{nodeId:'b',port:'text',direction:'output'}).rejected).toBe(true);
});
it('explicitly deletes only the requested instance, removes all scoped metadata and restores one complete transaction',()=>{
  const d=fixture();d.graph.entryNodeId='a';d.graph.edges=[{id:'old',kind:'data',from:{nodeId:'a',port:'text'},to:{nodeId:'b',port:'text'}}];d.editorState.displayNames.a='My source';d.editorState.edgeCurves.old=[{x:300,y:400}];d.editorState.selectedNodeIds=['a'];d.editorState.selectedEdgeIds=['old'];
  const history=new CanvasHistory();history.begin(d);const moved=structuredClone(d);moved.editorState.positions.a={x:-100,y:40};const removed=removeElements(moved,['a'],[]);history.end(removed);
  expect(removed.graph.nodes.map(n=>n.id)).toEqual(['b','c']);expect(removed.graph.entryNodeId).toBeNull();expect(removed.editorState.edgeCurves).toEqual({});expect(removed.editorState.displayNames).toEqual({});expect(removed.editorState.selectedEdgeIds).toEqual([]);
  expect(history.undo(removed)).toEqual(d);expect(history.redo(d)).toEqual(removed);
  history.begin(d);expect(history.cancel(moved)).toEqual(d);
});
it('click placement avoids complete bounds without moving existing nodes; arrange is layout-only and undoable',()=>{
  const d=fixture(), component=TEACHING_COMPONENTS.find(c=>c.kind==='llm.call')!, old=structuredClone(d);
  const p=availablePosition(d.graph,d.editorState.positions,component,{x:10,y:20});
  const next=structuredClone(d);next.graph.nodes.push({id:'new',kind:component.kind,version:'2.0.0',config:defaultConfig(component.kind)});next.editorState.positions.new=p;
  const boxes=canvasBounds(next.graph,next.editorState.positions), added=boxes.at(-1)!;
  expect(boxes.slice(0,-1).every(r=>added.x+added.width<=r.x||added.x>=r.x+r.width||added.y+added.height<=r.y||added.y>=r.y+r.height)).toBe(true);expect(d).toEqual(old);
  const arranged={...d,editorState:{...d.editorState,positions:arrangeCanvas(d.graph,d.editorState.positions)}},history=new CanvasHistory();history.record(d,arranged);expect(arranged.graph).toBe(d.graph);expect(history.undo(arranged)).toEqual(d);
});
it('reconnect atomically removes occupied input and its curve/selection while preserving unrelated metadata and v2 points',()=>{
  const d=fixture();d.graph.edges=[{id:'old',kind:'data',from:{nodeId:'a',port:'text'},to:{nodeId:'b',port:'text'}},{id:'moving',kind:'data',from:{nodeId:'b',port:'text'},to:{nodeId:'c',port:'text'}}];d.editorState.edgeCurves={old:[{x:1,y:2}],moving:Array.from({length:8},(_,i)=>({x:i*10,y:400}))};d.editorState.selectedEdgeIds=['old','moving'];
  expect(parseCanvasDocument(JSON.parse(JSON.stringify(d)))).toEqual(d);
  const next=connectDocument(d,{...d.graph.edges[1]!,to:{nodeId:'b',port:'text'}},'moving');
  expect(next.graph.edges.map(e=>e.id)).toEqual(['moving']);expect(next.editorState.edgeCurves).toEqual({moving:d.editorState.edgeCurves.moving});expect(next.editorState.selectedEdgeIds).toEqual(['moving']);expect(d.graph.edges).toHaveLength(2);
});

it('auto-pan is nonzero only at interior edges and stops at every exterior boundary', async () => {
  const { surfacePanVelocity, insideSurface } = await import('./gestures');
  const bounds = { left: 200, right: 1000, top: 100, bottom: 800 };
  for (const point of [{ x: 199, y: 400 }, { x: 1000, y: 400 }, { x: 500, y: 99 }, { x: 500, y: 800 }]) {
    expect(insideSurface(point, bounds)).toBe(false);
    expect(surfacePanVelocity(point, bounds)).toEqual({ x: 0, y: 0 });
  }
  expect(surfacePanVelocity({ x: 201, y: 400 }, bounds).x).toBeGreaterThan(0);
  expect(surfacePanVelocity({ x: 999, y: 400 }, bounds).x).toBeLessThan(0);
  expect(surfacePanVelocity({ x: 500, y: 400 }, bounds)).toEqual({ x: 0, y: 0 });
});

it('reports colliding side sockets and clears the warning on a compact arranged graph at every editing zoom', () => {
  const d = fixture();
  for (const zoom of [0.5, 0.65, 0.8, 1.5]) {
    const projected = projectNodes(d.graph, {}, true, zoom), target = portTargetSize(zoom);
    const arranged = arrangeCanvas(d.graph, d.editorState.positions, projected);
    expect(hasCrowdedPorts(canvasBounds(d.graph, arranged, projected), projected, target)).toBe(false);
    const touching = { ...arranged, b: { ...arranged.a!, x: arranged.a!.x + projected.get('a')!.width } };
    expect(hasCrowdedPorts(canvasBounds(d.graph, touching, projected), projected, target)).toBe(true);
  }
});
