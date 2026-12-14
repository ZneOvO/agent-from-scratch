import { PLATFORM_DEFAULTS } from '@agent-learning/contracts';
import type { Draft, SaveDraftResult, WorkspaceStore } from '@agent-learning/contracts';

export type SaveState = { status: 'saved' | 'pending' | 'saving' | 'failed' | 'conflict'; message: string; result?: SaveDraftResult };
/** One serial writer per editor. Edits during a transaction survive the returned older revision. */
export class DraftAutosave {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: Draft | undefined;
  private writing: Promise<void> | undefined;
  private expectedRevision: number;
  private paused = false;
  constructor(private readonly store: WorkspaceStore, draft: Draft, private readonly notify: (state: SaveState) => void, private readonly saved: (draft: Draft) => void) { this.expectedRevision = draft.revision; }
  edit(draft: Draft): void {
    this.pending = structuredClone(draft);
    if (this.paused) return;
    this.notify({ status: 'pending', message: '有未保存的修改' });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush(); }, PLATFORM_DEFAULTS.autosaveDelayMs);
  }
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.writing) { await this.writing; if (this.pending && !this.paused) await this.flush(); return; }
    if (!this.pending || this.paused) return;
    const value = this.pending; this.pending = undefined;
    this.notify({ status: 'saving', message: '正在写入本地…' });
    this.writing = (async () => {
      const result = await this.store.saveDraft(value, this.expectedRevision);
      if (result.status === 'saved') {
        this.expectedRevision = result.draft.revision;
        this.saved(result.draft);
        this.notify({ status: this.pending ? 'pending' : 'saved', message: this.pending ? '有新的修改等待保存' : '已保存到当前浏览器', result });
      } else {
        this.pending ??= value;
        this.paused = true;
        this.notify({ status: result.status, message: result.status === 'conflict' ? '另一标签已修改此草稿。两个版本已保留，请选择恢复。' : result.diagnostics.map(item => item.message).join('\n'), result });
      }
    })().finally(() => { this.writing = undefined; });
    await this.writing;
    if (this.pending && !this.paused) await this.flush();
  }
  retry(): Promise<void> { this.paused = false; return this.flush(); }
  async resolve(draft: Draft, expectedRevision: number): Promise<void> { this.expectedRevision = expectedRevision; this.pending = draft; this.paused = false; await this.flush(); }
  dispose(): void { clearTimeout(this.timer); }
}
