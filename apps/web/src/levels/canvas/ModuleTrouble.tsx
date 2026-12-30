import type { CanvasGraph, CanvasModule, ModuleKind } from '@agent-learning/contracts';
import { MODULES, moduleCardId } from '../../../../../packages/levels/src/modules';
import type { ModulePort } from '../../../../../packages/levels/src/modules';
import type { ModulePortFault } from '../../editor/sharedcanvas/ModuleViews';
import { CenterDialog } from '../../ui/CenterDialog';
import { ModuleIntroPage } from '../guide/ModuleIntro';
import './guide.css';

/** 点了模块卡上的“需检查”：哪里不对，到外面怎么接；下面是这个模块的介绍。和第五关起的一样。 */
export function ModuleTrouble({ module, faults, ports, graph, groups, close }: { module: ModuleKind; faults: readonly ModulePortFault[]; ports: readonly ModulePort[]; graph: CanvasGraph; groups: readonly CanvasModule[]; close(): void }) {
  const items = [...new Set(faults.filter(item => item.nodeId === moduleCardId(module)).map(item => item.message))], kinds = groups.find(item => item.module === module)?.nodeIds.flatMap(id => graph.nodes.find(node => node.id === id)?.kind ?? []) ?? [];
  return <CenterDialog icon="alert" className="intro-dialog" title={MODULES[module].name} close={close} actions={<button type="button" className="primary" data-autofocus onClick={close}>知道了</button>}>
    <section className="guide-trouble" role="alert"><strong>哪里不对</strong><ul>{items.map(text => <li key={text}>{text}</li>)}</ul></section>
    <ModuleIntroPage module={module} ports={ports} kinds={kinds} />
  </CenterDialog>;
}
