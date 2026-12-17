import type { ReactNode } from 'react';
import './guide-shared.css';

export interface BeforeAfterSide {
  /** 栏头，例如“加工牌之前”。 */
  readonly label: string;
  /** 这一次的内容。没有就写 missing。 */
  readonly content: ReactNode | null;
  /** 没有内容时写的话，例如“导入时没试”。 */
  readonly missing?: string;
}
/** 前后对照：同一封信补之前和补之后的两次，并排放。窄的地方上下排。画布关的运行结果和会话关的对照弹窗都用它。 */
export function BeforeAfter({ before, after, title = '前后对照' }: { before: BeforeAfterSide; after: BeforeAfterSide; title?: string }) {
  return <section className="before-after" aria-label={title}>{[before, after].map((side, index) =>
    <div key={index} className="before-after-side" data-side={index ? 'after' : 'before'}><small>{side.label}</small>{side.content ?? <p className="before-after-missing">{side.missing ?? '没有'}</p>}</div>)}
  </section>;
}
