import type { CanvasEdge, CanvasEndpoint, CanvasGraph, CanvasPort, CanvasEditorState } from '@agent-learning/contracts';
import { canvasConnectionError, canvasPort } from '../../../../../packages/capabilities/src';
import { projectNodes, nodePortAnchor } from './geometry';
import type { CanvasPoint, GeometryMap } from './geometry';

export type SelectedPort = CanvasEndpoint & { direction: CanvasPort['direction'] };
export interface ConnectionDraft { fixed: SelectedPort; moving: CanvasPort['direction']; replacing?: string; edgeId?: string }
/** 一个口的名字，查“哪些不能改”用。 */
export const portKey = ({ nodeId, port }: CanvasEndpoint) => `${nodeId}:${port}`;
/**
 * 一个口是哪一种、一根线能不能接。不给就照组件自己的规矩。
 * 画布上有模块的时候由画布给：模块的口也算口，里外还要各接各的。
 */
export interface WireRules { type(endpoint: CanvasEndpoint, direction: CanvasPort['direction']): CanvasPort['type'] | undefined; error(edge: CanvasEdge): string | null }
export const plainRules = (graph: CanvasGraph): WireRules => ({ type: (endpoint, direction) => canvasPort(graph, endpoint, direction)?.type, error: edge => canvasConnectionError(graph, edge) });
export interface SnapTarget { endpoint: SelectedPort; point: CanvasPoint; distance: number }
export function draftEdge(graph: CanvasGraph, draft: ConnectionDraft, moving: SelectedPort, id = 'preview', rules: WireRules = plainRules(graph)): CanvasEdge {
  const from = draft.moving === 'output' ? moving : draft.fixed, to = draft.moving === 'input' ? moving : draft.fixed;
  return { id, kind: rules.type(from, 'output') === 'control' ? 'control' : 'data', from: { nodeId: from.nodeId, port: from.port }, to: { nodeId: to.nodeId, port: to.port } };
}
export function endpointPoint(graph: CanvasGraph, positions: CanvasEditorState['positions'], endpoint: SelectedPort, projection: GeometryMap = projectNodes(graph)) {
  const index=graph.nodes.findIndex(n=>n.id===endpoint.nodeId), node=graph.nodes[index];
  return node && nodePortAnchor(positions[node.id] ?? { x:40+index*280,y:40 }, projection.get(node.id)!,endpoint.port,endpoint.direction);
}
/** How near the pointer must come, in screen pixels, and how far it may drift before a caught port lets go. */
export const SNAP_PX = 36, HOLD_PX = 46;
const same = (a: SelectedPort, b: SelectedPort) => a.nodeId===b.nodeId && a.port===b.port && a.direction===b.direction;
/** Screen-pixel tolerance; an explicitly hit incompatible socket vetoes nearby alternatives.
 * Anywhere on a card also counts: the wire goes to that card's nearest free port that fits. Replacing a wire still takes aim.
 * Components folded into one group share its card, so the whole card counts for each of them.
 * fixed：这几个收数据的口不能改，不往上吸。fanIn：执行线的入口能收好几根，已经接着线也算空着。 */
export function closestCompatiblePort(graph: CanvasGraph, positions: CanvasEditorState['positions'], draft: ConnectionDraft, point: CanvasPoint, zoom: number, direct?: SelectedPort, previous?: SelectedPort, projection: GeometryMap = projectNodes(graph), { fixed, fanIn = false, rules = plainRules(graph) }: { fixed?: ReadonlySet<string>; fanIn?: boolean; rules?: WireRules } = {}): { target: SnapTarget | null; rejected: boolean } {
  const matches=(endpoint:SelectedPort)=>endpoint.direction===draft.moving && !(endpoint.direction==='input'&&fixed?.has(portKey(endpoint))) && !rules.error(draftEdge(graph,draft,endpoint,'preview',rules));
  const candidate=(endpoint:SelectedPort):SnapTarget|undefined=>{const anchor=endpointPoint(graph,positions,endpoint,projection);return anchor?{endpoint,point:anchor,distance:Math.hypot(anchor.x-point.x,anchor.y-point.y)*zoom}:undefined;};
  if(direct){if(!matches(direct))return{target:null,rejected:true};return{target:candidate(direct)??null,rejected:false};}
  const areas=new Map(graph.nodes.flatMap((node,index)=>{const body=projection.get(node.id)?.body,at=positions[node.id]??{x:40+index*280,y:40};return body?[[node.id,{x:at.x+body.x,y:at.y+body.y,width:body.width,height:body.height}] as const]:[];}));
  const together=(a:string,b:string)=>{const one=areas.get(a),two=areas.get(b);return a===b||Boolean(one&&two&&one.x===two.x&&one.y===two.y&&one.width===two.width&&one.height===two.height);};
  const top=[...areas].findLast(([id,area])=>!together(id,draft.fixed.nodeId)&&point.x>=area.x&&point.x<=area.x+area.width&&point.y>=area.y&&point.y<=area.y+area.height)?.[0];
  const under=(id:string)=>top!==undefined&&together(id,top);
  const free=(endpoint:SelectedPort)=>endpoint.direction==='output'||fanIn&&rules.type(endpoint,'input')==='control'||!graph.edges.some(edge=>edge.id!==draft.replacing&&edge.to.nodeId===endpoint.nodeId&&edge.to.port===endpoint.port);
  const all=graph.nodes.flatMap(n=>(projection.get(n.id)?.ports??[]).filter(p=>p.direction===draft.moving).map(p=>({nodeId:n.id,port:p.name,direction:p.direction}))).filter(matches).map(candidate).filter((v):v is SnapTarget=>Boolean(v)).sort((a,b)=>a.distance-b.distance||a.endpoint.nodeId.localeCompare(b.endpoint.nodeId)||a.endpoint.port.localeCompare(b.endpoint.port));
  const nearest=all.find(v=>v.distance<=SNAP_PX)??all.find(v=>under(v.endpoint.nodeId)&&free(v.endpoint));
  if(previous && matches(previous)){const prior=candidate(previous);if(prior&&(prior.distance<=HOLD_PX||under(previous.nodeId)&&free(previous))&&(!nearest||same(prior.endpoint,nearest.endpoint)||prior.distance-nearest.distance<5))return{target:prior,rejected:false};}
  return{target:nearest??null,rejected:false};
}
export function elementPort(element: Element | null): SelectedPort | undefined {
  const port=element?.closest<HTMLElement>('.canvas-port'), handle=port?.querySelector<HTMLElement>('[data-port]');
  // 组卡片上露出的口：接的是组里那个真组件的端口。
  if(handle&&port?.dataset.member&&port.dataset.memberPort)return{nodeId:port.dataset.member,port:port.dataset.memberPort,direction:handle.classList.contains('source')?'output':'input'};
  const nodeId=handle?.dataset.nodeid, name=handle?.dataset.handleid;
  return nodeId&&name?{nodeId,port:name,direction:handle.classList.contains('source')?'output':'input'}:undefined;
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
