// 第十一关毕业作品卡：照毕业时的方案自动画，学习者不用排版。细案第十三节。
// 只用来展示，方案不能从图片里读回来。不写 key、服务地址、记忆的内容、站长说的话：这里只收得到名字和数，收不到这些。
// 画成 SVG 字符串；“存成图片”在浏览器里把 SVG 画到 canvas 上存成 PNG，下载到本机，不上传，不加新依赖。
import { PERMISSION_MODE_INFO, PERMISSION_PORT } from '@agent-learning/contracts';
import type { DraftSolution, SolutionSpec } from '@agent-learning/contracts';
import { permissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { delegateToolEnabled, rosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import { toolLabel } from '../level-10/helper-runs';
import { componentIconPath } from '../../../editor/sharedcanvas/component-icon';
import { stationSky } from './card-banner';
import { cardDiagram, DIAGRAM_TEXT, layoutDiagram } from './card-diagram';
import type { CardDiagram, DiagramBox, DiagramLayout } from './card-diagram';

/** 交付三份里一份的结果。 */
export type CardDelivery = { station: string; result: '成功' | '失败' | '未完成' };
/** 卡上要画的全部东西。 */
export interface WorkCardFacts {
  /** 演示卡保存成图片后也要能和正式通关区分。 */
  demo?: boolean;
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
export const PNG_SCALE = 2;
const DIAGRAM = Object.freeze({ x: 34, y: 177, width: 530, height: 258 });
const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const text = (x: number, y: number, value: string, attributes = '') => `<text x="${x}" y="${y}"${attributes ? ` ${attributes}` : ''}>${escape(value)}</text>`;
const rect = (x: number, y: number, w: number, h: number, radius: number, fill: string, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}"/>`;
const iconPaths = {
  flow: 'M8 3h8v6H8ZM3 15h7v6H3Zm11 0h7v6h-7ZM12 9v3m-5.5 3v-3h11v3',
  tools: 'M3 7h18v13H3ZM8 7V4h8v3M3 12h18M7 11v3m10-3v3',
  people: 'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM1 21v-2q0-4 7-4t7 4v2m0-17a4 4 0 0 1 0 8m2 3q5 0 5 5v1',
  shield: 'M12 2 3.5 5.5V11c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5.5ZM8.5 12l2 2L16 9',
  book: 'M5 20V5q0-2 2-2h12v18H7q-2 0-2-2t2-2h12M9 3v14M12 8h4',
  flag: 'M5 22V3c5-4 10 4 15 0v11c-5 4-10-4-15 0',
  mail: 'M2 5h20v14H2ZM2 6l10 8 10-8',
  model: 'M5 9h14v11H5ZM9 13v2m6-2v2M12 9V4m-2 0h4M2 12v4m20-4v4',
};
const heading = (x: number, y: number, label: string, icon: keyof typeof iconPaths) =>
  `<path transform="translate(${x} ${y - 14}) scale(.73)" d="${iconPaths[icon]}" fill="none" stroke="#415fc4" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>${text(x + 24, y, label, 'class="label"')}`;

/** 作品卡里的字要能随 SVG 一起保存，按栏宽给过长的自定义名字留出省略号。 */
const units = (value: string) => Array.from(value).reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? 1 : 0.62), 0);
function fit(value: string, width: number, size: number) {
  const max = width / size;
  if (units(value) <= max) return value;
  let result = '';
  for (const char of value) {
    if (units(result + char) > max - 1) break;
    result += char;
  }
  return result + '…';
}

/** 和接线页上四个模块的颜色一致。 */
const MODULE_COLORS: Readonly<Record<string, readonly [string, string, string]>> = {
  blue: ['#6d9eeb', '#e9f3ff', '#1959aa'], orange: ['#e0944a', '#fff2dd', '#a04a10'],
  green: ['#48ae98', '#e2f7ee', '#067462'], purple: ['#9382eb', '#f0edff', '#5939c5'],
};
const DATA = '#6584ad', CONTROL = '#755bd6';
function wireKey(x: number, name: string, ink: string, dashed: boolean): string {
  return `<path d="M${x} 147h24" stroke="${ink}" stroke-width="1.7"${dashed ? ' stroke-dasharray="4 2.6"' : ''}/><path d="M${x + 25} 147l-6 -3v6Z" fill="${ink}"/>${text(x + 30, 151, name, 'class="muted"')}`;
}

// 此处只有模块使用专属图形，组件与编辑器共用同一组图标。
const MODULE_ICONS: Readonly<Record<string, string>> = {
  'module.context': 'M2 7l10-5 10 5-10 5Z M2 12l10 5 10-5 M2 17l10 5 10-5',
  'module.compaction': 'M4 2h16M4 22h16M12 5v5m-4-4 4 4 4-4M12 19v-5m-4 4 4-4 4 4',
  'module.answer': 'M3 5q0-2 2-2h14q2 0 2 2v10q0 2-2 2h-9l-6 4v-4q-1 0-1-2Z M8 10l3 3 5-6',
  'module.tools': 'M21 5a6 6 0 0 1-7.5 8.3l-7.3 7.3a2.2 2.2 0 0 1-3.1-3.1l7.3-7.3A6 6 0 0 1 19 2.8l-4.5 4.5 2 2Z',
};
function nodeSvg(box: DiagramBox): string {
  const { width, height, kind, lines, note, compact } = box;
  const model = kind === 'llm.call', branch = kind === 'branch.tools', module = !!note;
  const [edge, soft, accent] = MODULE_COLORS[box.color ?? ''] ?? ['#bccce5', '#fff', branch ? '#7551cf' : kind === 'output' ? '#047c69' : '#365fc2'];
  const cx = width / 2 + (compact ? 12 : 0), glyph = MODULE_ICONS[kind] ?? componentIconPath(kind);
  const iconSize = compact ? 17 : model ? 25 : 20;
  const iconX = compact ? 7 : module ? cx - 29 : cx - iconSize / 2;
  const inset = Math.max(0, (height - (model ? 60 : 52) - (lines.length - 1) * DIAGRAM_TEXT.line) / 2);
  const iconY = compact ? (height - iconSize) / 2 - 1 : (model ? 8 : 5) + inset;
  const ink = model ? '#fff' : module ? accent : '#172e54';
  const size = compact ? DIAGRAM_TEXT.font : Math.min(model ? 14 : 12.5, (width - 13) / Math.max(1, ...lines.map(units)));
  const baseline = compact ? height - 10 - (note ? DIAGRAM_TEXT.line : 0) : height - 8 - inset;
  const name = lines.map((value, row) => text(cx, baseline - (lines.length - 1 - row) * DIAGRAM_TEXT.line, value, `font-size="${size}" font-weight="600"`)).join('');
  const count = note ? text(compact ? cx : cx + 16, compact ? height - 10 : 20 + inset, note, 'font-size="11.5" font-weight="600"') : '';
  return `<g data-card="${escape(box.id)}" transform="translate(${box.x} ${box.y})" text-anchor="middle" fill="${ink}">
    ${rect(0, 2.5, width, height, 10, model ? '#ccdafb' : '#e1e9f6')}
    ${rect(0, 0, width, height, 10, model ? 'url(#chip)' : soft, model ? '#2b47b1' : edge)}
    ${module ? rect(iconX - 2, iconY - 1, iconSize + 4, iconSize + 4, 6, accent) : ''}
    <path transform="translate(${iconX} ${iconY + 1}) scale(${iconSize / 24})" d="${glyph}" fill="none" stroke="${module || model ? '#fff' : accent}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    ${name}${count}
  </g>`;
}

const DIAGRAM_STYLE = `<style>text{font-family:"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif}
      .label{font-size:14px;font-weight:700;fill:#172c50}.muted{font-size:12px;fill:#576c8a}</style>
    <defs>
      <linearGradient id="chip" x2="0.8" y2="1"><stop stop-color="#5476ec"/><stop offset="1" stop-color="#2841b1"/></linearGradient>
      <pattern id="grid" width="15" height="15" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".82" fill="#d6e2f1"/></pattern>
    </defs>`;

export const workCardLayout = (diagram: CardDiagram, portrait = false) => layoutDiagram(diagram, (DIAGRAM.height - 20) / DIAGRAM.width, portrait);

function diagramSvg(diagram: CardDiagram): string {
  if (!diagram.nodes.length) return text(299, 304, '方案里还没有组件。', 'class="muted" text-anchor="middle"');
  const map = workCardLayout(diagram), scale = Math.min(1, DIAGRAM.width / map.width, DIAGRAM.height / map.height);
  const x = DIAGRAM.x + (DIAGRAM.width - map.width * scale) / 2 - map.x * scale, y = DIAGRAM.y + (DIAGRAM.height - map.height * scale) / 2 - map.y * scale;
  return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})">${connectionsSvg(map, null)}</g>`;
}

