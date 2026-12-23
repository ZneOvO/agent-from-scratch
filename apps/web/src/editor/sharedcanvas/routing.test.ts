import { expect, it } from 'vitest';
import { CanvasGraphSchema } from '@agent-learning/contracts';
import { canvasConnectionError } from '../../../../../packages/capabilities/src';
import { insertRoutePoint, routeCanvas, visibleCurve } from './routing';
import { segmentCrossesBox } from './curves';
import type { CanvasPoint } from './geometry';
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
/** How much of one wire runs on top of another: samples away from both ends that sit within 2px of it. */
function merged(a:CanvasPoint[],b:CanvasPoint[]) {
  let length=0;const near=(p:CanvasPoint)=>b.some((q,i)=>{const r=b[i+1];if(!r)return false;const dx=r.x-q.x,dy=r.y-q.y,t=Math.max(0,Math.min(1,((p.x-q.x)*dx+(p.y-q.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(q.x+dx*t-p.x,q.y+dy*t-p.y)<2;});
  for(let i=1;i<a.length;i++)if(near(a[i-1]!)&&near(a[i]!))length+=Math.hypot(a[i]!.x-a[i-1]!.x,a[i]!.y-a[i-1]!.y);return length;
}
it('routes the exact frozen 13/19 reference without intersecting any component, including its loop-backs',()=>{
  const document=referenceDocument();expect(document.graph.nodes).toHaveLength(13);expect(document.graph.edges.filter(e=>e.kind==='data')).toHaveLength(12);expect(document.graph.edges.filter(e=>e.kind==='control')).toHaveLength(7);const result=assertClear(document);expect(routeCanvas(document.graph,document.editorState)).toEqual(result);
});
it('routes a 30-node / 60-edge type-correct graph and explicit arrangement without modifying semantics',()=>{
  const document=extendedDocument();const before=structuredClone(document.graph);assertClear(document);document.editorState.positions=arrangeCanvas(document.graph,document.editorState.positions);assertClear(document);expect(document.graph).toEqual(before);
});
it('separates the three independent inputs to compose instead of drawing false merged trunks',()=>{
  const d=referenceDocument(),result=assertClear(d),routes=['data-0','data-1','data-2'].map(id=>result.edges.get(id)!.points);
  for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++)expect(merged(routes[i]!,routes[j]!),`input ${i}/${j} drawn on top of each other`).toBeLessThan(40);
});
it('bounds computation for the 128/512 schema limit, retaining every edge',()=>{
  const document=extendedDocument(128,512);CanvasGraphSchema.parse(document.graph);const started=performance.now();const result=routeCanvas(document.graph,document.editorState);expect(result.edges.size).toBe(512);expect(result.expansions).toBeLessThanOrEqual(32000);expect(performance.now()-started).toBeLessThan(5000);
});
it('bounds A* work in a staggered maximum graph rather than only exercising clear straight channels',()=>{
  const document=extendedDocument(128,512);for(const [id,p] of Object.entries(document.editorState.positions))document.editorState.positions[id]={...p,x:p.x+(Math.floor((p.y-60)/316)%2)*160};
  const started=performance.now(),result=routeCanvas(document.graph,document.editorState);expect(result.edges.size).toBe(512);expect(result.expansions).toBeGreaterThan(0);expect(result.expansions).toBeLessThanOrEqual(32000);expect(performance.now()-started).toBeLessThan(5000);expect([...result.edges.values()].filter(e=>e.degraded).every(e=>Boolean(e.reason))).toBe(true);
});
it('keeps manual constraints or visibly degrades on an overlapping user layout without moving anything',()=>{
  const document=referenceDocument();const before=structuredClone(document.editorState.positions);document.editorState.edgeCurves['data-0']=[{x:300,y:-80},{x:330,y:-80}];let result=routeCanvas(document.graph,document.editorState);expect(result.edges.get('data-0')!.degraded).toBe(false);expect(document.editorState.positions).toEqual(before);document.editorState.edgeCurves['data-0']=[{x:document.editorState.positions.llm!.x+30,y:document.editorState.positions.llm!.y+30}];result=routeCanvas(document.graph,document.editorState);expect(result.edges.get('data-0')!.degraded).toBe(true);expect(result.edges.size).toBe(19);expect(document.editorState.positions).toEqual(before);
});

it('is a smooth curve: level at both sockets, no corner anywhere, and one sweep when nothing is in the way', () => {
  const turn = (points: CanvasPoint[]) => points.slice(2).map((c, i) => { const a = points[i]!, b = points[i + 1]!; return Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y))); });
  for (const document of [referenceDocument(), extendedDocument()]) for (const [id, route] of routeCanvas(document.graph, document.editorState).edges) {
    expect(route.points[1]!.y, `${id} leaves level`).toBe(route.points[0]!.y); expect(route.points.at(-2)!.y, `${id} arrives level`).toBe(route.points.at(-1)!.y);
    // Neighbouring pieces share a tangent: control point, joint, control point lie on one line.
    for (let i = 3; i + 1 < route.curve.length; i += 3) { const [a, b, c] = [route.curve[i - 1]!, route.curve[i]!, route.curve[i + 1]!]; expect(turn([a, b, c])[0], `${id} joint ${i / 3}`).toBeLessThan(0.02); }
  }
  const pair = referenceDocument(); pair.graph.nodes = pair.graph.nodes.filter(n => ['user', 'compose'].includes(n.id)); pair.graph.edges = pair.graph.edges.filter(e => e.from.nodeId === 'user' && e.to.nodeId === 'compose'); pair.graph.entryNodeId = null;
  expect(routeCanvas(pair.graph, pair.editorState).edges.get('data-0')!.curve).toHaveLength(10);
});

