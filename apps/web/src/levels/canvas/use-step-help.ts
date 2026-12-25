// 演示里的“帮我做这一步”：替人动手，走的还是学习者自己动手时的那条路，所以能撤销，也照样核对。
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { CanvasGraph } from '@agent-learning/contracts';
import type { CanvasTransactionHandle, ComponentDetailsTab } from '../../editor/sharedcanvas';
import { removeElements } from '../../editor/sharedcanvas/state';
import { moduleHolding } from '../../../../../packages/levels/src/module-wires';
import { goToLayer, helpModule, homesOf, wireLayer } from '../guide/module-steps';
import type { ModuleSight } from '../guide/module-steps';
import { groupWith, missingKinds, nextWire, pickNode, withCapability, writeText } from './guide';
import { stepLayer, stepSpot } from './spotlight';
import { groupProblem, mergeGroup } from '../../editor/groups';
import { canvasLinks } from '../../editor/sharedcanvas/group-display';
import type { GuideStep } from './guide';

export interface StepHelpInput {
  /** 现在这一步。不在演示里、或者都做完了，是 undefined。 */
  step: GuideStep | undefined;
  graph: CanvasGraph;
  /** 收着的模块，和这个任务里收过、进过、出来过的。 */
  sight: ModuleSight;
  root: RefObject<HTMLElement | null>;
  canvas: RefObject<CanvasTransactionHandle | null>;
  /** 正在运行、保存，或者有弹窗开着，先别动手。 */
  blocked: boolean;
  /** 第一个还没连上模型的 LLM Call。 */
  loose: string | null;
  /** 员工现在的名字，替换要写的字里的 `{员工}`。 */
  staff: string;
  open(nodeId: string, tab: ComponentDetailsTab, turn?: number): void;
  hire(): void; start(): void; finish(): void; remember(): void;
  /** 打开运行结果。 */
  results(): void;
  /** 要看的已经摆在眼前，就差点“看完了”。没到是 null。替他做的第一下是打开，第二下是看完。 */
  read: (() => void) | null;
  /** 填好工具定义的参考写法并确认。 */
  defineTool(): void;
  /** 设置面板里写了一半、还没存的先存上，再动手。不然替他写进去的和他正在写的会互相盖掉。 */
  settle(run: () => void): void;
  /** 把字写进了这个组件。它多半没打开，要说一声，不然看着什么也没发生。 */
  wrote(nodeId: string): void;
}
export interface StepHelp { busy: boolean; run(): void }
const SAVE = '[data-action="save-component-connection"]';

export function useStepHelp(input: StepHelpInput): StepHelp | null {
  const { step, graph } = input, latest = useRef(input); latest.current = input;
  const [pressing, setPressing] = useState(false);
  // 设置面板打开要一小会儿，等按钮能按了再按。等不到就算了，人还能自己按。
  useEffect(() => {
    if (!pressing) return;
    let tries = 0;
    const timer = setInterval(() => {
      const button = latest.current.root.current?.querySelector<HTMLButtonElement>(SAVE);
      if (button && !button.matches(':disabled')) { button.click(); setPressing(false); } else if (++tries > 60) setPressing(false);
    }, 50);
    return () => clearInterval(timer);
  }, [pressing]);
  if (!step) return null;
  const node = (kind: string) => graph.nodes.find(item => item.kind === kind)?.id;
  const { groups: kept } = input.sight;
  const run = () => {
    const { help } = step, modules = input.canvas.current, spot = stepSpot(step), layer = stepLayer(step, graph, input.sight);
    if (input.read) { input.read(); return; }
    // 要动的卡在模块里就先进去，在外面就先出来：替他做的，也要看得见。
    if (help.does !== 'enter' && help.does !== 'collect' && help.does !== 'add') goToLayer(modules, layer, layer && spot ? node(spot.kind) : undefined);
    switch (help.does) {
      case 'add': {
        // 归哪个模块的，进到哪个里面拿。说不准的放在外面：接线的时候要用在里面，再收进去。
        const missing = missingKinds(graph, help.kinds), homes = homesOf(missing, graph, kept);
        missing.forEach((kind, index) => { goToLayer(input.canvas.current, homes[index] ?? null); input.canvas.current?.add(kind); });
        return;
      }
      case 'wire': case 'chain': {
        const wire = help.does === 'wire' ? help.wire : nextWire(graph, help.wires);
        const from = wire && pickNode(graph, wire.from), to = wire && pickNode(graph, wire.to);
        if (!wire || !from || !to) return;
        const ends = [{ nodeId: from, port: wire.from.port }, { nodeId: to, port: wire.to.port }] as const, at = wireLayer(graph, kept, ...ends);
        // 还没收进去的，进去的时候里面没有它：停在另一头那张上。
        goToLayer(modules, at, moduleHolding(kept, to) === at ? to : from);
        input.canvas.current?.connect(...ends);
        return;
      }
      case 'open': { const id = node(help.kind); if (id) input.open(id, help.tab, help.turn); return; }
      case 'unwire': {
        const edges = graph.edges.filter(edge => edge.kind === 'data' && edge.to.port === help.port.port && graph.nodes.find(item => item.id === edge.to.nodeId)?.kind === help.port.kind), ids = edges.map(edge => edge.id);
        if (edges[0]) goToLayer(modules, wireLayer(graph, kept, edges[0].from, edges[0].to), edges[0].to.nodeId);
        if (ids.length) input.canvas.current?.commit(current => removeElements(current, [], ids), { reason: '删掉一根线', semantic: true });
        return;
      }
      case 'write': {
        const text = help.text.replaceAll('{员工}', input.staff), id = node(help.kind);
        input.settle(() => {
          input.canvas.current?.commit(current => ({ ...current, graph: writeText(current.graph, help.kind, text, help.strip) }), { reason: '写进组件', semantic: true });
          if (id) input.wrote(id);
        });
        return;
      }
      case 'capability': input.settle(() => { input.canvas.current?.commit(current => ({ ...current, graph: withCapability(current.graph, help.capability) }), { reason: '勾上模型能力', semantic: true }); }); return;
      case 'group': input.canvas.current?.commit(current => {
        const groups = current.editorState.groups ?? [], ids = help.kinds.map(kind => current.graph.nodes.find(item => item.kind === kind)?.id).filter((id): id is string => typeof id === 'string');
        if (ids.length !== help.kinds.length || groupProblem(groups, ids, canvasLinks(current.graph))) return current;
        return { ...current, editorState: { ...current.editorState, groups: mergeGroup(groups, ids, help.name), selectedNodeIds: [], selectedEdgeIds: [] } };
      }, { reason: '合成一组', semantic: false }); return;
      case 'peek': { const group = groupWith(graph, input.canvas.current?.groups() ?? [], help.kinds); if (group) input.canvas.current?.openGroup(group.id, group.collapsed && !group.opened); return; }
      case 'collect': case 'enter': helpModule(help, modules, graph, input.sight); return;
      case 'tool': input.defineTool(); return;
      case 'remember': input.remember(); return;
      case 'results': input.results(); return;
      case 'connect': if (input.loose) { input.open(input.loose, 'configuration'); setPressing(true); } return;
      case 'hire': input.hire(); return;
      case 'run': input.start(); return;
      case 'finish': input.finish();
    }
  };
  return { busy: input.blocked || pressing, run };
}
