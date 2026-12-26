import { useMemo, useState } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
import { ComponentIcon } from '../../editor/sharedcanvas/ComponentGraphic';
import { componentAppearance, componentTitle, portName, portTaught } from '../../editor/sharedcanvas/visual-model';
import { CANVAS_COMPONENTS, isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { COMPONENT_INTROS, createComponentsMet, introPage } from './component-intros';
import type { IntroPort } from './component-intros';
import { AgentPage } from './AgentMap';
import { coachSeen, markCoachSeen } from '../../ui/coach-tour';
import './component-intro.css';

/** 一个组件这一关看得见的端口。执行线的出口算输出，`control` 标出来，画法不一样。 */
export interface IntroPorts {
  readonly inputs: readonly { name: string; control?: boolean }[];
  readonly outputs: readonly { name: string; control?: boolean }[];
}

/** 画在画布上的关（第 1–8 关）：画布上看得见的端口，去掉每个组件都有的“进入”“继续”，再去掉这一关还没教的。 */
export function teachingIntroPorts(kind: string, level: number): IntroPorts {
  const ports = CANVAS_COMPONENTS.find(item => item.kind === kind)?.ports.filter(port => port.name !== 'enter' && port.name !== 'next' && portTaught(kind, port, level)) ?? [];
  const pick = (direction: 'input' | 'output') => ports.filter(port => port.direction === direction).map(port => ({ name: port.name, control: port.type === 'control' }));
  return { inputs: pick('input'), outputs: pick('output') };
}
/** 还用老接线页的会话关（第 9 关起）：能力定义里的数据端口，加上“继续”以外的出口。 */
export function sessionIntroPorts(definitions: readonly { id: string; inputs: readonly { name: string }[]; outputs: readonly { name: string }[]; exits: readonly string[] }[], kind: string): IntroPorts {
  const definition = definitions.find(item => item.id === kind);
  return {
    inputs: definition?.inputs.map(port => ({ name: port.name })) ?? [],
    outputs: [...definition?.outputs.map(port => ({ name: port.name })) ?? [], ...definition?.exits.filter(exit => exit !== 'next').map(exit => ({ name: exit, control: true })) ?? []],
  };
}

/** 画布上的组件分两种样子：做事的，和只给数据的。还没上画布的几种（第 6 关起的），老接线图不分。 */
const introRole = (kind: string) => !CANVAS_COMPONENTS.some(item => item.kind === kind) ? undefined : isDataOnlyKind(kind) ? 'data' : 'act';

/** 示意图：组件在中间，左边是收的端口，右边是给的端口。只是画出来看，不能拖、不能接。 */
export function IntroSpecimen({ kind, ports }: { kind: string; ports: IntroPorts }) {
  // 成对讲的那一页，标题说的是两种；画在这里的一张写它自己的名字。
  const intro = COMPONENT_INTROS[kind], appearance = componentAppearance(kind), title = !intro || intro.pair ? componentTitle(kind) : intro.title;
  const label = (name: string, list: readonly IntroPort[] | undefined) => list?.find(item => item.port === name)?.label ?? portName(kind, name);
  return <figure className="intro-specimen" data-tone={appearance.tone} data-role={introRole(kind)} aria-label={`${title}的样子`}>
    <ul className="intro-ports" data-side="in" aria-label="收">{ports.inputs.map(port => <li key={port.name} data-control={port.control || undefined}>{label(port.name, intro?.takes)}</li>)}</ul>
    <div className="intro-body"><span className="intro-icon" aria-hidden="true"><ComponentIcon kind={kind} /></span><strong>{title}</strong><small>{appearance.caption}</small></div>
    <ul className="intro-ports" data-side="out" aria-label="给">{ports.outputs.map(port => <li key={port.name} data-control={port.control || undefined}>{label(port.name, intro?.gives)}</li>)}</ul>
  </figure>;
}

function PortList({ kind, heading, items, ports, none }: { kind: string; heading: string; items: readonly IntroPort[]; ports: IntroPorts['inputs']; none: string | undefined }) {
  const shown = items.filter(item => ports.some(port => port.name === item.port));
  if (!shown.length && !none) return null;
  return <section><h3>{heading}</h3>{shown.length ? <ul>{shown.map(item => <li key={item.port}><strong>{item.label ?? portName(kind, item.port)}</strong>：{item.text}</li>)}</ul> : <p>{none}</p>}</section>;
}

/** 一个组件一页：长什么样、在驿站里比作什么、收什么、给什么。 */
export function ComponentIntroPage({ kind, ports, pairPorts }: { kind: string; ports: IntroPorts; /** 同一页还讲的那种组件的端口。 */ pairPorts?: IntroPorts | undefined }) {
  const intro = COMPONENT_INTROS[kind];
  if (!intro) return null;
  return <div className="intro-page">
    {intro.pair && pairPorts && <IntroSpecimen kind={intro.pair} ports={pairPorts} />}
    <IntroSpecimen kind={kind} ports={ports} />
    <section className="intro-like"><h3>在驿站里</h3>{intro.like.split('\n').map(line => <p key={line}>{line}</p>)}</section>
    {intro.when && <section className="intro-like"><h3>什么时候轮到它</h3><p>{intro.when}</p></section>}
    <div className="intro-columns">
      <PortList kind={kind} heading="收什么" items={intro.takes} ports={ports.inputs} none={intro.takesNone} />
      <PortList kind={kind} heading="给什么" items={intro.gives} ports={ports.outputs} none={intro.givesNone} />
    </div>
  </div>;
}

/** agent：第一关一开头，组件介绍前面先放一页“Agent 是什么”。合在一个弹窗里翻，不关了又开。 */
interface IntroDialogProps { kinds: readonly string[]; agent: boolean; ports(kind: string): IntroPorts; replay: boolean; close(): void }
const AGENT = 'agent';
function ComponentIntroDialog({ kinds, agent, ports, replay, close }: IntroDialogProps) {
  const pages = agent ? [AGENT, ...kinds] : kinds, [at, setAt] = useState(0), kind = pages[Math.min(at, pages.length - 1)]!, last = at >= pages.length - 1, count = pages.length > 1 ? ` ${at + 1} / ${pages.length}` : '';
  return <CenterDialog className="intro-dialog" kicker={replay ? '组件介绍' : `${kind === AGENT ? '开始之前' : '新组件'}${count}`} title={kind === AGENT ? 'Agent 是什么' : COMPONENT_INTROS[kind]?.title ?? kind} close={close}
    actions={<>{at > 0 && <button type="button" onClick={() => setAt(at - 1)}>上一个</button>}{last
      ? <button type="button" className="primary" data-autofocus onClick={close}>{replay ? '看好了' : '知道了'}</button>
      : <button type="button" className="primary" data-autofocus onClick={() => setAt(at + 1)}>下一个</button>}</>}>
    {kind === AGENT ? <AgentPage /> : <ComponentIntroPage key={kind} kind={kind} ports={ports(kind)} pairPorts={COMPONENT_INTROS[kind]?.pair ? ports(COMPONENT_INTROS[kind]!.pair!) : undefined} />}
  </CenterDialog>;
}

/**
 * 新组件的介绍（访谈记录意见 5）。`due` 是这个任务新出现的组件；`ready` 时，没看过的自动一页一页放。
 * 看完记成看过，交出 `flash`，让组件箱或画布上的新组件闪一下。`show` 是在组件详情里再看一页。
 * 看过没有，演示和正式模式记在同一份里：刚在一边看过，另一边不再放（清单第 15 条）。
 */
export function useComponentIntros({ due, agent = false, quiet, ready, ports }: { due: readonly string[]; /** 轮到某一步才介绍的那几种，这时卡已经拿出来了：看完不在组件箱里闪，免得以为还要再拿一张。 */ quiet?(kind: string): boolean; /** 第一关一开头：前面加一页“Agent 是什么”。 */ agent?: boolean; ready: boolean; ports(kind: string): IntroPorts }) {
  const met = useMemo(() => createComponentsMet(), []);
  const [replaying, setReplaying] = useState<string | null>(null);
  const [flash, setFlash] = useState<readonly string[]>([]);
  // 只为让关掉以后重新算一遍：记成看过的东西在存储里。
  const [, setClosed] = useState(0);
  const pending = due.filter(kind => COMPONENT_INTROS[kind] && !met.has(kind));
  const opening = agent && !coachSeen('card-agent', false), auto = ready && (opening || pending.length > 0), open = auto || replaying !== null;
  const close = () => {
    if (replaying !== null) { setReplaying(null); return; }
    if (opening) markCoachSeen('card-agent', false);
    met.mark(pending); setFlash(pending.filter(kind => !quiet?.(kind)).flatMap(kind => [kind, COMPONENT_INTROS[kind]?.pair ?? []].flat())); setClosed(count => count + 1);
  };
  return {
    open,
    dialog: open ? <ComponentIntroDialog key={replaying ?? pending.join(' ')} kinds={replaying !== null ? [replaying] : pending} agent={opening && replaying === null} replay={replaying !== null} ports={ports} close={close} /> : null,
    /** 这个组件的介绍看过了。 */
    met: (kind: string) => met.has(introPage(kind)),
    /** 这个组件有没有介绍页。 */
    has: (kind: string) => !!COMPONENT_INTROS[introPage(kind)],
    show: (kind: string) => { if (COMPONENT_INTROS[introPage(kind)]) setReplaying(introPage(kind)); },
    flash,
    /** 闪完了。 */
    flashed: () => setFlash([]),
  };
}
