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
      <div className="concept-pair">
        <figure><figcaption>人写的登记单</figcaption><p>寄到：码头镇<br />每周：3 次<br />每次：2 封</p></figure>
        <figure><figcaption>同一张，写成 JSON</figcaption><pre>{'{ "destination": "码头镇",\n  "timesPerWeek": 3,\n  "lettersPerTime": 2 }'}</pre></figure>
      </div>
      <dl className="concept-names">{[['destination', '寄到哪里'], ['timesPerWeek', '每周寄几次'], ['lettersPerTime', '每次寄几封'], ['reminders', '三条寄信提醒']].map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
    </>,
  },
};
export const cardTitle = (card: GuideCard): string => CARDS[card].title;

export function ConceptCard({ card, close }: { card: GuideCard; close(): void }) {
  const { title, body } = CARDS[card];
  return <CenterDialog className="concept-card" kicker="先认识一样东西" title={title} close={close} actions={<button type="button" className="primary" data-autofocus onClick={close}>知道了</button>}>{body}</CenterDialog>;
}
