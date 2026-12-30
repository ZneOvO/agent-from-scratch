import { useMemo, useRef, useState } from 'react';
import type { CanvasGraph, CanvasModule, ModuleKind } from '@agent-learning/contracts';
import { CenterDialog } from '../../ui/CenterDialog';
import { ComponentIcon } from '../../editor/sharedcanvas/ComponentGraphic';
import { FolderFace } from '../../editor/sharedcanvas/FolderFace';
import { moduleOutputOrder } from '../../editor/sharedcanvas/geometry';
import { componentTitle } from '../../editor/sharedcanvas/visual-model';
import { keptModule } from '../../editor/modules';
import { MODULES } from '../../../../../packages/levels/src/modules';
import type { ModulePort } from '../../../../../packages/levels/src/modules';
import { createComponentsMet } from './component-intros';
import { MODULE_INTROS, MODULES_MET_KEY } from './module-intros';
import type { ModuleIntroPort } from './module-intros';
import './component-intro.css';

/** 收起来的一叠画多高：标题条、一排图标、最底下一行字。画布上的还要留出口的几行，这里的口画在两边。 */
const FOLDER_HEIGHT = 144;
/** 示意图和组件介绍同一种画法：模块在中间，左边是输入，右边是输出。中间那张和画布上的模块卡是同一张脸。 */
function ModuleSpecimen({ module, ports, kinds }: { module: ModuleKind; ports: readonly ModulePort[]; kinds: readonly string[] }) {
  const { name, line } = MODULES[module], members = kinds.map((kind, index) => ({ id: `${index}`, kind, title: componentTitle(kind) })), side = (direction: ModulePort['direction']) => ports.filter(port => port.direction === direction).map(port => <li key={port.id} data-control={port.type === 'control' || undefined}>{port.name}</li>);
  return <figure className="intro-specimen" data-module={module} aria-label={`${name}的样子`}>
    <ul className="intro-ports" data-side="in" aria-label="输入">{side('input')}</ul>
    <div className="intro-folder"><FolderFace name={name} members={members} height={FOLDER_HEIGHT} title={line} foot="双击进去看" /></div>
    <ul className="intro-ports" data-side="out" aria-label="输出">{side('output')}</ul>
  </figure>;
}
function PortList({ heading, items, ports, none }: { heading: string; items: readonly ModuleIntroPort[]; ports: readonly ModulePort[]; none?: string | undefined }) {
  const shown = ports.flatMap(port => { const item = items.find(item => item.port === port.id); return item ? [{ ...item, name: port.name }] : []; });
  if (!shown.length && !none) return null;
  return <section><h3>{heading}</h3>{shown.length ? <ul>{shown.map(item => <li key={item.port}><strong>{item.name}</strong>：{item.text}</li>)}</ul> : <p>{none}</p>}</section>;
}
/** 一个模块一页：长什么样、管什么、输入什么、输出什么、里面有哪几样。kinds 是现在收在里面的几种，同一种有几张就写几遍。 */
export function ModuleIntroPage({ module, ports, kinds }: { module: ModuleKind; ports: readonly ModulePort[]; kinds: readonly string[] }) {
  const intro = MODULE_INTROS[module];
  const inputs = ports.filter(port => port.direction === 'input');
  const outputs = ports.filter(port => port.direction === 'output').sort((a, b) => moduleOutputOrder(a.id, b.id));
  return <div className="intro-page">
    <ModuleSpecimen module={module} ports={[...inputs, ...outputs]} kinds={kinds} />
    <section className="intro-like"><h3>管什么</h3>{intro.does.split('\n').map(line => <p key={line}>{line}</p>)}</section>
    <div className="intro-columns">
      <PortList heading="输入什么" items={intro.takes} ports={inputs} none={intro.takesNone} />
      <PortList heading="输出什么" items={intro.gives} ports={outputs} />
    </div>
    <section><h3>里面有哪几样</h3><ul className="intro-inside">{[...new Set(kinds)].map(kind => { const count = kinds.filter(item => item === kind).length; return <li key={kind}><ComponentIcon kind={kind} />{componentTitle(kind)}{count > 1 && `（${count} 张）`}</li>; })}</ul></section>
  </div>;
}

export interface ModuleIntrosInput {
  /** 现在开着的是哪一份草稿。换了一份，已经收着的模块不算刚收成的：从上一关带过来的、替他收好的，都不弹。 */
  readonly documentKey: string;
  readonly graph: CanvasGraph; readonly groups: readonly CanvasModule[];
  /** 别的弹窗都关了，可以弹。 */
  readonly ready: boolean;
  /** 这个模块现在露哪几个口。 */
  ports(module: ModuleKind): readonly ModulePort[];
}
/** 模块的介绍：收成的时候弹一次，看过就不再弹。撤销了、又收一次，也不再弹。 */
export function useModuleIntros({ documentKey, graph, groups, ready, ports }: ModuleIntrosInput) {
  const met = useMemo(() => createComponentsMet(MODULES_MET_KEY), []), [, setClosed] = useState(0);
  const seen = useRef<{ key: string; had: ReadonlySet<ModuleKind>; fresh: readonly ModuleKind[] }>({ key: '', had: new Set(), fresh: [] });
  const now = groups.map(item => item.module);
  // 刚收成的排着队：正忙着的时候收成的，等得空了再弹。还没轮到就撤销了，不弹。
  if (seen.current.key !== documentKey) seen.current = { key: documentKey, had: new Set(now), fresh: [] };
  else if (now.length !== seen.current.had.size || now.some(module => !seen.current.had.has(module))) seen.current = { key: documentKey, had: new Set(now), fresh: [...seen.current.fresh, ...now.filter(module => !seen.current.had.has(module))] };
  const module = seen.current.fresh.find(module => now.includes(module) && !met.has(module)), open = ready && module !== undefined;
  const close = () => { if (module) met.mark([module]); setClosed(count => count + 1); };
  const kinds = module ? keptModule(groups, module)?.nodeIds.flatMap(id => graph.nodes.find(node => node.id === id)?.kind ?? []) ?? [] : [];
  return {
    open,
    dialog: open ? <CenterDialog icon="folder" key={module} className="intro-dialog" kicker="新模块" title={MODULES[module].name} close={close} actions={<button type="button" className="primary" data-autofocus onClick={close}>知道了</button>}>
      <ModuleIntroPage module={module} ports={ports(module)} kinds={kinds} />
    </CenterDialog> : null,
  };
}
