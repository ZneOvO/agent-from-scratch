// 步骤上的弹窗（docs/plans/browser-only/guide-popups-spec.md）：讲概念的卡片、“看这里”的气泡、要填的那一栏旁边的提醒、演示里替人写进组件以后的一句反馈。
// 步骤里写了什么由 guide.ts 定，这里只管开和关。
import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { CoachBubble } from '../../ui/Coach';
import { coachSeen, markCoachSeen } from '../../ui/coach-tour';
import { ConceptCard } from '../guide/ConceptCard';
import { LATEST } from './guide';
import type { GuideCard, GuideLook, GuideStep, GuideTip } from './guide';

export interface StepPopupsInput {
  step: GuideStep | undefined;
  /** 没在运行，也没有别的弹窗。 */
  ready: boolean;
  root: RefObject<HTMLElement | null>;
  /** 要看的那块东西开着没有。unread 是开着，可是这次的记录没读到。 */
  shown: 'ready' | 'unread' | null;
  /** “本轮详情”正摆着第几次。 */
  turn: number | null;
  /** 员工现在的名字，替换要照抄的话里的 `{员工}`。 */
  staff: string;
  /** 记下看完了这一处。 */
  seen(id: string): void;
}
export interface StepPopups {
  /** 卡片正开着，别的弹窗和“帮我做这一步”等一等。 */
  open: boolean;
  popup: ReactNode;
  /** 再打开这张卡片。 */
  showCard(card: GuideCard): void;
  /** 要看的已经摆在眼前，就差点“看完了”。没到这一步是 null。 */
  read: (() => void) | null;
}
export function useStepPopups({ step, ready, root, shown, turn, staff, seen }: StepPopupsInput): StepPopups {
  // 卡片讲的是概念，演示和正式模式看过一次就够，记在同一份里。
  const [asked, setAsked] = useState<GuideCard | null>(null), [, setClosed] = useState(0), due = step?.card && !coachSeen(`card-${step.card}`, false) ? step.card : null;
  const card = ready ? asked ?? due : null, look = ready && !card && shown ? step?.look : undefined, tip = ready && !card ? step?.tip : undefined;
  // 看过没有记在存储里，关了要自己重画一遍。
  const close = () => { if (card) markCoachSeen(`card-${card}`, false); setAsked(null); setClosed(count => count + 1); };
  const elsewhere = Boolean(look?.turn && shown === 'ready' && turn !== look.turn), read = look && !elsewhere ? () => seen(look.id) : null;
  return {
    open: card !== null, showCard: setAsked, read,
    popup: <>{card && <ConceptCard card={card} close={close} />}
      {look && (read ? <LookBubble key={look.id} look={look} root={root} unread={shown === 'unread'} read={read} />
        // 还没切到要看的那一次：先指着那个按钮。这时不拦 Esc，照旧关详情。
        : <CoachBubble key={`${look.id}-turn`} target={() => root.current?.querySelector(`${LATEST}.detail-activations button:nth-of-type(${look.turn})`) ?? null} kicker="看这里" title="先点这里" lines={[`切到“第 ${look.turn} 次”。`]} />)}
      {tip && <TipBubble key={step!.id} tip={tip} root={root} staff={staff} />}</>,
  };
}

/** “看这里”。Esc 也算看完：不然气泡收了就叫不回来，这一步会卡住。找不到要指的那一块（比如开着“显示开发信息”，画法不一样），就指着整页。 */
function LookBubble({ look, root, unread, read }: { look: GuideLook; root: RefObject<HTMLElement | null>; unread: boolean; read(): void }) {
  const find = () => { const page = root.current; return (unread ? null : page?.querySelector(look.at)) ?? page?.querySelector(LATEST.trim()) ?? page?.querySelector('.letter-results') ?? null; };
  return <CoachBubble target={find} kicker="看这里" title={unread ? '没读到这次的记录' : look.title} lines={unread ? ['可以先往下走。'] : look.lines} close={read}><button type="button" className="primary" onClick={read}>看完了</button></CoachBubble>;
}

/** 要填的那一栏旁边的提醒。填好了自己收；点“知道了”先收着，关掉设置再打开又会提醒。 */
function TipBubble({ tip, root, staff }: { tip: GuideTip; root: RefObject<HTMLElement | null>; staff: string }) {
  const hidden = useRef(false), [copied, setCopied] = useState(false), named = (text: string) => text.replaceAll('{员工}', staff);
  const find = () => {
    const element = root.current?.querySelector(tip.at) ?? null;
    if (!element) hidden.current = false;
    return element && !hidden.current && !tip.filled(element, staff) ? element : null;
  };
  const close = () => { hidden.current = true; };
  const copy = () => { void navigator.clipboard?.writeText(named(tip.copy!)).then(() => setCopied(true), () => { /* 浏览器不让复制，还能自己照着打。 */ }); };
  return <CoachBubble target={find} kicker="填这里" title={tip.title} lines={tip.lines.map(named)} close={close}>
    {tip.copy && <button type="button" onClick={copy}>{copied ? '已复制' : '复制'}</button>}
    <button type="button" className="primary" onClick={close}>知道了</button>
  </CoachBubble>;
}

/** 演示里“帮我做这一步”把字写进了组件：画布下方说一句，画布上把那个组件圈一会儿。不然组件没打开时，看着什么也没发生。 */
const WRITTEN_MS = 3000;
export function useWritten() {
  const [written, setWritten] = useState<{ nodeId: string; stamp: number } | null>(null), count = useRef(0);
  useEffect(() => { if (!written) return; const timer = setTimeout(() => setWritten(null), WRITTEN_MS); return () => clearTimeout(timer); }, [written]);
  return {
    spot: written && { nodeId: written.nodeId, label: '已写进这里，双击能看' },
    show: (nodeId: string) => setWritten({ nodeId, stamp: ++count.current }),
    /** right 是右边那一栏盖住多宽，让开它再居中。 */
    toast: (right: number) => <div className="guide-toast" role="status" style={{ right }}>{written && <span key={written.stamp} className="ui-toast">已写进工牌</span>}</div>,
  };
}
