// 第九关的确认卡在本地后端这一头：运行停在“询问”时，问题放在这里，会话页读出来弹卡，站长点了按钮再交回运行。
// 一次运行同一时间最多问一件（一批请求照顺序过门禁，问到哪条就停在哪条）。
// 卡开着时点停止或刷新：运行的停止信号一到，这里就撤掉这张卡，运行照第五关的规矩停下，这条请求不执行。细案第七节。
import { PermissionAnswerSchema, PermissionQuestionSchema } from '@agent-learning/contracts';
import type { PermissionAnswer, PermissionQuestion } from '@agent-learning/contracts';

interface Waiting { question: PermissionQuestion; resolve(answer: PermissionAnswer): void }

export class PermissionPrompts {
  private readonly waiting: Waiting[] = [];
  private readonly listeners = new Set<() => void>();

  /** 运行引擎调用：把问题挂出来，等站长答。signal 是运行的停止信号。 */
  ask(question: PermissionQuestion, signal: AbortSignal): Promise<PermissionAnswer> {
    const fixed = PermissionQuestionSchema.parse(question);
    if (signal.aborted) return Promise.reject(signal.reason ?? new Error('PERMISSION_ABORTED'));
    return new Promise<PermissionAnswer>((resolve, reject) => {
      const entry: Waiting = { question: fixed, resolve: answer => { signal.removeEventListener('abort', abort); this.remove(entry); resolve(answer); } };
      const abort = () => { this.remove(entry); reject(signal.reason ?? new Error('PERMISSION_ABORTED')); };
      signal.addEventListener('abort', abort, { once: true });
      this.waiting.push(entry); this.notify();
    });
  }
  /** 现在要弹的那张卡。没有在等的就是 null。 */
  current(): PermissionQuestion | null { return this.waiting[0] ? structuredClone(this.waiting[0].question) : null; }
  /**
   * 站长点了按钮。卡已经撤了（运行停了、别处答过了）就返回 null。
   * 规则要问的卡没有“以后都允许”，点了也不算。返回答到的那张卡，页面用它把“以后都允许”的规则写进方案。
   */
  answer(runId: string, toolCallId: string, answer: PermissionAnswer): PermissionQuestion | null {
    const entry = this.waiting.find(item => item.question.runId === runId && item.question.toolCallId === toolCallId);
    const parsed = PermissionAnswerSchema.safeParse(answer);
    if (!entry || !parsed.success || parsed.data === 'always' && !entry.question.alwaysRule) return null;
    const question = structuredClone(entry.question);
    entry.resolve(parsed.data);
    return question;
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private remove(entry: Waiting) {
    const index = this.waiting.indexOf(entry);
    if (index >= 0) { this.waiting.splice(index, 1); this.notify(); }
  }
  private notify() { for (const listener of [...this.listeners]) listener(); }
}
