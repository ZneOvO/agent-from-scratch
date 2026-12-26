// 模块卡、输入块和输出块长什么样（modules-tasks.md 第四节，画面见原型 modules-3、modules-4）。
// 模块卡：四个都是一种样子，收起来的一叠（FolderFace.tsx），口上只写名字。它管什么，鼠标停上去才显示；模块自己的颜色只用在里面。
// 输入块、输出块：只在模块里面有，一块一个口，删不掉、挪不动。
import { createContext, useContext, useEffect } from 'react';
import type { CSSProperties } from 'react';
import { Handle, Position, useUpdateNodeInternals, useViewport } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { CanvasPort } from '@agent-learning/contracts';
import { MODULES, moduleCardId } from '../../../../../packages/levels/src/modules';
import { accepts, landedOn, samePort, tagScale, useInteraction } from './canvas-interaction';
import type { Layer } from './canvas-interaction';
import { FolderFace } from './FolderFace';
import type { FolderMember } from './FolderFace';
import { portTargetSize } from './geometry';
import type { NodeGeometry } from './geometry';
import { isStrayPort, missingLabel } from './module-display';
import type { ModuleBlock, ModuleCard, ModuleCardPort } from './module-display';
import { portTone } from './visual-model';

export type ModuleCardNode = Node<{ card: ModuleCard; /** 里面有哪几张。 */ members: readonly FolderMember[]; layer: Layer; hints: readonly string[]; spot?: string | undefined; /** 里面正在跑的那张。 */ acting?: string | undefined; /** 里面标红的第一张。 */ failing?: { nodeId: string; title: string } | undefined; /** 这次运行走过里面的卡。 */ passed?: boolean; /** 起点在里面。 */ entry: boolean }, 'moduleCard'>;
export type ModuleBlockNode = Node<{ block: ModuleBlock; layer: Layer; hints: readonly string[] }, 'moduleBlock'>;

/** 点了运行查出来，错的那根线在模块外面：标在哪张模块卡的哪个口上，怎么说。inside：漏在里面，点“需检查”进去接。 */
export interface ModulePortFault { readonly nodeId: string; readonly port: string; readonly message: string; readonly inside?: boolean }
/** 页面在外面包一层，模块卡自己来拿。错在里面的不在这里，照旧看里面哪张标红。 */
export const ModulePortFaults = createContext<readonly ModulePortFault[]>([]);

/** 模块上的一个口。模块卡、输入块、输出块用同一个。name 是读屏念的整句。 */
function ModulePortView({ id, port, name, label, layer, hints, title, missing, fresh, stray, fault }: { id: string; port: NodeGeometry['ports'][number]; name: string; label: string; layer: Layer; hints: readonly string[]; title: string; missing?: 'outside' | 'inside' | undefined; fresh?: boolean | undefined; stray?: string | undefined; fault?: boolean | undefined }) {
  const interaction = useInteraction(), { zoom } = useViewport(), size = portTargetSize(zoom), endpoint = { nodeId: id, port: port.name, direction: port.direction };
  const connected = interaction.graph.edges.some(edge => samePort({ ...(port.direction === 'input' ? edge.to : edge.from), direction: port.direction }, endpoint));
  return <div className={`canvas-port ${port.direction} tone-${portTone(port)} ${port.type === 'control' ? 'control-port' : ''}`} style={{ left: port.x, top: port.y }} data-connected={connected} data-dimmed={layer !== 'all' && (port.type === 'control' ? 'control' : 'data') !== layer} data-compatible={accepts(interaction, endpoint)} data-hinted={hints.includes(`${port.direction}:${port.name}`)} data-snapped={samePort(interaction.snap, endpoint)} data-invalid={samePort(interaction.invalid, endpoint)} data-fixed={samePort(interaction.pending?.fixed ?? null, endpoint)} data-landed={landedOn(interaction, endpoint)} data-missing={missing} data-fresh={fresh || undefined} data-stray={stray} data-fault={fault || undefined}>
    <Handle id={port.name} type={port.direction === 'input' ? 'target' : 'source'} position={port.direction === 'input' ? Position.Left : Position.Right} isConnectableStart={false} isConnectableEnd={false} aria-label={`${id} ${port.direction} ${port.name}`} title={title} data-port={`${id}:${port.direction}:${port.name}`} style={{ width: size, height: size, pointerEvents: 'auto' }} onPointerDown={event => interaction.startPort(event, endpoint)} />
    <button type="button" className="canvas-port-label nodrag nopan" style={{ minHeight: size }} disabled={interaction.locked} title={title} aria-pressed={samePort(interaction.pending?.fixed ?? null, endpoint)} aria-label={name} onPointerDown={event => interaction.startPort(event, endpoint)} onClick={event => { if (event.detail === 0) interaction.port(endpoint); }}>{label}</button>
  </div>;
}
const sideOf = (port: Pick<CanvasPort, 'direction'>) => port.direction === 'input' ? '输入' : '输出';

