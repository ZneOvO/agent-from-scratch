import { useContext } from 'react';
import { ReplayingRun } from './use-runtime-playback';
import type { NodeGeometry } from './geometry';
import { isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { PaperSheet } from './PaperSheet';
import { componentIconPath } from './component-icon';
import { componentAppearance, componentTitle } from './visual-model';
import { runtimeStateLabel } from '../../workspace/runtime-projection';
import type { RuntimeNodeState } from '../../workspace/runtime-projection';

/** Local stroke icons share WorkspaceIcon's 24-unit vocabulary; no assets are fetched. */
export function ComponentIcon({ kind }: { kind: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={componentIconPath(kind)} /></svg>;
}
/** Fixed envelope: visual state never changes the body or the socket coordinates. */
/** `note` replaces the caption with something the learner still has to do (e.g. an empty system prompt). */
/** 做事的组件是矩形，标题区和左边一条都是执行线的紫色；只给数据的是一张折了角的纸。`unused` 是还没接到做事的组件：没接线，或者接了一段、整条还没通。状态条写还没接通。
 * `count` 是“本轮新增上下文”里现在有几条，写在状态条上。矮一点的卡没有说明和状态条，运行时看边框；出错时在名字下面写一行。 */
export function ComponentGraphic({ kind, geometry, title, state = 'idle', diagnostic = false, unused = false, note, count }: { kind: string; geometry?: NodeGeometry; title?: string; state?: RuntimeNodeState; diagnostic?: boolean; unused?: boolean; note?: string | undefined; count?: number | undefined }) {
  const { shape, tone, caption } = componentAppearance(kind);
  const data = isDataOnlyKind(kind), replaying = useContext(ReplayingRun);
  // 要学习者去看的两种：执行失败、需检查。矮卡片没有状态条，写在名字下面。
  const alarm = state === 'failed' ? `${runtimeStateLabel[state]} · 双击查看` : diagnostic ? '需检查 · 双击查看' : null;
  const stateText = replaying && (state === 'running' || state === 'receiving') ? '回放中' : runtimeStateLabel[state];
  const status = count === undefined ? stateText : replaying ? `回放中 · ${count} 条` : `现在有 ${count} 条`;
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
    {!geometry.slim && <span className="component-status" data-diagnostic={diagnostic && state !== 'failed'}><span className="component-status-dot" aria-hidden="true" />{alarm ?? (unused && state === 'idle' ? '还没接通' : status)}</span>}
  </span>;
}
