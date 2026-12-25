import type { CanvasGraph, CanvasPort, CanvasEditorState } from '@agent-learning/contracts';
import { CANVAS_COMPONENTS } from '../../../../../packages/capabilities/src';
import { portName, portTaught } from './visual-model';
import { editableZoom } from './viewport';

export const PORT_TARGET_PX = 24;
export const NODE_WIDTH = 264;
export interface CanvasPoint { x: number; y: number }
export type PortAnchor = CanvasPoint & CanvasPort;
export interface NodeGeometry {
  width: number; height: number; bodyHeight: number; headingHeight: number; labelInset: number;
  body: { x: number; y: number; width: number; height: number }; ports: PortAnchor[];
  /** 矮一点的卡：只有名字和端口，没有说明和状态条。 */
  slim?: true;
}
export type GeometryMap = ReadonlyMap<string, NodeGeometry>;
/** Conservative width of our Chinese and Latin UI strings in world pixels. */
function textWidth(value: string, size: number) {
  return Math.ceil(Array.from(value).reduce((sum, char) => sum + (char.codePointAt(0)! > 255 ? 1 : 0.63), 0) * size);
}
/** 端口从上到下排好：两边都贴着最下面一行往上排，最底下留状态条。foot 是状态条多高。 */
function cardGeometry(inputs: readonly CanvasPort[], outputs: readonly CanvasPort[], width: number, headingHeight: number, labelInset: number, pitch: number, foot = 31): NodeGeometry {
  const first = headingHeight + 6 + pitch / 2, rows = Math.max(1, inputs.length, outputs.length);
  const bodyHeight = headingHeight + 6 + rows * pitch + 6, height = bodyHeight + foot;
  const anchors = (group: readonly CanvasPort[]) => group.map((p, index) => ({
    ...p, x: p.direction === 'input' ? 0 : width, y: first + (rows - group.length + index) * pitch,
  }));
  return { width, height, bodyHeight, headingHeight, labelInset, body: { x: 0, y: 0, width, height }, ports: [...anchors(inputs), ...anchors(outputs)] };
}
/** 这几种摆得多，画矮一点：标题多高，底下不放状态条，留一点边。 */
const SLIM_KINDS: readonly string[] = ['round.append'], SLIM_HEADING = 50, SLIM_FOOT = 4;
/** 收起来的一叠（模块卡、以前随便合的组）：标题条多高，下面那排组件图标多高，最多画几个图标。 */
export const FOLDER_TITLE = 54, FOLDER_ICONS = 52, FOLDER_ICON_LIMIT = 7;
/** 标题条上名字以外的几样（文件夹、“几样”和空档）占多宽；一排几个图标占多宽。 */
const FOLDER_CHROME = 128, folderIcons = (count: number) => Math.min(count, FOLDER_ICON_LIMIT) * 38 + 28;
/** 组卡片的口叫“组件 · 端口”，分两行写：上面小字是哪个组件，下面是哪个端口。 */
export function groupPortParts(name: string): { owner: string; port: string } {
  const at = name.lastIndexOf(' · ');
  return at < 0 ? { owner: '', port: name } : { owner: name.slice(0, at), port: name.slice(at + 3) };
}
/** 收起的组卡片。口的字写全，不截断；名字太长才截。 */
export function groupGeometry(ports: readonly CanvasPort[], name: string, members: number, zoom = 0.8): NodeGeometry {
  const inputs = ports.filter(p => p.direction === 'input'), outputs = ports.filter(p => p.direction === 'output');
  const target = portTargetSize(Math.min(0.8, zoom)), labelInset = Math.max(18, Math.ceil(target / 2));
  const labelWidth = (group: readonly CanvasPort[]) => Math.max(0, ...group.map(p => { const { owner, port } = groupPortParts(p.name); return Math.max(textWidth(owner, 14), textWidth(port, 19)) + 8; }));
  const width = Math.max(NODE_WIDTH, labelWidth(inputs) + labelWidth(outputs) + 2 * labelInset + 24, Math.min(380, textWidth(name, 22) + FOLDER_CHROME), folderIcons(members));
  return cardGeometry(inputs, outputs, width, FOLDER_TITLE + FOLDER_ICONS, labelInset, Math.max(50, Math.ceil(target) + 2));
}
/** 模块卡：和收起的组一个样子，口上只写名字，一行一个。总留够一排图标的宽：往里添一张，卡不会跟着变宽。 */
export function moduleGeometry(ports: readonly CanvasPort[], name: string, zoom = 0.8, label: (port: CanvasPort) => string = port => port.name): NodeGeometry {
  const inputs = ports.filter(p => p.direction === 'input'), outputs = ports.filter(p => p.direction === 'output');
  const target = portTargetSize(Math.min(0.8, zoom)), labelInset = Math.max(18, Math.ceil(target / 2));
  const labelWidth = (group: readonly CanvasPort[]) => Math.max(0, ...group.map(p => textWidth(label(p), 19) + 8));
  const width = Math.max(NODE_WIDTH, labelWidth(inputs) + labelWidth(outputs) + 2 * labelInset + 16, textWidth(name, 22) + FOLDER_CHROME, folderIcons(FOLDER_ICON_LIMIT));
  return cardGeometry(inputs, outputs, width, FOLDER_TITLE + FOLDER_ICONS, labelInset, Math.max(38, Math.ceil(target) + 2));
}
/** 模块里面的输入块、输出块：一块一个口，插口在朝里的那一边。 */
export const MODULE_BLOCK_HEIGHT = 66;
export function moduleBlockGeometry(port: CanvasPort, label: string, tag: string): NodeGeometry {
  const height = MODULE_BLOCK_HEIGHT, width = Math.max(168, textWidth(label, 19) + 48, textWidth(tag, 14) + 40);
  return { width, height, bodyHeight: height, headingHeight: 26, labelInset: 18, body: { x: 0, y: 0, width, height }, ports: [{ ...port, x: port.direction === 'output' ? width : 0, y: 44 }] };
}
export function nodeGeometry(ports: readonly CanvasPort[], title = '', zoom = 0.8, kind?: string): NodeGeometry {
  // 做事的组件，“进入”“继续”排在端口的第一行。
  const byRow = (group: readonly CanvasPort[]) => [...group.filter(p => p.type === 'control'), ...group.filter(p => p.type !== 'control')];
  const inputs = byRow(ports.filter(p => p.direction === 'input')), outputs = byRow(ports.filter(p => p.direction === 'output'));
  const target = portTargetSize(Math.min(0.8, zoom)), pitch = Math.max(38, Math.ceil(target) + 2);
  const labelInset = Math.max(18, Math.ceil(target / 2));
  const labelWidth = (group: CanvasPort[]) => Math.max(0, ...group.map(p => textWidth(portName(kind, p.name), 19) + 8));
  const headingWidth = textWidth(title, 22) + 80;
  const width = Math.max(NODE_WIDTH, labelWidth(inputs) + labelWidth(outputs) + 2 * labelInset + 16, Math.min(334, headingWidth));
  if (kind && SLIM_KINDS.includes(kind)) return { ...cardGeometry(inputs, outputs, width, headingWidth > width ? 74 : SLIM_HEADING, labelInset, pitch, SLIM_FOOT), slim: true };
  const headingHeight = headingWidth > width ? 106 : 78;
  return cardGeometry(inputs, outputs, width, headingHeight, labelInset, pitch);
}
/** Connected control sockets remain exposed when unused control ports are collapsed.
 * With a level, data ports that level has not taught yet are collapsed the same way. */