/** 放大时照原有布局突出一个节点，不重新排线。下载的卡始终显示完整接线图。 */
function connectionsSvg(map: DiagramLayout, selected: string | null): string {
  const visible = selected === null ? map.wires : map.wires.filter(wire => wire.from === selected || wire.to === selected);
  const connected = new Set(visible.flatMap(wire => [wire.from, wire.to]));
  // 路径上垫一道白边，让相交的线仍然能分别追到各自的箭头。
  const wires = visible.map(wire => {
    const end = wire.points.at(-1)!, run = wire.kind === 'control', ink = run ? CONTROL : DATA;
    return `<g fill="none" stroke-linejoin="round"><path d="${wire.path}" stroke="#f9fbff" stroke-width="5"/>
      <path d="${wire.path}" stroke="${ink}" stroke-width="1.65"${run ? ' stroke-dasharray="5 3"' : ''}/>
      <path d="M0 0L-7 -3.3L-7 3.3Z" transform="translate(${end.x.toFixed(1)} ${end.y.toFixed(1)}) rotate(${wire.angle.toFixed(1)})" fill="${ink}"/></g>`;
  });
  const boxes = map.boxes.map(box => selected === null || box.id === selected || connected.has(box.id)
    ? nodeSvg(box) : `<g opacity=".32">${nodeSvg(box)}</g>`);
  const labels = visible.map(({ label }) => label
    ? rect(label.x - 13, label.y - 10, 26, 20, 7, '#eee9ff') + text(label.x, label.y + 4, label.text, 'font-size="11.5" text-anchor="middle" font-weight="700" fill="#6744ba"') : '');
  return wires.join('') + boxes.join('') + labels.join('');
}

