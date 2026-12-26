// 第十一关毕业作品卡：照毕业时的方案自动画，学习者不用排版。细案第十三节。
// 只用来展示，方案不能从图片里读回来。不写 key、服务地址、记忆的内容、站长说的话：这里只收得到名字和数，收不到这些。
// 画成 SVG 字符串；“存成图片”在浏览器里把 SVG 画到 canvas 上存成 PNG，下载到本机，不上传，不加新依赖。
import { PERMISSION_MODE_INFO, PERMISSION_PORT } from '@agent-learning/contracts';
import type { DraftSolution, SolutionSpec } from '@agent-learning/contracts';
import { permissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { delegateToolEnabled, rosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import { toolLabel } from '../level-10/helper-runs';
import { cardDiagram, DIAGRAM_TEXT, layoutDiagram } from './card-diagram';
import type { CardDiagram } from './card-diagram';

/** 交付三份里一份的结果。 */
export type CardDelivery = { station: string; result: '成功' | '失败' | '未完成' };
/** 卡上要画的全部东西。 */
export interface WorkCardFacts {
  /** 接线页收好模块以后外面那一层。 */
  diagram: CardDiagram;
  tools: string[];
  helpers: { name: string; keys: string[] }[];
  /** 权限：档位和规则条数。没接是 null。 */
  gate: { mode: string; rules: number } | null;
  notebook: boolean;
  /** 十一关，按顺序；passedAt 是通关那天（YYYY-MM-DD），没通关是 null。 */
  levels: { title: string; passedAt: string | null }[];
  delivery: CardDelivery[];
  /** 用的模型：服务商和模型名。 */
  model: { provider: string; model: string } | null;
}

/** 收进来的连接只认服务商和模型名两项，别的（地址、key、参数）就算传进来也不读。 */
export interface CardConnection { provider: string; model: string }
type Solution = SolutionSpec | DraftSolution;
const flowOf = (solution: Solution) => solution.agents[0]?.flow ?? { entryNodeId: '', nodes: [], edges: [] };

/** 本地日期写成 YYYY-MM-DD。 */
export function cardDate(at: string | null): string | null {
  if (!at) return null;
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** 从毕业时的方案和成绩里读出卡上要画的东西。 */
export function workCardFacts(input: { solution: Solution; levels: readonly { title: string; passedAt: string | null }[]; delivery: readonly CardDelivery[]; connection: CardConnection | null }): WorkCardFacts {
  const { solution } = input, flow = flowOf(solution), placement = rosterPlacement(solution);
  const helpers = delegateToolEnabled(solution as SolutionSpec) ? placement.roster.helpers.map(card => ({ name: card.name, keys: card.keys.map(toolLabel) })) : [];
  // 权限接没接照连线看：Tool Use 2.1.0 和第十关的 2.2.0 都收“权限”。
  const gate = permissionPlacement(solution), gateWired = gate.nodeId !== null && !gate.invalid && flow.nodes.some(node => node.kind === 'tools.execute' && node.inputs[PERMISSION_PORT]?.kind === 'output' && (node.inputs[PERMISSION_PORT] as { nodeId: string }).nodeId === gate.nodeId);
  const settings = gateWired ? gate.settings : null;
  const memory = flow.nodes.filter(node => node.kind === 'memory.notes').map(node => node.id);
  const notebook = memory.length > 0 && flow.nodes.some(node => Object.values(node.inputs).some(ref => ref.kind === 'output' && memory.includes(ref.nodeId)));
  return {
    diagram: cardDiagram(solution as DraftSolution),
    tools: placement.tools.map(toolLabel), helpers,
    gate: settings ? { mode: PERMISSION_MODE_INFO[settings.mode].label, rules: settings.rules.length } : null,
    notebook, levels: input.levels.map(level => ({ title: level.title, passedAt: cardDate(level.passedAt) })), delivery: [...input.delivery],
    model: input.connection ? { provider: input.connection.provider, model: input.connection.model } : null,
  };
}

// ---- 画 ----

export const CARD_SIZE = Object.freeze({ width: 960, height: 640 });
const DIAGRAM = Object.freeze({ x: 32, y: 96, width: 540, height: 340 });
const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const clip = (text: string, max: number) => [...text].length > max ? `${[...text].slice(0, max - 1).join('')}…` : text;
const text = (x: number, y: number, value: string, attributes = '') => `<text x="${x}" y="${y}"${attributes ? ` ${attributes}` : ''}>${escape(value)}</text>`;

/** 模块卡的颜色，和接线页里那四种一样：边、底、字。 */
const MODULE_COLORS: Readonly<Record<string, readonly [string, string, string]>> = { blue: ['#2f7dd1', '#e3eefa', '#1f5fa8'], orange: ['#d9730d', '#fdf1e3', '#a85608'], green: ['#0f9d76', '#e7f6f1', '#0b7a5c'], purple: ['#7a5af8', '#efebfe', '#5b3fd0'] };
/** 接线图：排好、走好线的那张（card-diagram.ts）整张放进图框，放不下就缩小。 */
function diagramSvg(diagram: CardDiagram): string {
  if (!diagram.nodes.length) return text(DIAGRAM.x + 16, DIAGRAM.y + 40, '方案里还没有组件。', 'class="muted"');
  const { font, line, pad } = DIAGRAM_TEXT, map = layoutDiagram(diagram, (DIAGRAM.height - 20) / DIAGRAM.width), scale = Math.min(1, DIAGRAM.width / map.width, DIAGRAM.height / map.height);
  const x = DIAGRAM.x + (DIAGRAM.width - map.width * scale) / 2 - map.x * scale, y = DIAGRAM.y + (DIAGRAM.height - map.height * scale) / 2 - map.y * scale;
  const wires = map.wires.map(wire => { const end = wire.points.at(-1)!; return `<g class="${wire.kind === 'control' ? 'wire run' : 'wire'}"><path d="${wire.path}"/><path d="M0 0L-7 -3L-7 3Z" transform="translate(${end.x.toFixed(1)} ${end.y.toFixed(1)}) rotate(${wire.angle.toFixed(1)})" class="arrow"/></g>`; });
  const boxes = map.boxes.map(box => {
    const [edge, soft, ink] = MODULE_COLORS[box.color ?? ''] ?? [], center = box.x + box.width / 2, at = (row: number) => box.y + pad + line * row + font - 0.5;
    const name = box.lines.map((value, row) => text(center, at(row), value, `text-anchor="middle" style="font-size:${font}px${ink ? `;font-weight:600;fill:${ink}` : ''}"`)).join('');
    return `<g data-card="${escape(box.id)}"><rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.width}" height="${box.height}" rx="6" class="node"${edge ? ` style="fill:${soft};stroke:${edge}"` : ''}/>${name}${box.note ? text(center, at(box.lines.length), box.note, `text-anchor="middle" style="font-size:${font - 2}px;fill:${ink}"`) : ''}</g>`;
  });
  return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})">${wires.join('')}${boxes.join('')}</g>`;
}

/** 右边一栏：工具、帮手、权限、记忆。 */
function sideSvg(facts: WorkCardFacts): string {
  const x = 604, out: string[] = [];
  let y = 112;
  const heading = (value: string) => { out.push(text(x, y, value, 'class="label"')); y += 22; };
  const line = (value: string, attributes = '') => { out.push(text(x, y, clip(value, 24), attributes)); y += 20; };
  heading('工具');
  if (facts.tools.length) for (let index = 0; index < facts.tools.length; index += 3) line(facts.tools.slice(index, index + 3).join('、')); else line('没有', 'class="muted"');
  y += 8; heading('帮手');
  if (facts.helpers.length) facts.helpers.forEach(helper => line(`「${helper.name}」${helper.keys.length ? helper.keys.join('、') : '没有钥匙'}`)); else line('没有', 'class="muted"');
  y += 8; heading('权限');
  line(facts.gate ? `${facts.gate.mode} · ${facts.gate.rules} 条规则` : '没接', facts.gate ? '' : 'class="muted"');
  y += 8; heading('记忆');
  line(facts.notebook ? '接了' : '没接', facts.notebook ? '' : 'class="muted"');
  return out.join('');
}

/** 下面一栏：十一关的通关日期、交付三份的结果、用的模型。 */
function footSvg(facts: WorkCardFacts): string {
  const out: string[] = [], top = 470, width = (CARD_SIZE.width - 64) / Math.max(1, facts.levels.length);
  facts.levels.forEach((level, index) => {
    const x = 32 + index * width + width / 2;
    out.push(`<circle cx="${x.toFixed(1)}" cy="${top + 18}" r="15" class="${level.passedAt ? 'stamp' : 'stamp empty'}"/>`);
    out.push(text(x, top + 23, String(index + 1), 'text-anchor="middle" font-size="13" class="stamp-number"'));
    out.push(text(x, top + 52, level.passedAt ? level.passedAt.slice(5) : '没通关', 'text-anchor="middle" font-size="11" class="muted"'));
  });
  const delivery = facts.delivery.length ? facts.delivery.map(item => `${item.station} ${item.result}`).join(' · ') : '还没交付';
  out.push(text(32, 568, '交付三份', 'class="label"'), text(120, 568, delivery));
  out.push(text(32, 600, '模型', 'class="label"'), text(120, 600, facts.model ? `${clip(facts.model.provider, 30)} · ${clip(facts.model.model, 40)}` : '没写', facts.model ? '' : 'class="muted"'));
  return out.join('');
}

/** 整张卡的 SVG。样式写在卡里，存成图片时也是这个样子。 */
export function workCardSvg(facts: WorkCardFacts, title = '驿站员工 · 毕业作品卡'): string {
  const { width, height } = CARD_SIZE;
  const style = 'text{font-family:"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif;font-size:14px;fill:#1f2328}.title{font-size:22px;font-weight:600}.label{font-weight:600;fill:#59636e}.muted{fill:#8c959f}.node{fill:#f6f8fa;stroke:#8c959f}.wire path{fill:none;stroke:#7f97b2;stroke-width:1.3}.wire .arrow{fill:#7f97b2;stroke:none}.run path{stroke:#8d74f5}.run .arrow{fill:#8d74f5}.stamp{fill:#fbe3e3;stroke:#c0392b;stroke-width:1.5}.stamp.empty{fill:#f6f8fa;stroke:#d0d7de}.stamp-number{fill:#c0392b;font-weight:600}.frame{fill:#ffffff;stroke:#d0d7de}';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(title)}">`,
    `<style>${style}</style>`,
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" class="frame"/>`,
    text(32, 52, title, 'class="title"'),
    text(32, 84, '接线图', 'class="label"'),
    `<rect x="${DIAGRAM.x - 8}" y="${DIAGRAM.y - 6}" width="${DIAGRAM.width + 16}" height="${DIAGRAM.height + 12}" rx="8" fill="none" stroke="#eaeef2"/>`,
    diagramSvg(facts.diagram), sideSvg(facts),
    `<line x1="32" y1="452" x2="${width - 32}" y2="452" stroke="#eaeef2"/>`,
    footSvg(facts),
    '</svg>',
  ].join('');
}

/** 卡当图片用的地址，页面上看的和存成图片的是同一张。只能用 data:，页面的安全策略不许图片用 blob:（vite.config.ts 的 img-src）。 */
export const cardSource = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
/** 把卡画到 canvas 上，转成 PNG。只在浏览器里用。 */
export async function workCardPng(svg: string, scale = 2): Promise<Blob> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('卡画不出来。')); image.src = cardSource(svg); });
  const canvas = document.createElement('canvas');
  canvas.width = CARD_SIZE.width * scale; canvas.height = CARD_SIZE.height * scale;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('这个浏览器画不了图片。');
  context.scale(scale, scale); context.drawImage(image, 0, 0);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('存不成图片。')), 'image/png'));
}

/** 下载到本机。 */
export function saveCard(blob: Blob, name = '毕业作品卡.png'): void {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
