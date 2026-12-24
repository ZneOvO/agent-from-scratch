import type { NodeGeometry } from './geometry';
import { isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { PaperSheet } from './PaperSheet';
import { componentAppearance, componentTitle } from './visual-model';
import { runtimeStateLabel } from '../../workspace/runtime-projection';
import type { RuntimeNodeState } from '../../workspace/runtime-projection';

/** Local stroke icons share WorkspaceIcon's 24-unit vocabulary; no assets are fetched. */
export function ComponentIcon({ kind }: { kind: string }) {
  const paths: Record<string, string> = {
    'input.current': 'M4 4h16v12H9l-5 4V4 M8 8h8 M8 12h5',
    'input.history': 'M5 5h14v13H5z M8 2h14v13 M2 8v14h14 M8 9h8 M8 13h5',
    'system.prompt': 'M12 2l8 3v6c0 5-8 11-8 11S4 16 4 11V5z M8 11l3 3 5-6',
    'messages.build': 'M3 4h6v6H3z M3 14h6v6H3z M15 8h6v8h-6z M9 7h3v10H9 M12 12h3',
    'llm.call': 'M6 6h12v12H6z M9 9h6v6H9z M9 2v4 M15 2v4 M9 18v4 M15 18v4 M2 9h4 M2 15h4 M18 9h4 M18 15h4',
    'tools.define': 'M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-2-7-1-10 1v15 M5 8h4 M15 8h4 M5 12h4 M15 12h4',
    'tools.execute': 'M14 6a5 5 0 0 0-6 6L2 18l4 4 6-6a5 5 0 0 0 6-6l-3 3-4-4z',
    'round.context': 'M4 4h16v16H4z M8 9h8 M8 13h8',
    'round.append': 'M4 4h16v16H4z M8 12h8 M12 8v8',
    'history.loop': 'M3 5c0-4 18-4 18 0s-18 4-18 0v14c0 4 18 4 18 0V5 M3 12c0 4 18 4 18 0',
    'branch.tools': 'M12 3v7 M12 10 5 16 M12 10l7 6 M2 14v6h6 M16 20h6v-6',
    output: 'M3 3h18v14H3z M8 21h8 M12 17v4 M7 10l3 3 6-6',
    'state.write': 'M3 5c0-4 18-4 18 0s-18 4-18 0v14c0 4 18 4 18 0V5 M8 14h8 M12 10v8',
    'state.read': 'M3 5c0-4 18-4 18 0s-18 4-18 0v14c0 4 18 4 18 0V5 M8 14h8 M13 11l3 3-3 3',
    branch: 'M12 3v7 M12 10 5 16 M12 10l7 6 M2 14v6h6 M16 20h6v-6',
    finish: 'M3 3h18v14H3z M8 21h8 M12 17v4 M7 10l3 3 6-6',
    'session.load': 'M3 5c0-4 18-4 18 0s-18 4-18 0v14c0 4 18 4 18 0V5 M8 14h8 M11 11l-3 3 3 3',
    'session.save': 'M4 3h14l3 3v15H3V3z M7 3v6h10V3 M7 21v-8h10v8',
    'session.readSupplements': 'M3 3h18v14H9l-6 4z M8 10h8 M12 6v8',
    'session.nextTask': 'M3 4h10v16H3z M7 8h3 M7 12h3 M14 12h8 M18 8l4 4-4 4',
    'session.control': 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z M10 6h4 M6 10v4 M18 10v4 M10 18h4',
    'context.read': 'M4 4h16v16H4z M8 9h8 M8 13h5 M15 13l-3 3 3 3',
    'context.split': 'M4 4h16v6H4z M4 14h7v6H4z M14 14h6v6h-6z M8 10v4 M17 10v4',
    'context.update': 'M4 4h16v16H4z M8 9h8 M8 13h3 M14 17v-6 M11 14l3-3 3 3',
    'context.check': 'M4 18a8 8 0 1 1 16 0 M12 18l4-6 M4 21h16',
    'skills.list': 'M5 4h14v16H5z M8 8h1 M11 8h5 M8 12h1 M11 12h5 M8 16h1 M11 16h5',
    'memory.notes': 'M6 4h11a1 1 0 0 1 1 1v15H7a1 1 0 0 1-1-1z M6 17h12 M9 8h6 M9 11h4',
    'tools.permissions': 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z M9 12l2 2 4-4',
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind === 'history.read' ? 'history.loop' : kind] ?? paths['messages.build']} /></svg>;
}
/** Fixed envelope: visual state never changes the body or the socket coordinates. */
/** `note` replaces the caption with something the learner still has to do (e.g. an empty system prompt). */
/** 做事的组件是矩形，标题区和左边一条都是执行线的紫色；只给数据的是一张折了角的纸。`unused` 是还没接到做事的组件：没接线，或者接了一段、整条还没通。状态条写还没接通。
 * `count` 是“本轮新增上下文”里现在有几条，写在状态条上。矮一点的卡没有说明和状态条，运行时看边框；出错时在名字下面写一行。 */
export function ComponentGraphic({ kind, geometry, title, state = 'idle', diagnostic = false, unused = false, note, count }: { kind: string; geometry?: NodeGeometry; title?: string; state?: RuntimeNodeState; diagnostic?: boolean; unused?: boolean; note?: string | undefined; count?: number | undefined }) {
  const { shape, tone, caption } = componentAppearance(kind);
  const data = isDataOnlyKind(kind);
  // 要学习者去看的两种：执行失败、需检查。矮卡片没有状态条，写在名字下面。
  const alarm = state === 'failed' ? `${runtimeStateLabel[state]} · 双击查看` : diagnostic ? '需检查 · 双击查看' : null;
  const graphic = <span className={`component-graphic shape-${shape} tone-${tone}`} aria-hidden="true"><ComponentIcon kind={kind} /></span>;
  if (!geometry) return graphic;
  return <span className={`component-assembly assembly-${shape} tone-${tone} ${data ? 'assembly-data' : 'assembly-act'}`} data-component-kind={kind} data-slim={geometry.slim} style={{ width: geometry.width, height: geometry.height }}>
    {data && <PaperSheet width={geometry.width} height={geometry.height} />}
    <span className="component-heading canvas-node-caption" style={{ height: geometry.headingHeight }}>
      <span className="component-icon-tile"><ComponentIcon kind={kind} /></span>
      <span className="component-heading-text">
        <strong title={title ?? componentTitle(kind)}>{title ?? componentTitle(kind)}</strong>
        {geometry.slim ? alarm && <span className="component-caption component-alarm" data-diagnostic={state !== 'failed'}>{alarm}</span> : note ? <span className="component-caption component-note">{note}</span> : <span className="component-caption">{caption}</span>}
      </span>
    </span>
    {!geometry.slim && <span className="component-status" data-diagnostic={diagnostic && state !== 'failed'}><span className="component-status-dot" aria-hidden="true" />{alarm ?? (unused && state === 'idle' ? '还没接通' : count !== undefined ? `现在有 ${count} 条` : runtimeStateLabel[state])}</span>}
  </span>;
}
