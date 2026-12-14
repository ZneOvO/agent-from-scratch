import type { CanvasEdge, CanvasEndpoint, CanvasGraph, CanvasPort, CanvasEditorState } from '@agent-learning/contracts';
import { canvasConnectionError, canvasPort } from '../../../../../packages/capabilities/src';
import { projectNodes, nodePortAnchor } from './geometry';
import type { CanvasPoint, GeometryMap } from './geometry';

export type SelectedPort = CanvasEndpoint & { direction: CanvasPort['direction'] };
export interface ConnectionDraft { fixed: SelectedPort; moving: CanvasPort['direction']; replacing?: string; edgeId?: string }
export interface SnapTarget { endpoint: SelectedPort; point: CanvasPoint; distance: number }
export function draftEdge(graph: CanvasGraph, draft: ConnectionDraft, moving: SelectedPort, id = 'preview'): CanvasEdge {
  const from = draft.moving === 'output' ? moving : draft.fixed, to = draft.moving === 'input' ? moving : draft.fixed;
  return { id, kind: canvasPort(graph, from, 'output')?.type === 'control' ? 'control' : 'data', from: { nodeId: from.nodeId, port: from.port }, to: { nodeId: to.nodeId, port: to.port } };
}
export function endpointPoint(graph: CanvasGraph, positions: CanvasEditorState['positions'], endpoint: SelectedPort, projection: GeometryMap = projectNodes(graph)) {
  const index=graph.nodes.findIndex(n=>n.id===endpoint.nodeId), node=graph.nodes[index];
  return node && nodePortAnchor(positions[node.id] ?? { x:40+index*280,y:40 }, projection.get(node.id)!,endpoint.port,endpoint.direction);
}
const same = (a: SelectedPort, b: SelectedPort) => a.nodeId===b.nodeId && a.port===b.port && a.direction===b.direction;
/** Screen-pixel tolerance; an explicitly hit incompatible socket vetoes nearby alternatives. */
export function closestCompatiblePort(graph: CanvasGraph, positions: CanvasEditorState['positions'], draft: ConnectionDraft, point: CanvasPoint, zoom: number, direct?: SelectedPort, previous?: SelectedPort, projection: GeometryMap = projectNodes(graph)): { target: SnapTarget | null; rejected: boolean } {
  const matches=(endpoint:SelectedPort)=>endpoint.direction===draft.moving && !canvasConnectionError(graph,draftEdge(graph,draft,endpoint));
  const candidate=(endpoint:SelectedPort):SnapTarget|undefined=>{const anchor=endpointPoint(graph,positions,endpoint,projection);return anchor?{endpoint,point:anchor,distance:Math.hypot(anchor.x-point.x,anchor.y-point.y)*zoom}:undefined;};
  if(direct){if(!matches(direct))return{target:null,rejected:true};return{target:candidate(direct)??null,rejected:false};}
  const found=graph.nodes.flatMap(n=>(projection.get(n.id)?.ports??[]).filter(p=>p.direction===draft.moving).map(p=>({nodeId:n.id,port:p.name,direction:p.direction}))).filter(matches).map(candidate).filter((v):v is SnapTarget=>Boolean(v)&&v!.distance<=28).sort((a,b)=>a.distance-b.distance||a.endpoint.nodeId.localeCompare(b.endpoint.nodeId)||a.endpoint.port.localeCompare(b.endpoint.port));
  const nearest=found[0];
  if(previous && matches(previous)){const prior=candidate(previous);if(prior&&prior.distance<=33&&(!nearest||same(prior.endpoint,nearest.endpoint)||prior.distance-nearest.distance<5))return{target:prior,rejected:false};}
  return{target:nearest??null,rejected:false};
}
export function elementPort(element: Element | null): SelectedPort | undefined {
  const handle=element?.closest('.canvas-port')?.querySelector<HTMLElement>('[data-port]');
  const nodeId=handle?.dataset.nodeid, port=handle?.dataset.handleid;
  return nodeId&&port?{nodeId,port,direction:handle.classList.contains('source')?'output':'input'}:undefined;
}

export interface SurfaceBounds { left: number; right: number; top: number; bottom: number }
export function insideSurface(point: CanvasPoint, bounds: SurfaceBounds | undefined) {
  return Boolean(bounds && point.x >= bounds.left && point.x < bounds.right && point.y >= bounds.top && point.y < bounds.bottom);
}
/** Auto-pan is defined only INSIDE the actual surface. The caller cancels its RAF outside. */
export function surfacePanVelocity(point: CanvasPoint, bounds: SurfaceBounds | undefined): CanvasPoint {
  if (!bounds || !insideSurface(point, bounds)) return { x: 0, y: 0 };
  const edge = 40, speed = 12;
  const axis = (p: number, low: number, high: number) => p < low + edge ? speed * (1 - (p - low) / edge) : p > high - edge ? -speed * (1 - (high - p) / edge) : 0;
  return { x: axis(point.x, bounds.left, bounds.right), y: axis(point.y, bounds.top, bounds.bottom) };
}
