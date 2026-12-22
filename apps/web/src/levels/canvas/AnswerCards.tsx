/** 一张资料卡：读得出来的才有。 */
export interface AnswerCard { title: string; notes: string; answers: readonly (readonly [field: string, value: string | number | boolean])[] }

/** 第四关两封信里问的六件事（packages/levels/src/forwarding-chain.ts），写成一句问话。真假的一律问“能不能”，答“可以／不可以”。 */
export const QUESTIONS: Readonly<Record<string, { ask: string; /** 数字后面的单位。 */ unit?: string }>> = {
  forwardMonths: { ask: '转寄管几个月', unit: '个月' },
  firstForwardFree: { ask: '头一回转寄能不能免费办' },
  formDaysAhead: { ask: '转寄单要在搬家前几天交', unit: '天' },
  proxySubmitAllowed: { ask: '转寄单能不能托人代交' },
  renewalFee: { ask: '续办一次几元', unit: '元' },
  renewAfterExpiryAllowed: { ask: '过了期还能不能续办' },
};

const filled = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
/** 回信是一叠资料卡，就读出来；多了一个字、少了一项都算读不出来，返回 null，照旧显示原文。 */
export function answerCards(reply: string): AnswerCard[] | null {
  let value: unknown;
  try { value = JSON.parse(reply); } catch { return null; }
  const cards = value && typeof value === 'object' ? (value as { cards?: unknown }).cards : undefined;
  if (!Array.isArray(cards) || !cards.length) return null;
  const read: AnswerCard[] = [];
  for (const card of cards as unknown[]) {
    const { title, notes, answers } = (card ?? {}) as Record<string, unknown>;
    if (!filled(title) || !filled(notes) || !answers || typeof answers !== 'object' || Array.isArray(answers)) return null;
    const entries = Object.entries(answers);
    if (entries.some(([, item]) => !['string', 'number', 'boolean'].includes(typeof item))) return null;
    read.push({ title, notes, answers: entries });
  }
  return read;
}

/** 数字带上单位，真假写成“可以／不可以”。她写成一段字的照抄，不替她补单位：写错了看得出来。 */
const said = (field: string, value: string | number | boolean) => typeof value === 'boolean' ? value ? '可以' : '不可以' : typeof value === 'number' && QUESTIONS[field]?.unit ? `${value} ${QUESTIONS[field].unit}` : String(value);

/** 第四关的回信：一份资料一张卡，标题、摘要，下面一行一个答案。原始的 JSON 收着，想看再点开。 */
export function AnswerCards({ cards, source }: { cards: readonly AnswerCard[]; source: string }) {
  return <div className="answer-cards">
    <ul aria-label="资料卡">{cards.map((card, index) => <li key={index}>
      <h4>{card.title}</h4>
      <p>{card.notes}</p>
      {card.answers.length ? <dl>{card.answers.map(([field, value]) => <div key={field}><dt>{QUESTIONS[field]?.ask ?? field}：</dt><dd>{said(field, value)}</dd></div>)}</dl> : <p className="answer-card-empty">这张卡里没写答案。</p>}
    </li>)}</ul>
    <details><summary>看原始的 JSON</summary><pre>{source}</pre></details>
  </div>;
}
