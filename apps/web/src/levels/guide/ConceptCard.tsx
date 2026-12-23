import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
import type { GuideCard } from '../canvas/guide';
import './concept-card.css';

/** 讲一个新概念的卡片。文字照抄 docs/plans/browser-only/guide-popups-spec.md 第六节，要改先改那里。 */
const CARDS: Record<GuideCard, { title: string; body: ReactNode }> = {
  json: {
    title: 'JSON 是什么',
    body: <>
      <p>给程序看的登记单。每一格先写名字，再写内容，用冒号隔开。人看着别扭，程序一眼就能读准。</p>
      <p>每一格的名字是定好的，程序照着名字去取，不会认错。人说的话每次写法都不一样，程序分不清哪句是地址。</p>
      <div className="concept-pair">
        <figure><figcaption>人写的登记单</figcaption><p>寄到：码头镇<br />每周：3 次<br />每次：2 封</p></figure>
        <figure><figcaption>同一张，写成 JSON</figcaption><pre>{'{ "destination": "码头镇",\n  "timesPerWeek": 3,\n  "lettersPerTime": 2 }'}</pre></figure>
      </div>
      <dl className="concept-names">{[['destination', '寄到哪里'], ['timesPerWeek', '每周寄几次'], ['lettersPerTime', '每次寄几封'], ['reminders', '三条寄信提醒']].map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
    </>,
  },
  wires: {
    title: '数据线和执行线',
    body: <>
      <p>以前先后是系统看着数据线替您排的。现在您也可以自己定，所以多了一种线。</p>
      <div className="concept-pair">
        <figure data-wire="data"><figcaption>数据线</figcaption><p>管“把什么交给谁”<br />圆的端口<br />例：消息组装 → LLM Call</p></figure>
        <figure data-wire="control"><figcaption>执行线</figcaption><p>管“接下来轮到谁”<br />方的端口<br />例：LLM Call → Tool Use</p></figure>
      </div>
      <p>只有做事的组件接执行线：LLM Call、Tool Use、实际输出。别的只给数据，谁要用，就在谁动手前现做一份。</p>
    </>,
  },
};
export const cardTitle = (card: GuideCard): string => CARDS[card].title;

export function ConceptCard({ card, close }: { card: GuideCard; close(): void }) {
  const { title, body } = CARDS[card];
  return <CenterDialog className="concept-card" kicker="先认识一样东西" title={title} close={close} actions={<button type="button" className="primary" data-autofocus onClick={close}>知道了</button>}>{body}</CenterDialog>;
}
