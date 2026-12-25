// 模块卡、输入块和输出块长什么样（modules-tasks.md 第四节，画面见原型 modules-3、modules-4）。
// 模块卡：标题条用模块自己的颜色，下面一句它管什么，再下面是它自己的口，最底下“双击进去看”。
// 输入块、输出块：只在模块里面有，一块一个口，删不掉、挪不动。
import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { Handle, Position, useUpdateNodeInternals, useViewport } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { CanvasPort } from '@agent-learning/contracts';
import { MODULES } from '../../../../../packages/levels/src/modules';
import { accepts, landedOn, samePort, tagScale, useInteraction } from './canvas-interaction';
import type { Layer } from './canvas-interaction';
import { MODULE_LINE, MODULE_TITLE, portTargetSize } from './geometry';
import type { NodeGeometry } from './geometry';
import { isStrayPort, missingLabel } from './module-display';
import type { ModuleBlock, ModuleCard, ModuleCardPort } from './module-display';
import { portTone } from './visual-model';

export type ModuleCardNode = Node<{ card: ModuleCard; layer: Layer; hints: readonly string[]; spot?: string | undefined; /** 里面正在跑的那张叫什么。 */ acting?: string | undefined; /** 里面标红的第一张。 */ failing?: { nodeId: string; title: string } | undefined; /** 起点在里面。 */ entry: boolean }, 'moduleCard'>;
export type ModuleBlockNode = Node<{ block: ModuleBlock; layer: Layer; hints: readonly string[] }, 'moduleBlock'>;

/** 模块上的一个口。模块卡、输入块、输出块用同一个。name 是读屏念的整句。 */
function ModulePortView({ id, port, name, label, layer, hints, title, missing, fresh, stray }: { id: string; port: NodeGeometry['ports'][number]; name: string; label: string; layer: Layer; hints: readonly string[]; title: string; missing?: 'outside' | 'inside' | undefined; fresh?: boolean | undefined; stray?: string | undefined }) {
  const interaction = useInteraction(), { zoom } = useViewport(), size = portTargetSize(zoom), endpoint = { nodeId: id, port: port.name, direction: port.direction };
  const connected = interaction.graph.edges.some(edge => samePort({ ...(port.direction === 'input' ? edge.to : edge.from), direction: port.direction }, endpoint));
  return <div className={`canvas-port ${port.direction} tone-${portTone(port)} ${port.type === 'control' ? 'control-port' : ''}`} style={{ left: port.x, top: port.y }} data-connected={connected} data-dimmed={layer !== 'all' && (port.type === 'control' ? 'control' : 'data') !== layer} data-compatible={accepts(interaction, endpoint)} data-hinted={hints.includes(`${port.direction}:${port.name}`)} data-snapped={samePort(interaction.snap, endpoint)} data-invalid={samePort(interaction.invalid, endpoint)} data-fixed={samePort(interaction.pending?.fixed ?? null, endpoint)} data-landed={landedOn(interaction, endpoint)} data-missing={missing} data-fresh={fresh || undefined} data-stray={stray}>
    <Handle id={port.name} type={port.direction === 'input' ? 'target' : 'source'} position={port.direction === 'input' ? Position.Left : Position.Right} isConnectableStart={false} isConnectableEnd={false} aria-label={`${id} ${port.direction} ${port.name}`} title={title} data-port={`${id}:${port.direction}:${port.name}`} style={{ width: size, height: size, pointerEvents: 'auto' }} onPointerDown={event => interaction.startPort(event, endpoint)} />
    <button type="button" className="canvas-port-label nodrag nopan" style={{ minHeight: size }} disabled={interaction.locked} title={title} aria-pressed={samePort(interaction.pending?.fixed ?? null, endpoint)} aria-label={name} onPointerDown={event => interaction.startPort(event, endpoint)} onClick={event => { if (event.detail === 0) interaction.port(endpoint); }}>{label}</button>
  </div>;
}
const sideOf = (port: Pick<CanvasPort, 'direction'>) => port.direction === 'input' ? '输入' : '输出';

