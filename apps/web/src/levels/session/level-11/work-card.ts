// 第十一关毕业作品卡：照毕业时的方案自动画，学习者不用排版。细案第十三节。
// 只用来展示，方案不能从图片里读回来。不写 key、服务地址、小本子的内容、站长说的话：这里只收得到名字和数，收不到这些。
// 画成 SVG 字符串；“存成图片”在浏览器里把 SVG 画到 canvas 上存成 PNG，下载到本机，不上传，不加新依赖。
import { PERMISSION_MODE_INFO, PERMISSION_PORT } from '@agent-learning/contracts';
import type { DraftSolution, SolutionSpec } from '@agent-learning/contracts';
import { permissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { delegateToolEnabled, rosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import { componentNames } from '../../../editor/loop/names';
import { toolLabel } from '../level-10/helper-runs';

/** 交付三份里一份的结果。 */
export type CardDelivery = { station: string; result: '成功' | '失败' | '未完成' };
/** 卡上要画的全部东西。 */
export interface WorkCardFacts {
  diagram: { nodes: { id: string; name: string }[]; edges: { from: string; to: string }[] };
  tools: string[];
  helpers: { name: string; keys: string[] }[];
  /** 门禁：档位和规则条数。没接是 null。 */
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

/** 照接线页的顺序排组件；order 里没有的按方案里的顺序跟在后面。 */
function orderedNodes(solution: Solution, order: readonly string[]) {
  const nodes = flowOf(solution).nodes, names = componentNames(solution as DraftSolution);
  const known = order.filter(id => nodes.some(node => node.id === id));
  return [...known, ...nodes.map(node => node.id).filter(id => !known.includes(id))].map(id => ({ id, name: names[id] ?? id }));
}

/** 从毕业时的方案和成绩里读出卡上要画的东西。 */
export function workCardFacts(input: { solution: Solution; order?: readonly string[]; levels: readonly { title: string; passedAt: string | null }[]; delivery: readonly CardDelivery[]; connection: CardConnection | null }): WorkCardFacts {
  const { solution } = input, flow = flowOf(solution), placement = rosterPlacement(solution);
  const helpers = delegateToolEnabled(solution as SolutionSpec) && placement.wired ? placement.roster.helpers.map(card => ({ name: card.name, keys: card.keys.map(toolLabel) })) : [];
  // 门禁接没接照连线看：Tool Use 2.1.0 和第十关的 2.2.0 都收“权限”。
  const gate = permissionPlacement(solution), gateWired = gate.nodeId !== null && !gate.invalid && flow.nodes.some(node => node.kind === 'tools.execute' && node.inputs[PERMISSION_PORT]?.kind === 'output' && (node.inputs[PERMISSION_PORT] as { nodeId: string }).nodeId === gate.nodeId);
  const settings = gateWired ? gate.settings : null;
  const memory = flow.nodes.filter(node => node.kind === 'memory.notes').map(node => node.id);
  const notebook = memory.length > 0 && flow.nodes.some(node => Object.values(node.inputs).some(ref => ref.kind === 'output' && memory.includes(ref.nodeId)));
  return {
    diagram: { nodes: orderedNodes(solution, input.order ?? []), edges: flow.edges.map(edge => ({ from: edge.from, to: edge.to })).filter(edge => edge.from !== edge.to) },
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

/** 接线图：照接线页的顺序一列一列往下排，排满一列换下一列，缩到图框里。连线连组件中心。 */
function diagramSvg(diagram: WorkCardFacts['diagram']): string {
  const count = diagram.nodes.length;
  if (!count) return text(DIAGRAM.x + 16, DIAGRAM.y + 40, '方案里还没有组件。', 'class="muted"');
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * DIAGRAM.width / DIAGRAM.height / 2.4))), rows = Math.ceil(count / columns);
  const cellWidth = DIAGRAM.width / columns, cellHeight = DIAGRAM.height / rows;
  const boxWidth = Math.min(160, cellWidth - 20), boxHeight = Math.min(30, cellHeight - 10), size = Math.max(9, Math.min(13, boxHeight * 0.45));
  const at = new Map(diagram.nodes.map((node, index) => [node.id, { x: DIAGRAM.x + Math.floor(index / rows) * cellWidth + (cellWidth - boxWidth) / 2, y: DIAGRAM.y + (index % rows) * cellHeight + (cellHeight - boxHeight) / 2 }]));
  const center = (id: string) => { const point = at.get(id)!; return { x: point.x + boxWidth / 2, y: point.y + boxHeight / 2 }; };
  const lines = diagram.edges.filter(edge => at.has(edge.from) && at.has(edge.to)).map(edge => {
    const from = center(edge.from), to = center(edge.to);
    return `<line x1="${from.x.toFixed(1)}" y1="${from.y.toFixed(1)}" x2="${to.x.toFixed(1)}" y2="${to.y.toFixed(1)}" class="wire"/>`;
  });
  const chars = Math.max(4, Math.floor((boxWidth - 8) / size));
  const boxes = diagram.nodes.map(node => {
    const point = at.get(node.id)!;
    return `<g><rect x="${point.x.toFixed(1)}" y="${point.y.toFixed(1)}" width="${boxWidth.toFixed(1)}" height="${boxHeight.toFixed(1)}" rx="5" class="node"/>${text(point.x + boxWidth / 2, point.y + boxHeight / 2 + size * 0.36, clip(node.name, chars), `text-anchor="middle" font-size="${size.toFixed(1)}"`)}</g>`;
  });
  return [...lines, ...boxes].join('');
}

/** 右边一栏：工具、帮手、门禁、小本子。 */
function sideSvg(facts: WorkCardFacts): string {
  const x = 604, out: string[] = [];
  let y = 112;
  const heading = (value: string) => { out.push(text(x, y, value, 'class="label"')); y += 22; };
  const line = (value: string, attributes = '') => { out.push(text(x, y, clip(value, 24), attributes)); y += 20; };
  heading('工具');
  if (facts.tools.length) for (let index = 0; index < facts.tools.length; index += 3) line(facts.tools.slice(index, index + 3).join('、')); else line('没有', 'class="muted"');
  y += 8; heading('帮手');
  if (facts.helpers.length) facts.helpers.forEach(helper => line(`「${helper.name}」${helper.keys.length ? helper.keys.join('、') : '没有钥匙'}`)); else line('没有', 'class="muted"');
  y += 8; heading('门禁');
  line(facts.gate ? `${facts.gate.mode} · ${facts.gate.rules} 条规则` : '没接', facts.gate ? '' : 'class="muted"');
  y += 8; heading('小本子');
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
  const style = 'text{font-family:"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif;font-size:14px;fill:#1f2328}.title{font-size:22px;font-weight:600}.label{font-weight:600;fill:#59636e}.muted{fill:#8c959f}.node{fill:#f6f8fa;stroke:#8c959f}.wire{stroke:#afb8c1;stroke-width:1.2}.stamp{fill:#fbe3e3;stroke:#c0392b;stroke-width:1.5}.stamp.empty{fill:#f6f8fa;stroke:#d0d7de}.stamp-number{fill:#c0392b;font-weight:600}.frame{fill:#ffffff;stroke:#d0d7de}';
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

/** 把卡画到 canvas 上，转成 PNG。只在浏览器里用。 */
export async function workCardPng(svg: string, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('卡画不出来。')); image.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = CARD_SIZE.width * scale; canvas.height = CARD_SIZE.height * scale;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('这个浏览器画不了图片。');
    context.scale(scale, scale); context.drawImage(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('存不成图片。')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

/** 下载到本机。 */
export function saveCard(blob: Blob, name = '毕业作品卡.png'): void {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
