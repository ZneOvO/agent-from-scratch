// 步骤上的弹窗（docs/plans/browser-only/guide-popups-spec.md）：讲概念的卡片、“看这里”的气泡、写进组件以后的一句反馈。
// 步骤里写了什么由 guide.ts 定，这里只管开和关。
import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { CoachBubble } from '../../ui/Coach';
import { coachSeen, markCoachSeen } from '../../ui/coach-tour';
import { ConceptCard } from '../guide/ConceptCard';
import type { GuideCard, GuideStep } from './guide';

export interface StepPopups {
  /** 卡片正开着，别的弹窗和“帮我做这一步”等一等。 */
  open: boolean;
  /** 卡片和气泡。 */
  popup: ReactNode;
  /** 再打开这张卡片。 */
  showCard(card: GuideCard): void;
}
/** ready：没在运行，也没有别的弹窗。seen 记下看过了这一处。 */
export function useStepPopups({ step, ready, root, seen }: { step: GuideStep | undefined; ready: boolean; root: RefObject<HTMLElement | null>; seen(id: string): void }): StepPopups {
  // 卡片讲的是概念，演示和正式模式看过一次就够，记在同一份里。
  const [shown, setShown] = useState<GuideCard | null>(null), [, setClosed] = useState(0), due = step?.card && !coachSeen(`card-${step.card}`, false) ? step.card : null;
  const card = ready ? shown ?? due : null, look = ready && !card ? step?.look : undefined;
  // 看过没有记在存储里，关了要自己重画一遍。
  const close = () => { if (card) markCoachSeen(`card-${card}`, false); setShown(null); setClosed(count => count + 1); };
  // Esc 也算看完：不然气泡收了就叫不回来，这一步会卡住。
  const read = () => { if (look) seen(look.id); };
  return {
    open: card !== null, showCard: setShown,
    popup: <>{card && <ConceptCard card={card} close={close} />}
      {look && <CoachBubble key={look.id} target={() => root.current?.querySelector(look.at) ?? null} kicker="看这里" title={look.title} lines={look.lines} close={read}><button type="button" className="primary" onClick={read}>看完了</button></CoachBubble>}</>,
  };
}

/** 替学习者把字写进了组件：画布下方说一句，画布上把那个组件圈一会儿。不然组件没打开时，看着什么也没发生。 */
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