it('goes back through the gap between two rows instead of circling the whole canvas, and passes through manual points', () => {
  const d = referenceDocument(); d.graph.nodes = d.graph.nodes.filter(n => ['llm', 'output'].includes(n.id)); d.graph.entryNodeId = null;
  d.graph.edges = [{ id: 'answer', kind: 'data', from: { nodeId: 'llm', port: 'text' }, to: { nodeId: 'output', port: 'text' } }]; d.editorState.positions = { llm: { x: 0, y: 0 }, output: { x: 20, y: 400 } };
  // Cards almost touching, side by side: still one plain wire, not a warning.
  for (const gap of [8, 14, 20, 40, 120]) { const width = routeCanvas(d.graph, d.editorState).bounds[0]!.width, close = routeCanvas(d.graph, { ...d.editorState, positions: { llm: { x: 0, y: 0 }, output: { x: width + gap, y: 0 } } }).edges.get('answer')!; expect(close.degraded, `${gap}px apart`).toBe(false); expect(close.curve).toHaveLength(10); }
  const { edges, bounds } = routeCanvas(d.graph, d.editorState), points = edges.get('answer')!.points, [top, below] = bounds;
  expect(edges.get('answer')!.degraded).toBe(false); expect(Math.min(...points.map(p => p.y))).toBeGreaterThan(top!.y); expect(Math.max(...points.map(p => p.y))).toBeLessThan(below!.y + below!.height);
  const manual = [{ x: 420, y: 250 }, { x: -80, y: 300 }]; d.editorState.edgeCurves.answer = manual;
  const bent = routeCanvas(d.graph, d.editorState).edges.get('answer')!; expect(bent.degraded).toBe(false);
  for (const point of manual) expect(bent.points.some(p => Math.hypot(p.x - point.x, p.y - point.y) < 0.01)).toBe(true);
  expect(insertRoutePoint(manual, bent.points, { x: 170, y: 270 })).toEqual([manual[0], { x: 170, y: 270 }, manual[1]]);
});

it('starts continuously at the actual socket and leaves two screen pixels before the input, preserving logical routes/manual controls', () => {
  const document = referenceDocument();
  document.editorState.edgeCurves['data-0'] = [{ x: 300, y: -80 }, { x: 330, y: -80 }];
  const before = structuredClone(document), result = routeCanvas(document.graph, document.editorState);
  for (const zoom of [0.8, 1, 1.5, 2]) for (const edge of result.edges.values()) {
    const logical = structuredClone(edge.curve), visible = visibleCurve(edge.curve, zoom), tip = visible.curve.at(-1)!, socket = edge.curve.at(-1)!;
    expect((socket.x - tip.x - 5 - 0.8) * zoom).toBeCloseTo(2);
    expect(visible.curve[0]!.x - edge.curve[0]!.x).toBeCloseTo(5);
    expect(tip.y).toBeCloseTo(socket.y);
    expect(visible.path).not.toBe(edge.path);
    expect(edge.curve).toEqual(logical);
  }
  expect(document).toEqual(before);
  expect(visibleCurve([{ x: 0, y: 0 }, { x: 0.3, y: 0 }, { x: 0.6, y: 0 }, { x: 1, y: 0 }], 0.8).path).toBe('');
});

it('rendering all editing zooms leaves the document, historical bounds and actual method revision unchanged', async () => {
  const document = referenceDocument(), before = structuredClone(document);
  const method = await createMethodRevision('build-loop', document.graph, [], {}, limits);
  for (const zoom of [0.8, 1, 1.5, 2]) for (const route of routeCanvas(document.graph, document.editorState).edges.values()) visibleCurve(route.curve, zoom);
  expect(document).toEqual(before);
  expect(await createMethodRevision('build-loop', document.graph, [], {}, limits)).toEqual(method);
});
