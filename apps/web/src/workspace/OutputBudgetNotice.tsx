import './output-budget-notice.css';

/** 旧草稿的单次回复上限会自动换成现在的默认值，换好了不再通知（experience-interview.md 第四节第 8 条）。
 * 只有没换成的时候才出现：说清楚哪里没成，给一个重试。 */
export function OutputBudgetNotice(p: { pending: boolean; busy: boolean; error: string; retry(): void }) {
  if (!p.error) return null;
  return <section className="output-budget-notice" aria-label="回复上限调整提示" role="status">
    <p role="alert">{p.error}<button disabled={p.pending || p.busy} onClick={p.retry}>重试调整回复上限</button></p>
  </section>;
}
