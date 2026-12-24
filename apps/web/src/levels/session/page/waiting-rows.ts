// 输入框上面那几行：存了、发了，还没用上的（session-page-spec.md 第四节）。用上了就从这里消失，进到对话里。
import type { SessionArchive, SessionInput } from '@agent-learning/contracts';
import { sessionInputState } from '../../../workspace/session-input-state';

export interface WaitingRow {
  readonly input: SessionInput; readonly label: string; readonly canEdit: boolean; readonly canWithdraw: boolean;
  /** 自己有没有“开始运行”。底下那个大的跑的就是它，这一行就不再放一个。 */
  readonly canStart: boolean; readonly byMainButton: boolean;
}
const WAITING = ['pendingSubmit', 'pending', 'paused'];
/** kept：底下那个“开始运行”这时候会跑的那一条。 */
export function waitingRows(archive: SessionArchive, { activeRunId, kept }: { activeRunId: string | null; kept: string | null }): WaitingRow[] {
  const last = [...archive.reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1), latest = activeRunId ?? last?.runId ?? null;
  // 正在另一个标签页里跑的，也是正在跑。
  const running = activeRunId ?? (last && ['queued', 'running'].includes(last.status) ? last.runId : null), run = { runId: running, ended: last?.status ?? null };
  // 看到了、没递给她的补充，只说最近那一次的：以前那次的，接好线重发过，再摆着就乱了。
  return archive.inputs.filter(input => WAITING.includes(input.state) || input.kind === 'supplement' && input.state === 'consumed' && !input.effectiveCallId && input.consumedByRunId === latest)
    .sort((a, b) => a.sequence - b.sequence).map(input => {
      const state = sessionInputState(input, run), main = !running && input.inputId === kept;
      return { input, label: state.label, canEdit: state.canEdit, canWithdraw: state.canWithdraw, canStart: state.canContinue && !running && !main, byMainButton: main };
    });
}
