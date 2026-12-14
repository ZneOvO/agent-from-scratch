import type { SessionFeedback } from '../../api/session-feedback';
import { useShowDevInfo } from '../../ui/dev-info';
export function SessionErrorNotice({ feedback, saveFailed, busy, onAction }: { feedback: SessionFeedback; saveFailed: boolean; busy: boolean; onAction(action: NonNullable<SessionFeedback['action']>): void }) {
  const dev = useShowDevInfo();
  const action = saveFailed ? 'retrySave' : feedback.action === 'retrySave' ? 'recover' : feedback.action;
  return <section className="notice" role="alert" aria-label="会话操作反馈">
    <p>{saveFailed ? '有运行结果还没保存，已暂停。' : feedback.reason}</p>
    <p>{saveFailed ? '请先别关页面，点下面的按钮重试保存。' : feedback.next}</p>
    {action && <button disabled={busy} onClick={() => onAction(action)}>{({ organize: '去看已发送的输入', query: '查一下有没有发出去', recover: '刷新会话状态', rebind: '去接线重新连接模型', retrySave: '重试保存结果' })[action]}</button>}
    {dev && <details><summary>查看技术详情</summary><pre>{feedback.technical}</pre></details>}
  </section>;
}
