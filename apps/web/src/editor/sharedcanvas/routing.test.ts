import { expect, it } from 'vitest';
import { CanvasGraphSchema } from '@agent-learning/contracts';
import { canvasConnectionError } from '../../../../../packages/capabilities/src';
import { routeCanvas, routeOverlapLength, segmentCrossesBox, visibleRoute } from './routing';
import { referenceDocument, extendedDocument } from './harness/interaction-fixtures';
import { arrangeCanvas } from './layout';
import { createMethodRevision } from '../../../../../packages/authoring/src';
import { limits } from './harness/fixture';
function assertClear(document:ReturnType<typeof referenceDocument>) {
  const result=routeCanvas(document.graph,document.editorState);
  expect(result.edges.size).toBe(document.graph.edges.length);
  for(const edge of document.graph.edges){expect(canvasConnectionError(document.graph,edge)).toBeNull();const route=result.edges.get(edge.id)!;expect(route.degraded,`${edge.id}: ${route.reason}`).toBe(false);for(let i=1;i<route.points.length;i++)for(const box of result.bounds){expect(segmentCrossesBox(route.points[i-1]!,route.points[i]!,box),`${edge.id} crosses ${box.id} segment ${i}`).toBe(false);}}
  return result;
}
it('routes the exact frozen 11/20 reference without intersecting any component, including external loop-back rails',()=>{
  const document=referenceDocument();expect(document.graph.nodes).toHaveLength(11);expect(document.graph.edges.filter(e=>e.kind==='data')).toHaveLength(13);expect(document.graph.edges.filter(e=>e.kind==='control')).toHaveLength(7);const result=assertClear(document);const back=result.edges.get('control-5')!;expect(back.points.some(p=>p.y<0||p.y>900)).toBe(true);expect(routeCanvas(document.graph,document.editorState)).toEqual(result);
});
it('routes a 30-node / 60-edge type-correct graph and explicit arrangement without modifying semantics',()=>{
  const document=extendedDocument();const before=structuredClone(document.graph);assertClear(document);document.editorState.positions=arrangeCanvas(document.graph,document.editorState.positions);assertClear(document);expect(document.graph).toEqual(before);
});
it('separates the three independent inputs to compose instead of drawing false merged trunks',()=>{
  const d=referenceDocument(),result=assertClear(d),routes=['data-0','data-1','data-2'].map(id=>result.edges.get(id)!.points);
  for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++)expect(routeOverlapLength(routes[i]!,[routes[j]!]),`input ${i}/${j} collinear overlap`).toBe(0);
});
it('bounds computation for the 128/512 schema limit, retaining every edge',()=>{
  const document=extendedDocument(128,512);CanvasGraphSchema.parse(document.graph);const started=performance.now();const result=routeCanvas(document.graph,document.editorState);expect(result.edges.size).toBe(512);expect(result.expansions).toBeLessThanOrEqual(32000);expect(performance.now()-started).toBeLessThan(5000);
});
it('bounds A* work in a staggered maximum graph rather than only exercising clear straight channels',()=>{
  const document=extendedDocument(128,512);for(const [id,p] of Object.entries(document.editorState.positions))document.editorState.positions[id]={...p,x:p.x+(Math.floor((p.y-60)/316)%2)*160};
  const started=performance.now(),result=routeCanvas(document.graph,document.editorState);expect(result.edges.size).toBe(512);expect(result.expansions).toBeGreaterThan(0);expect(result.expansions).toBeLessThanOrEqual(32000);expect(performance.now()-started).toBeLessThan(5000);expect([...result.edges.values()].filter(e=>e.degraded).every(e=>Boolean(e.reason))).toBe(true);
});
it('keeps manual constraints or visibly degrades on an overlapping user layout without moving anything',()=>{
  const document=referenceDocument();const before=structuredClone(document.editorState.positions);document.editorState.edgeCurves['data-0']=[{x:300,y:-80},{x:330,y:-80}];let result=routeCanvas(document.graph,document.editorState);expect(result.edges.get('data-0')!.degraded).toBe(false);expect(document.editorState.positions).toEqual(before);document.editorState.edgeCurves['data-0']=[{x:document.editorState.positions.llm!.x+30,y:document.editorState.positions.llm!.y+30}];result=routeCanvas(document.graph,document.editorState);expect(result.edges.get('data-0')!.degraded).toBe(true);expect(result.edges.size).toBe(20);expect(document.editorState.positions).toEqual(before);
});

it('starts continuously at the actual socket and leaves two screen pixels before the input, preserving logical routes/manual controls', () => {
  const document = referenceDocument();
  document.editorState.edgeCurves['data-0'] = [{ x: 300, y: -80 }, { x: 330, y: -80 }];
  const before = structuredClone(document), result = routeCanvas(document.graph, document.editorState);
  for (const zoom of [0.8, 1, 1.5, 2]) for (const edge of result.edges.values()) {
    const logical = structuredClone(edge.points), visible = visibleRoute(edge.points, zoom), tip = visible.points.at(-1)!, socket = edge.points.at(-1)!;
    expect((socket.x - tip.x - 5 - 0.8) * zoom).toBeCloseTo(2);
    expect(visible.points[0]!.x - edge.points[0]!.x).toBe(5);
    expect(tip.y).toBe(socket.y);
    expect(visible.path).not.toBe(edge.path);
    expect(edge.points).toEqual(logical);
  }
  expect(document).toEqual(before);
  expect(visibleRoute([{ x: 0, y: 0 }, { x: 1, y: 0 }], 0.8).path).toBe('');
});

it('rendering all editing zooms leaves the document, historical bounds and actual method revision unchanged', async () => {
  const document = referenceDocument(), before = structuredClone(document);
  const method = await createMethodRevision('build-loop', document.graph, [], {}, limits);
  for (const zoom of [0.8, 1, 1.5, 2]) for (const route of routeCanvas(document.graph, document.editorState).edges.values()) visibleRoute(route.points, zoom);
  expect(document).toEqual(before);
  expect(await createMethodRevision('build-loop', document.graph, [], {}, limits)).toEqual(method);
});
