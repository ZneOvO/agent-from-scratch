import './output-budget-notice.css';
import { useState } from 'react';
import type { OutputBudgetMigration } from '@agent-learning/contracts';
import { Icon } from '../ui/Icon';
import { BUDGET_MIGRATION_VERSION } from './output-budget-migration';

/** Closing the notice is a reading preference, not part of the draft: it is remembered per draft and per
 * outcome in this browser profile, so the same message does not come back, while a different outcome does. */
const dismissedKey = (migration: OutputBudgetMigration) => `agent-learning-budget-notice-dismissed:${migration.version}:${migration.identity}:${migration.state}`;
const wasDismissed = (migration: OutputBudgetMigration) => { try { return localStorage.getItem(dismissedKey(migration)) === '1'; } catch { return false; } };

export function OutputBudgetNotice(p: { migration?: OutputBudgetMigration | undefined; pending: boolean; busy: boolean; error: string; undo(): void; retry(): void; inspect(nodeId: string): void }) {
  // 按上一版检查过的马上会再检查一次，它的结果不用再说。
  const migration = p.migration?.version === BUDGET_MIGRATION_VERSION ? p.migration : undefined;
  const [closed, setClosed] = useState('');
  // Background checks and outcomes that ask nothing of the learner stay quiet; only a failure or a real change shows.
  if (migration?.state === 'checked' || migration?.state === 'chosen' || migration?.state === 'invalidated') return null;
  if (!migration && !p.error) return null;
  // A failure always shows; a plain report can be put away for good.
  if (migration && !p.error && (closed === dismissedKey(migration) || wasDismissed(migration))) return null;
  const close = migration && !p.error ? () => { try { localStorage.setItem(dismissedKey(migration), '1'); } catch { /* Without storage it stays closed for this visit. */ } setClosed(dismissedKey(migration)); } : null;
  return <section className="output-budget-notice" aria-label="回复上限调整提示" role="status">
    {migration?.state === 'upgraded' && <><p><strong>LLM Call 的单次回复上限已调到 32768，开着思考也不容易写到一半就断。</strong>之前的结果要重新运行才算数。</p><div>{migration.changes.map((change, index) => <button key={change.nodeId} onClick={() => p.inspect(change.nodeId)}>查看 LLM Call{migration.changes.length > 1 ? ` ${index + 1}` : ''}（原来是 {change.tokens}）</button>)}<button disabled={p.pending || p.busy} onClick={p.undo}>改回原来的值</button></div></>}
    {migration?.state === 'undone' && <p>已改回原来的值，以后不会再自动调整。需要时，可以在 LLM Call 里点“恢复默认值（32768）”。</p>}
    {p.error && <p role="alert">{p.error}<button disabled={p.pending || p.busy} onClick={p.retry}>重试调整回复上限</button></p>}
    {close && <button className="icon-button output-budget-close" aria-label="关闭这条提示" title="关闭后不再显示" onClick={close}><Icon name="close" size={15} /></button>}
  </section>;
}