export function diagramDetailSvg(map: DiagramLayout, selected: string | null): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${map.x} ${map.y} ${map.width} ${map.height}">
    ${DIAGRAM_STYLE}${connectionsSvg(map, selected)}</svg>`;
}

/** 右侧最多三行工具，按每列最长的名字分配宽度。 */
function toolsSvg(tools: string[]): string {
  if (!tools.length) return text(611, 190, '没有', 'class="muted"');
  const rows = tools.length > 10 ? 3 : tools.length > 5 ? 2 : 1;
  const columns = Math.ceil(tools.length / rows), gap = 5, size = rows === 3 ? 11 : 12;
  const widths = Array.from({ length: columns }, (_, i) => Math.max(...tools.filter((_, n) => n % columns === i).map(units)) * size + 14);
  const ratio = (312 - (columns - 1) * gap) / widths.reduce((sum, w) => sum + w, 0);
  const scaled = widths.map(w => Math.min(w * ratio, w + 10));
  const h = rows === 3 ? 18 : 24;
  return tools.map((tool, i) => {
    const col = i % columns, w = scaled[col]!, x = 611 + scaled.slice(0, col).reduce((sum, v) => sum + v + gap, 0);
    const y = 163 + Math.floor(i / columns) * (h + 4);
    return rect(x, y, w, h, 5, '#edf2fd') + text(x + w / 2, y + h / 2 + 4, fit(tool, w - 5, size), `font-size="${size}" fill="#304d83" text-anchor="middle"`);
  }).join('');
}

/** 钥匙按完整的工具名称换行，太多时在最后一行写明总数。 */
function helperKeys(keys: string[], width: number, size: number, rows: number): string[] {
  if (!keys.length) return ['没有钥匙'];
  const lines: string[] = [], limit = width / size;
  let start = 0;
  while (start < keys.length) {
    const last = lines.length === rows - 1;
    let end = keys.length;
    const line = () => keys.slice(start, end).join('、') + (last && end < keys.length ? `等 ${keys.length} 项` : '');
    while (end > start && units(line()) > limit) end--;
    if (end === start) { lines.push(`共 ${keys.length} 项`); break; }
    lines.push(line());
    if (last) break;
    start = end;
  }
  return lines;
}

function sideSvg(facts: WorkCardFacts): string {
  const { tools, helpers, gate, notebook } = facts;
  const out = [rect(594, 124, 346, 328, 13, '#fff', '#dce4f1'),
    heading(611, 150, '工具', 'tools'), text(923, 150, `${tools.length} 件`, 'class="muted" text-anchor="end"'), toolsSvg(tools),
    '<path d="M611 235h312M611 380h312M788 395v42" stroke="#dde5f2"/>',
    heading(611, 259, '帮手', 'people'), text(923, 259, `${helpers.length} 名`, 'class="muted" text-anchor="end"')];
  if (!helpers.length) out.push(text(611, 310, '没有', 'class="muted"'));
  const pitch = Math.min(34, 104 / Math.max(1, helpers.length)), size = helpers.length > 4 ? 11 : 12;
  const keyX = 632 + Math.min(144, Math.max(69, ...helpers.map(h => Math.ceil(units(h.name) * size))));
  helpers.forEach((helper, i) => {
    const y = 267 + pitch * (i + 0.5) + 4, keys = helper.keys.join('、') || '没有钥匙';
    const keySize = units(keys) * size > 923 - keyX ? 11 : size;
    const lines = helperKeys(helper.keys, 923 - keyX, keySize, pitch >= 30 ? 2 : 1);
    out.push(`<g><title>${escape(`「${helper.name}」${keys}`)}</title>`,
      `<circle cx="615" cy="${y - 4}" r="3" fill="${['#466ccf', '#8471d4', '#129783'][i % 3]}"/>`,
      text(625, y, fit(helper.name, keyX - 632, size), `font-size="${size}" font-weight="600"`),
      ...lines.map((line, row) => text(keyX, y + row * 14 - (lines.length - 1) * 7, line, `font-size="${keySize}" fill="#465a77"`)), '</g>');
  });
  out.push(heading(611, 405, '权限', 'shield'), text(611, 431, gate ? `${gate.mode} · ${gate.rules} 条规则` : '没接', 'font-size="13"'),
    heading(805, 405, '记忆', 'book'), text(805, 431, notebook ? '接了小本子' : '没接', `font-size="13" fill="${notebook ? '#007661' : '#556884'}"`));
  return out.join('');
}

/** 演示只记走到了哪一关，正式成绩用朱红双圈。空位统一留白，日期只写一次。 */
function progressSvg({ levels, demo }: WorkCardFacts): string {
  const n = levels.length, count = levels.filter(item => item.passedAt).length;
  const ink = demo ? '#365bc9' : '#b93429';
  const out = [heading(34, 496, demo ? '演示进度' : '通关记录', 'flag'), text(58, 519, `${count} / ${n} 关`, 'class="muted"')];
  if (n > 1) out.push('<path d="M178 493H900" stroke="#bfcee3" stroke-width="1.6" stroke-dasharray="3 4"/>');
  levels.forEach((level, index) => {
    const x = 178 + (722 * index) / Math.max(1, n - 1), date = level.passedAt;
    const status = date ?? (demo ? '未走完' : '没通关');
    const seal = date && !demo;
    out.push(`<g text-anchor="middle" transform="translate(${x} 493)"><title>${escape(level.title + ' · ' + status)}</title>`);
    if (seal) {
      // 对应毕业页上的朱红通关章，缩到 32 像素只保留齿边、金圈和关号。
      out.push(`<circle r="13.8" stroke="${ink}" fill="${ink}" stroke-width="4.8" stroke-dasharray=".01 .99" pathLength="20" stroke-linecap="round"/>
        <circle r="13.1" fill="none" stroke="#ffdc8a" stroke-width=".8"/><circle r="11.6" fill="#fffaed"/>`);
    } else {
      out.push(`<circle r="15" stroke="${date ? ink : '#cbd6e6'}" fill="${date ? '#edf3ff' : '#f6f8fc'}" stroke-width="${date ? 1.8 : 1.25}"/>`);
    }
    out.push(text(0, 4.5, String(index + 1), `font-size="12" font-weight="700" fill="${date ? ink : '#627592'}"`));
    if (date) out.push(text(0, 34, date.slice(5), 'class="muted"'));
    out.push('</g>');
  });
  return out.join('');
}

function deliverySvg({ delivery, demo, model }: WorkCardFacts): string {
  const out = [heading(34, 572, demo ? '演示交付' : '交付三份', 'mail'), heading(485, 572, demo ? '回复来源' : '使用模型', 'model')];
  if (!delivery.length) out.push(text(34, 604, '还没交付', 'class="muted"'));
  delivery.forEach(({ station, result }, index) => {
    const good = result === '成功', failed = result === '失败';
    const x = 34 + index * 139, ink = good ? '#067a61' : failed ? '#b53830' : '#89531c';
    const symbol = good ? 'm-3.6 0 2.4 2.5 5-5.3' : failed ? 'M-2.8-2.8 2.8 2.8M2.8-2.8-2.8 2.8' : 'M-3 0h6';
    out.push(rect(x, 584, 128, 30, 8, good ? '#e5f6f0' : failed ? '#fcebe9' : '#fff0d6'),
      `<g transform="translate(${x + 16} 599)"><circle r="7.3" fill="${ink}"/><path d="${symbol}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>`,
      text(x + 30, 604, station, 'font-size="12.5"'), text(x + 119, 604, result, `text-anchor="end" font-size="12" font-weight="600" fill="${ink}"`));
  });
  const source = demo ? '预设回复 · 未调用真实模型 · 不计入正式成绩' : model ? `${model.provider} · ${model.model}` : '没写';
  if (!demo && model && units(source) * 13 > 440) {
    out.push(text(485, 592, fit(model.provider, 440, 12), 'class="muted"'), text(485, 611, fit(model.model, 440, 13), 'font-size="13"'));
  } else out.push(text(485, 604, source, 'font-size="13"'));
  return out.join('');
}

