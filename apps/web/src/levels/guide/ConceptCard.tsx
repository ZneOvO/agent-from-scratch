import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
import type { GuideCard } from '../canvas/guide';
import './concept-card.css';

/** 讲一个新概念的卡片。文字照抄 docs/plans/browser-only/guide-popups-spec.md 第六节，要改先改那里。 */
const CARDS: Record<GuideCard, { title: string; body: ReactNode }> = {
  json: {
    title: 'JSON 是什么',
    body: <>
      <p>JSON 是一种给程序读的数据格式。这次用它写登记单。每一格先写名字，再写内容，中间用冒号隔开。</p>
      <p>试着找找三条提醒。方括号把它们放在同一格里。程序按格子的名字取值，整张表前后都不能加问候语。</p>
      <div className="concept-pair">
        <figure><figcaption>人写的登记单</figcaption><p>寄到：码头镇<br />每周：3 次<br />每次：2 封<br />提醒：写地址、贴邮票、封好信</p></figure>
        <figure><figcaption>同一张，写成 JSON</figcaption><pre>{'{ "destination": "码头镇",\n  "timesPerWeek": 3,\n  "lettersPerTime": 2,\n  "reminders": [\n    "写地址", "贴邮票", "封好信"\n  ] }'}</pre></figure>
      </div>
      <dl className="concept-names">{[['destination', '寄到哪里'], ['timesPerWeek', '每周寄几次'], ['lettersPerTime', '每次寄几封'], ['reminders', '三条寄信提醒']].map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
    </>,
  },
  wires: {
    title: '数据线和执行线',
    body: <>
      <p>以前先后是系统看着数据线替您排的。现在您也可以自己定，所以多了一种线。</p>
      <div className="concept-pair">
        <figure data-wire="data"><figcaption>数据线</figcaption><p>管“把什么交给谁”<br />圆的端口<br />例：工具定义 → LLM Call</p></figure>
        <figure data-wire="control"><figcaption>执行线</figcaption><p>管“接下来轮到谁”<br />方的端口<br />例：LLM Call → Tool Use</p></figure>
      </div>
      <p>只有做事的组件接执行线：LLM Call、Tool Use、实际输出。别的只给数据，不用排先后。</p>
    </>,
  },
};
export const cardTitle = (card: GuideCard): string => CARDS[card].title;

export function ConceptCard({ card, close }: { card: GuideCard; close(): void }) {
  const { title, body } = CARDS[card];
  return <CenterDialog className="concept-card" kicker="先认识一样东西" title={title} close={close} actions={<button type="button" className="primary" data-autofocus onClick={close}>知道了</button>}>{body}</CenterDialog>;
}
