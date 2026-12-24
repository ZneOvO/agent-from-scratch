// 会话关的画布：外面收的、交出去的都是方案，里面画的是第 1–4 关那张 TeachingCanvas。
// 第 3 步只搭好，页面还没换上；第 4 步由 SessionWorkspace 接。先看 harness/。
import { useMemo, useRef, useState } from 'react';
import type { CanvasEditorState, CapabilityDefinition, DraftSolution } from '@agent-learning/contracts';
import { applySessionEditorCommand, wiringCommand } from '../session/adapter';
import type { SessionEditorCommand, WiringScope } from '../session/adapter';
import { TeachingCanvas } from '../sharedcanvas/TeachingCanvas';
import type { CanvasChange, CanvasPlacement, CanvasSession, TeachingCanvasProps } from '../sharedcanvas/TeachingCanvas';
import type { CanvasDocument } from '../sharedcanvas/state';
import { cardOf, foldSession, rekeyWires, unfoldSession } from './fold';
import { canvasScope } from './state';

/** 从组件箱点一下，先放在这些地方；都占了就找最近的空位。 */
const PLACEMENTS: Readonly<Record<string, readonly CanvasPlacement[]>> = {
  'session.save': [{ beside: 'tools.execute', side: 'right' }, { beside: 'branch.tools', side: 'right' }, { beside: 'branch.tools', side: 'below' }, { beside: 'output', side: 'right' }, { beside: 'output', side: 'above' }],
  'session.load': [{ beside: 'tools.define', side: 'below' }, { beside: 'llm.call', side: 'below' }],
  'session.readSupplements': [{ beside: 'session.save', side: 'right' }, { beside: 'output', side: 'below' }, { beside: 'output', side: 'above' }],
  'round.append': [{ beside: 'session.readSupplements', side: 'below' }, { beside: 'session.readSupplements', side: 'right' }, { beside: 'output', side: 'below' }],
  'session.nextTask': [{ beside: 'output', side: 'below' }, { beside: 'output', side: 'above' }, { beside: 'session.readSupplements', side: 'right' }],
  // 第六关：和整理以后的位置一样，检查用量、划分历史在循环历史下面，写摘要那张在主流程那张下面，换上摘要在 Tool Use 下面。
  'context.split': [{ beside: 'round.context', side: 'below' }, { beside: 'history.loop', side: 'below' }],
  'llm.call': [{ beside: 'llm.call', side: 'below' }, { beside: 'context.split', side: 'right' }],
  'context.update': [{ beside: 'tools.execute', side: 'below' }, { beside: 'llm.call', side: 'right' }],
  // 第七、八关：插在“系统提示”和“消息组装”中间。这两样多半收在一组里，就放在那一组下面，接好了再收进去。
  'skills.list': [{ beside: 'messages.build', side: 'below' }, { beside: 'messages.build', side: 'above' }],
  'memory.notes': [{ beside: 'skills.list', side: 'right' }, { beside: 'messages.build', side: 'below' }, { beside: 'messages.build', side: 'above' }],
  'context.check': [{ beside: 'round.context', side: 'below' }, { beside: 'history.loop', side: 'below' }, { beside: 'context.split', side: 'below' }],
  // 第九关：只给 Tool Use，放在它旁边。Tool Use 收在“工具循环”里的，就放在那一组旁边。
  'tools.permissions': [{ beside: 'tools.execute', side: 'below' }, { beside: 'tools.execute', side: 'above' }, { beside: 'tools.execute', side: 'right' }],
};
export interface SessionCanvasChange {
  /** 方案改了什么。只挪了位置、合了组，就是 null。 */
  readonly command: SessionEditorCommand | null;
  /** 核对这条命令用的范围。存草稿的地方照它再过一遍。 */
  readonly scope: WiringScope | null;
  readonly editorState: CanvasEditorState;
  readonly change: CanvasChange;
}
export interface SessionCanvasProps extends Omit<TeachingCanvasProps, 'graph' | 'editorState' | 'level' | 'session' | 'unlockedKinds' | 'connectionSelections' | 'budgetPolicy' | 'observation' | 'onChange'> {
  solution: DraftSolution;
  editorState: CanvasEditorState;
  definitions: readonly CapabilityDefinition[];
  session: Omit<CanvasSession, 'start'>;
  /** 第几关：Tool Use 的“权限”这类后面才教的口，照它露不露。 */
  portLevel?: number;
  /** 一次改动只交一回：方案和画布的样子一起存。 */
  onChange(change: SessionCanvasChange): void;
}
export function SessionCanvas({ solution, editorState, definitions, session, onChange, ...canvas }: SessionCanvasProps) {
  const graph = useMemo(() => foldSession(solution), [solution]), start = useMemo(() => cardOf(solution)(solution.agents[0]!.flow.entryNodeId), [solution]), [, redraw] = useState(0);
  // 外面还没把上一次的改动交回来，又改了一次：接着上一次改，不从旧的改。
  const latest = useRef(solution); latest.current = solution;
  const change = (next: CanvasDocument, reason: CanvasChange) => {
    if (!reason.semantic) { onChange({ command: null, scope: null, editorState: next.editorState, change: reason }); return; }
    const base = latest.current, scope = canvasScope(base, definitions, session.limits, session.brought, session.opened);
    let command: SessionEditorCommand;
    // 画布自己会先挡住不能动的。真漏过来的，方案不动，画面照原样重画。
    try { command = wiringCommand(base, unfoldSession(base, next.graph), scope); latest.current = applySessionEditorCommand(base, scope, command); }
    catch { redraw(value => value + 1); return; }
    onChange({ command, scope, editorState: rekeyWires(next.editorState, next.graph, foldSession(latest.current)), change: reason });
  };
  return <TeachingCanvas placements={PLACEMENTS} {...canvas} level={5} graph={graph} editorState={editorState} session={{ ...session, start }} onChange={change} />;
}