/** 同一张自包含的 SVG 用于页面预览和本地下载。 */
export function workCardSvg(facts: WorkCardFacts, title = facts.demo ? '驿站员工 · 演示作品卡' : '驿站员工 · 毕业作品卡'): string {
  const { width, height } = CARD_SIZE;
  const description = facts.delivery.map(item => `${item.station} ${item.result}`).join(' · ');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(title)}" fill="#182e52">`,
    `<desc>${escape(description)}</desc>`,
    `${DIAGRAM_STYLE}
    <defs>
      <pattern id="airmail" width="54" height="8" patternUnits="userSpaceOnUse">
        <path fill="#4261ad" d="M0 8 8 0H26L18 8Z"/><path fill="#df6755" d="M27 8 35 0H53L45 8Z"/>
      </pattern>
    </defs>`,
    rect(0, 0, 960, 640, 0, '#fff'),
    stationSky(),
    '<path d="M33 24h20v14H33Zm0 1 10 7 10-7" fill="none" stroke="#ffdc95" stroke-width="1.8" stroke-linejoin="round"/>',
    text(61, 36, 'AgentStep', 'font-size="15" font-weight="600" fill="#ffdf9d"'),
    '<path d="M150 24V38" stroke="#b5c6ee" opacity=".7"/>',
    text(164, 36, '驿站周年庆', 'font-size="12" letter-spacing="2" fill="#e6edff"'),
    text(31, 81, title, 'font-size="28" font-weight="700" fill="white" letter-spacing="1.4"'),
    rect(0, 108, 960, 360, 0, '#f3f6fc'),
    rect(20, 124, 558, 328, 13, '#fff', '#dce4f1'),
    heading(36, 151, '接线图', 'flow'), text(115, 151, `${facts.diagram.nodes.length} 个节点`, 'class="muted"'),
    wireKey(407, '数据线', DATA, false), wireKey(490, '执行线', CONTROL, true),
    rect(21, 165, 556, 286, 12, '#f9fbff'), rect(21, 165, 556, 286, 12, 'url(#grid)'),
    diagramSvg(facts.diagram), sideSvg(facts),
    progressSvg(facts),
    '<path d="M32 544H928M462 561V615" stroke="#dbe3f0"/>',
    deliverySvg(facts),
    rect(0, 632, 960, 8, 0, 'url(#airmail)'),
    '</svg>',
  ].join('');
}

/** 卡当图片用的地址，页面上看的和存成图片的是同一张。只能用 data:，页面的安全策略不许图片用 blob:（vite.config.ts 的 img-src）。 */
export const cardSource = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
/** 把卡画到 canvas 上，转成 PNG。只在浏览器里用。 */
export async function workCardPng(svg: string, scale = PNG_SCALE): Promise<Blob> {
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