export function ModuleCardView({ id, data }: NodeProps<ModuleCardNode>) {
  const interaction = useInteraction(), { zoom } = useViewport(), { card, failing } = data, { geometry, name, module } = card;
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, geometry, zoom, updateInternals]);
  const portOf = (port: CanvasPort) => card.ports.find(item => item.name === port.name && item.direction === port.direction) as ModuleCardPort;
  // 接错了的先说，再说只接了一头的。
  const faults = useContext(ModulePortFaults).filter(item => item.nodeId === id), faultAt = (port: Pick<CanvasPort, 'name'>) => faults.find(item => item.port === port.name);
  const half = card.ports.filter(port => port.missing), wrong = card.ports.filter(port => !port.missing && faultAt(port)), note = wrong.length ? `${wrong.map(port => `“${port.label}”`).join('')}接错了` : half[0] && `“${half[0].label}”${missingLabel(half[0], half[0].missing!)}${half.length > 1 ? `，还有 ${half.length - 1} 个口` : ''}`;
  return <article className="canvas-node canvas-module-card" data-module={module} data-acting={Boolean(data.acting)} data-diagnostic={Boolean(failing) || faults.length > 0} style={{ width: geometry.width, height: geometry.height, '--label-inset': `${geometry.labelInset}px` } as CSSProperties & { '--label-inset': string }}>
    <FolderFace name={name} members={data.members} height={geometry.height} acting={data.acting} title={`${MODULES[module].line}。双击进去，看看里面的组件`} foot={note ?? (data.passed ? '已执行 · 双击进去看' : '双击进去看')} warning={note && [...wrong.map(port => faultAt(port)!.message), ...half.map(port => port.text)].join('\n')} />
    {data.entry && <span className="canvas-start-badge" title="没有执行线接进起点的“进入”，就从它开始">起点在里面</span>}
    {faults[0] ? <button type="button" className="canvas-module-failing nodrag nopan" title={faults.map(item => item.message).join('\n')} aria-label={`${name} 需检查，点一下${faults[0].inside ? '进到里面' : '看哪里不对'}`} onClick={event => { event.stopPropagation(); if (faults[0]!.inside) interaction.enterModule(module); else interaction.inspectNode(id); }}>需检查</button>
      : failing && <button type="button" className="canvas-module-failing nodrag nopan" title={`进到“${name}”里面，看“${failing.title}”`} aria-label={`${name} 需检查，点一下进到“${failing.title}”`} onClick={event => { event.stopPropagation(); interaction.enterModule(module); }}>需检查</button>}
    {data.spot && <span className="canvas-spot-tag" style={{ scale: `${tagScale(zoom)}` }}>{data.spot}</span>}
    <div className="canvas-node-actions nodrag nopan" style={{ transform: `translateX(-50%) scale(${1 / zoom})` }}>
      {/* 不让点击再传到模块卡上：那会选中整个模块，里面几样一露出来就都是选中的。 */}
      <button type="button" className="canvas-module-enter nodrag nopan" aria-label={`进到“${name}”里面看`} onClick={event => { event.stopPropagation(); interaction.enterModule(module); }}>进去看</button>
    </div>
    {geometry.ports.map(port => {
      const own = portOf(port), stray = isStrayPort(port.name);
      return <ModulePortView key={`${port.direction}:${port.name}`} id={id} port={port} name={`${name} ${sideOf(port)} ${own.label}`} label={own.label} layer={data.layer} hints={data.hints} missing={own.missing} fresh={own.fresh} stray={stray ? port.name : undefined} fault={!!faultAt(port)} title={stray ? '这根线接在模块里面的组件上，可是模块没有口给它走。点中这根线，按 Delete 删掉，再从模块的口接' : faultAt(port)?.message ?? own.text ?? `${sideOf(port)} · ${own.label}`} />;
    })}
  </article>;
}