export function ModuleCardView({ id, data }: NodeProps<ModuleCardNode>) {
  const interaction = useInteraction(), { zoom } = useViewport(), { card, failing } = data, { geometry, group, module } = card;
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, geometry, zoom, updateInternals]);
  const portOf = (port: CanvasPort) => card.ports.find(item => item.name === port.name && item.direction === port.direction) as ModuleCardPort;
  const half = card.ports.filter(port => port.missing), note = data.acting ? undefined : half[0] && `“${half[0].label}”${missingLabel(half[0], half[0].missing!)}${half.length > 1 ? `，还有 ${half.length - 1} 个口` : ''}`;
  return <article className="canvas-node canvas-module-card" data-module={module} data-tone={MODULES[module].color} data-acting={Boolean(data.acting)} data-diagnostic={Boolean(failing)} style={{ width: geometry.width, height: geometry.height, '--label-inset': `${geometry.labelInset}px` } as CSSProperties & { '--label-inset': string }}>
    <div className="canvas-drag canvas-module-face" style={{ height: geometry.height }} title="双击进去，看看里面的组件">
      <header className="canvas-module-title" style={{ height: MODULE_TITLE }}><strong title={group.name}>{group.name}</strong><span>{group.nodeIds.length} 样</span></header>
      <p className="canvas-module-line" style={{ height: MODULE_LINE }}>{MODULES[module].line}</p>
      <footer className="canvas-module-foot" data-half={Boolean(note)} title={half.length ? half.map(port => port.text).join('\n') : undefined}>{data.acting ? <><span className="component-status-dot" aria-hidden="true" />{data.acting} 执行中</> : note ?? '双击进去看'}</footer>
    </div>
    {data.entry && <span className="canvas-start-badge" title="没有执行线接进起点的“进入”，就从它开始">起点在里面</span>}
    {failing && <button type="button" className="canvas-module-failing nodrag nopan" title={`进到“${group.name}”里面，看“${failing.title}”`} aria-label={`${group.name} 需检查，点一下进到“${failing.title}”`} onClick={event => { event.stopPropagation(); interaction.enterModule(module, failing.nodeId); }}>需检查</button>}
    {data.spot && <span className="canvas-spot-tag" style={{ scale: `${tagScale(zoom)}` }}>{data.spot}</span>}
    <div className="canvas-node-actions nodrag nopan" style={{ transform: `translateX(-50%) scale(${1 / zoom})` }}>
      {/* 不让点击再传到模块卡上：那会选中整个模块，里面几样一露出来就都是选中的。 */}
      <button type="button" className="canvas-module-enter nodrag nopan" aria-label={`进到“${group.name}”里面看`} onClick={event => { event.stopPropagation(); interaction.enterModule(module); }}>进去看</button>
      <button type="button" className="canvas-module-release nodrag nopan" aria-label={`拆开“${group.name}”`} title="拆开：几样组件和线都不变，可以撤销" disabled={interaction.locked} onClick={event => { event.stopPropagation(); interaction.releaseModule(module); }}>拆开</button>
    </div>
    {geometry.ports.map(port => {
      const own = portOf(port), stray = isStrayPort(port.name);
      return <ModulePortView key={`${port.direction}:${port.name}`} id={id} port={port} name={`${group.name} ${sideOf(port)} ${own.label}`} label={own.label} layer={data.layer} hints={data.hints} missing={own.missing} fresh={own.fresh} stray={stray ? port.name : undefined} title={stray ? '这根线接在模块里面的组件上，可是模块没有口给它走。点中这根线，按 Delete 删掉，再从模块的口接' : own.text ?? `${sideOf(port)} · ${own.label}`} />;
    })}
  </article>;
}

/** 输入块、输出块。在里面，输入块往右给，输出块从左收。 */
export function ModuleBlockView({ id, data }: NodeProps<ModuleBlockNode>) {
  const { zoom } = useViewport(), { block } = data, { geometry, port } = block, role = sideOf(port);
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, geometry, zoom, updateInternals]);
  return <article className="canvas-node canvas-module-block" data-module={block.module} data-tone={MODULES[block.module].color} data-role={port.direction} data-half={block.missing} style={{ width: geometry.width, height: geometry.height, '--block-width': `${geometry.width}px` } as CSSProperties & { '--block-width': string }} title={block.text ?? `“${MODULES[block.module].name}”的${role}“${port.name}”。固定的，删不掉`}>
    <div className="canvas-module-block-face" style={{ height: geometry.height }}><span className="canvas-module-block-tag">{role}</span>{block.missing && <em>{missingLabel(port, block.missing)}</em>}</div>
    {geometry.ports.map(item => <ModulePortView key={item.name} id={id} port={item} name={`${role}块 ${port.name}`} label={port.name} layer={data.layer} hints={data.hints} missing={block.missing} title={block.text ?? `${role}块 · ${port.name}`} />)}
  </article>;
}

const FLOOR = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
/** 在模块里面时，画布左上角写着在哪一关的哪个模块里，旁边是“回到上一层”。 */
export function ModuleBar({ level, name, half, spot, onBack }: { level: number; name: string; /** 只接了一头的口，那几句话。 */ half: readonly string[]; spot?: string | undefined; onBack(): void }) {
  return <nav className="canvas-module-bar" aria-label="现在在哪一层">
    <span className="canvas-module-path">第{FLOOR[Math.trunc(level)] ?? Math.trunc(level)}关<i aria-hidden="true">›</i><strong>{name}</strong></span>
    <button type="button" className="canvas-module-back" data-spot={Boolean(spot)} onClick={onBack}><span aria-hidden="true">‹</span>回到上一层</button>
    {spot && <span className="canvas-module-back-tag">{spot}</span>}
    {half.length > 0 && <span className="canvas-module-half" title={half.join('\n')}>{half[0]}{half.length > 1 ? `还有 ${half.length - 1} 个口也只接了一头。` : ''}</span>}
  </nav>;
}