export function projectNodes(graph: CanvasGraph, names: CanvasEditorState['displayNames'] = {}, controls = true, zoom = 0.8, level?: number): GeometryMap {
  const wired = new Set(graph.edges.flatMap(e => [JSON.stringify([e.from.nodeId, 'output', e.from.port]), JSON.stringify([e.to.nodeId, 'input', e.to.port])]));
  return new Map(graph.nodes.map(n => {
    const c = CANVAS_COMPONENTS.find(c => c.kind === n.kind);
    const ports = (c?.ports ?? []).filter(p => wired.has(JSON.stringify([n.id, p.direction, p.name])) || ((controls || p.type !== 'control') && portTaught(n.kind, p, level)));
    return [n.id, nodeGeometry(ports, names[n.id] || c?.title || n.kind, zoom, n.kind)];
  }));
}
/** Routing consumers add the node's position; these are never DOM/screen coordinates. */
export function nodePortAnchor(position: CanvasPoint, geometry: NodeGeometry, name: string, direction: CanvasPort['direction']): CanvasPoint | undefined {
  const port = geometry.ports.find(p => p.name === name && p.direction === direction);
  return port ? { x: position.x + port.x, y: position.y + port.y } : undefined;
}
/** Every allowed view has a 24 screen px target without moving logical anchors. */
export function portTargetSize(zoom: number) { return Math.ceil(PORT_TARGET_PX / editableZoom(zoom) * 64) / 64; }

/** Actual socket outer edge; state decoration stays inside it, never moves a wire. */
export const PORT_SOCKET_RADIUS = 5;
export const WIRE_SOCKET_GAP_PX = 2;
export const ARROW_STROKE_WIDTH = 1.6;