/** 输入块、输出块。在里面，输入块往右给，输出块从左收。 */
export function ModuleBlockView({ id, data }: NodeProps<ModuleBlockNode>) {
  const { zoom } = useViewport(), { block } = data, { geometry, port } = block, role = sideOf(port);
  // 外面那一段接错了：人在里面，这一块上也标红，原因写在左上角。
  const fault = useContext(ModulePortFaults).find(item => !item.inside && item.nodeId === moduleCardId(block.module) && item.port === port.id);
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, geometry, zoom, updateInternals]);
  return <article className="canvas-node canvas-module-block" data-module={block.module} data-tone={MODULES[block.module].color} data-role={port.direction} data-half={block.missing} style={{ width: geometry.width, height: geometry.height, '--block-width': `${geometry.width}px` } as CSSProperties & { '--block-width': string }} title={block.text ?? `“${MODULES[block.module].name}”的${role}“${port.name}”。固定的，删不掉`}>
    <div className="canvas-module-block-face" style={{ height: geometry.height }}><span className="canvas-module-block-tag">{role}</span>{block.missing && <em>{missingLabel(port, block.missing)}</em>}</div>
    {geometry.ports.map(item => <ModulePortView key={item.name} id={id} port={item} name={`${role}块 ${port.name}`} label={port.name} layer={data.layer} hints={data.hints} missing={block.missing} fault={!!fault} title={fault?.message ?? block.text ?? `${role}块 · ${port.name}`} />)}
  </article>;
}

const FLOOR = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
/** 在模块里面时，画布左上角写着在哪一关的哪个模块里，旁边是“回到上一层”。 */
export function ModuleBar({ level, name, half, faults = [], spot, onBack }: { level: number; name: string; /** 只接了一头的口，那几句话。 */ half: readonly string[]; /** 外面的线接错了：为什么，该接到哪。 */ faults?: readonly string[]; spot?: string | undefined; onBack(): void }) {
  return <><nav className="canvas-module-bar" aria-label="现在在哪一层">
    <span className="canvas-module-path">第{FLOOR[Math.trunc(level)] ?? Math.trunc(level)}关<i aria-hidden="true">›</i><strong>{name}</strong></span>
    <button type="button" className="canvas-module-back" data-spot={Boolean(spot)} onClick={onBack}><span aria-hidden="true">‹</span>回到上一层</button>
    {spot && <span className="canvas-module-back-tag">{spot}</span>}
    {half.length > 0 && <span className="canvas-module-half" title={half.join('\n')}>{half[0]}{half.length > 1 ? `还有 ${half.length - 1} 个口也只接了一头。` : ''}</span>}
  </nav>
    {faults.length > 0 && <div className="canvas-module-fault" role="alert"><strong>需检查</strong><ul>{faults.map(text => <li key={text}>{text}</li>)}</ul></div>}
  </>;
}
