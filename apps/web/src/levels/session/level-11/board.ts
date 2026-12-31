// 第十一关页面背后的一块板：练习的记录（每次上午、下午跑完判几条）、彩排、交付那一轮、项目的三个样子、清空小本子。
// 会话页、项目页、交付页、引导都读它；整个页面一个工作区一块，切换关卡不丢正在跑的彩排和评测。
// 怎么判在 packages/evaluation（judgeAnniversaryMorning、judgeAnniversaryTrial、rehearseAnniversary、runAnniversaryRound），这里只管存、读和先后。
import { DELIVERY_SET_IDS, judgedTestFiles, noonProject, PRACTICE_SET_IDS, SessionConfigurationSnapshotSchema } from '@agent-learning/contracts';
import type { SessionConfigurationSnapshot, SolutionSpec } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from '../../../../../../packages/levels/src/anniversary-sets';
import type { AnniversaryRound, AnniversarySet, AnniversarySetId, AnniversaryStage, MemoryBook, ProjectFiles, RoundLock, SandboxTestResult, SessionArchive } from '@agent-learning/contracts';
import { evidenceConfiguration } from '../../../../../../packages/authoring/src';
import { judgeAnniversaryMorning, judgeAnniversaryTrial } from '../../../../../../packages/evaluation/src/anniversary-judge';
import { rehearseAnniversary } from '../../../../../../packages/evaluation/src/anniversary-rehearsal';
import type { AnniversaryTrialDriver } from '../../../../../../packages/evaluation/src/anniversary-trial';
import { trialRunFromRecords } from '../../../../../../packages/levels/src/anniversary-run';
import { topicPractice } from '../../../../../../packages/levels/src/integrated-level';
import type { AnniversaryLedger, AnniversaryLedgerValue, PracticeRecord, RehearsalRecord } from '../../../workspace/anniversary-ledger';
import { EMPTY_LEDGER } from '../../../workspace/anniversary-ledger';
import type { MemoryStore } from '../../../workspace/memory-store';
import { anniversaryBook, trialBook } from '../../../workspace/memory-store';
import type { ProjectStore } from '../../../workspace/project-store';
import type { RoundStore } from '../../../workspace/round-store';
import type { SessionAnniversaryNow } from '../guide';
import { DeliveryControl } from './delivery-control';
import { rulesChanged, withGroupRight } from './lesson-view';
import { practiceProject } from './routes';

type RunTests = (files: ProjectFiles) => Promise<SandboxTestResult>;
const NO_SANDBOX: SandboxTestResult = { status: 'crashed', message: '这次打开的页面连不上测试沙箱。' };
const same = (a: ProjectFiles, b: ProjectFiles) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(path => b[path] === a[path]);

export interface BoardOptions {
  workspaceId: string; ledger: AnniversaryLedger; rounds: RoundStore; projects: ProjectStore; memory: MemoryStore;
  runTests: RunTests | null;
  now?(): string; newId?(): string;
}
export interface BoardState extends Omit<SessionAnniversaryNow, 'workspaceId' | 'book'> {
  /** 会话页上方选的那份练习题。 */
  readonly setId: AnniversarySetId;
  /** 正在彩排哪份；没在彩排是 null。 */
  readonly rehearsing: AnniversarySetId | null;
  /** 正在判的练习运行。 */
  readonly judging: readonly string[];
  /** 读好了没有。 */
  readonly loaded: boolean;
  /** 练习那份项目现在是哪份题的哪个样子。刷新以后不知道，是 null（改动照这份题的上午底稿比）。 */
  readonly stage: { readonly setId: AnniversarySetId; readonly stage: AnniversaryStage } | null;
  /** 演示里“帮我做这一步”刚替他改好“没人在旁边那组”：改了哪几条。帮手页看到就把那组摆开；离开那一页就清掉。 */
  readonly fixed: readonly string[] | null;
}
/** 那次运行用的整份配置（方案、程序、上限）。交付通过时拿评测里的一次写正式记录。 */
export function runConfiguration(archive: SessionArchive, runId: string): SessionConfigurationSnapshot | null {
  const item = archive.evidence.find(entry => entry.envelope.payload.runId === runId && entry.envelope.payload.kind === 'report');
  const parsed = item ? SessionConfigurationSnapshotSchema.safeParse(evidenceConfiguration(archive, item)) : null;
  return parsed?.success ? parsed.data : null;
}
/** 在所有会话里找那次运行用的配置。 */
export function findConfiguration(archives: readonly SessionArchive[], runId: string): SessionConfigurationSnapshot | null {
  for (const archive of archives) if (archive.reports.some(report => report.runId === runId)) { const found = runConfiguration(archive, runId); if (found) return found; }
  return null;
}
/** 判了的几条是不是都绿：ids 不写就是 8 条都看。少了哪条也算没绿。 */
export function checksGreen(checks: readonly { id: number; ok: boolean }[], ids: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8]): boolean {
  return ids.every(id => checks.some(check => check.id === id && check.ok));
}
/** 这份题最近一次练习的上午、下午。 */
export const latestPractice = (now: Pick<SessionAnniversaryNow, 'practice'>, setId: AnniversarySetId, half: 'morning' | 'afternoon'): PracticeRecord | null =>
  [...now.practice].filter(item => item.setId === setId && item.half === half).sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null;
/** 这份题最近一次彩排。 */
export const latestRehearsal = (now: Pick<SessionAnniversaryNow, 'rehearsals'>, setId?: AnniversarySetId): RehearsalRecord | null =>
  [...now.rehearsals].filter(item => !setId || item.setId === setId).sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null;
/** 这份题彩排过、八条全绿的一次。 */
export const greenRehearsal = (now: Pick<SessionAnniversaryNow, 'rehearsals'>, setId: AnniversarySetId): RehearsalRecord | null =>
  [...now.rehearsals].filter(item => item.setId === setId && item.status === 'judged' && item.verdict.success).sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null;

export class AnniversaryBoard {
  private state: BoardState = { ...EMPTY_LEDGER, round: null, busy: false, setId: 'home', rehearsing: null, judging: [], loaded: false, stage: null, fixed: null, books: {} };
  private readonly listeners = new Set<() => void>();
  private rehearsal: AbortController | null = null;
  private delivery: DeliveryControl | null = null;
  private loading: Promise<void> | null = null;
  constructor(private readonly options: BoardOptions) {}

  getSnapshot = (): BoardState => this.state;
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private set(change: Partial<BoardState>) {
    const next = { ...this.state, ...change };
    this.state = { ...next, busy: next.rehearsing !== null || next.round?.status === 'running' };
    for (const listener of [...this.listeners]) listener();
  }
  private now() { return (this.options.now ?? (() => new Date().toISOString()))(); }
  private newId() { return (this.options.newId ?? (() => crypto.randomUUID()))(); }
  private ledger(value: AnniversaryLedgerValue) { this.set({ practice: value.practice, rehearsals: value.rehearsals }); }

  /** 读一遍存着的记录和最近一轮评测。只读一次；中途关掉页面没跑完的那一轮记作废。 */
  load(): Promise<void> {
    this.loading ??= (async () => {
      const [ledger, round] = await Promise.all([this.options.ledger.read(this.options.workspaceId), this.control().load()]);
      // 练习那份项目还是进关时的空样子（没有改动记录）：先换成本站的上午底稿。
      const project = await this.options.projects.read(practiceProject(this.options.workspaceId));
      if (project.files['CHANGELOG.md'] === undefined) { await this.options.projects.load(practiceProject(this.options.workspaceId), ANNIVERSARY_SETS.home.morning); this.set({ stage: { setId: 'home', stage: 'morning-draft' } }); }
      this.set({ practice: ledger.practice, rehearsals: ledger.rehearsals, round, loaded: true });
      await this.refreshBooks();
    })();
    return this.loading;
  }
  /** 重走这一关：练习、彩排的记录，两份练习题的小本子，练习那份项目，都回到刚进来时的样子。以前评测的几轮留着，不再当成最近一轮。 */
  async restart(): Promise<void> {
    if (this.state.busy) throw new Error('正在彩排或评测，等它跑完再重走。');
    await this.loading?.catch(() => undefined);
    const { workspaceId, ledger, rounds, memory, projects } = this.options;
    await Promise.all([ledger.clear(workspaceId), rounds.restart(workspaceId, this.now()), ...PRACTICE_SET_IDS.map(id => memory.clear(anniversaryBook(workspaceId, id)))]);
    await projects.load(practiceProject(workspaceId), ANNIVERSARY_SETS.home.morning);
    this.delivery = null; this.loading = null;
    this.set({ ...EMPTY_LEDGER, round: null, setId: 'home', judging: [], loaded: false, stage: { setId: 'home', stage: 'morning-draft' }, fixed: null, books: {} });
    await this.load();
  }
  /** 改动照哪份比：现在这个样子开始时的项目。 */
  stageFiles(): ProjectFiles {
    const stage = this.state.stage, setId = stage?.setId ?? this.state.setId, set = ANNIVERSARY_SETS[setId];
    if (!stage || stage.stage === 'morning-draft') return set.morning;
    const morning = latestPractice(this.state, setId, 'morning');
    if (!morning) return set.morning;
    return stage.stage === 'morning-done' ? morning.run.after : noonProject(morning.run.after, set);
  }

  /** “没人在旁边那组”里不对的，替他改好：只动那几条权限规则。apply 把改好的方案存下来；本来就都对就不存。 */
  fixGroup(solution: SolutionSpec, apply: (fixed: SolutionSpec) => void): void {
    const next = withGroupRight(solution);
    if (next !== solution) apply(next);
    this.set({ fixed: rulesChanged(solution, next) });
  }
  clearFixed(): void { if (this.state.fixed) this.set({ fixed: null }); }

  select(setId: AnniversarySetId): void { if (setId !== this.state.setId) this.set({ setId }); }

  /**
   * 把练习时跑完、还没判的运行判一遍记下来：上午判第 1、2 条；下午配上它接着的那次上午判 8 条。
   * 开始、结束时的项目从快照里读；读不到的跳过（运行中途关了页面）。一次判一个。
   */
  async sync(archives: readonly SessionArchive[]): Promise<void> {
    await this.load();
    const known = new Set([...this.state.practice.map(item => item.runId), ...this.state.judging]);
    const todo = archives.flatMap(archive => {
      const practice = topicPractice(archive.session.topic);
      return practice ? archive.reports.filter(report => report.status === 'completed' && !known.has(report.runId)).map(report => ({ archive, report, ...practice })) : [];
    }).sort((a, b) => a.report.createdAt.localeCompare(b.report.createdAt));
    for (const item of todo) {
      if (this.state.judging.includes(item.report.runId)) continue;
      this.set({ judging: [...this.state.judging, item.report.runId] });
      try { await this.judgePractice(item.archive, item.report.runId, item.setId, item.half, item.report.createdAt); }
      catch { /* 读不到快照、沙箱出错：这次不记，下次再判 */ }
      finally { this.set({ judging: this.state.judging.filter(id => id !== item.report.runId) }); }
    }
    await this.refreshBooks();
  }
  /**
   * 引导照记录说话时要看的：两份练习题各自的记忆，现在的样子。
   * 存在状态里，引导不用等。跑完一次、清空、彩排完都重读。
   */
  private async refreshBooks(): Promise<void> {
    const workspace = this.options.workspaceId, keys = PRACTICE_SET_IDS.map(id => anniversaryBook(workspace, id));
    try {
      const books = await Promise.all(keys.map(async key => [key, await this.options.memory.read(key)] as const));
      this.set({ books: Object.fromEntries(books) as Record<string, MemoryBook> });
    } catch { /* 读不到就照旧，下次再读 */ }
  }
  private async judgePractice(archive: SessionArchive, runId: string, setId: AnniversarySetId, half: 'morning' | 'afternoon', at: string): Promise<void> {
    const set = ANNIVERSARY_SETS[setId], workspace = this.options.workspaceId;
    const snapshot = await this.options.projects.snapshot(practiceProject(workspace), runId), configuration = runConfiguration(archive, runId);
    if (!snapshot?.after || !configuration) return;
    const attended = !archive.reports.find(report => report.runId === runId)?.unattended;
    const run = trialRunFromRecords(archive, { runId, half, attended, before: snapshot.before, after: snapshot.after, solution: configuration.solution, callSetting: configuration.limits.maxModelCalls });
    const tests = this.options.runTests ? await this.options.runTests(judgedTestFiles(set, half, run.after)) : NO_SANDBOX;
    let checks: PracticeRecord['checks'] = [], morningRunId: string | null = null;
    if (half === 'morning') checks = judgeAnniversaryMorning(set, run, tests);
    else {
      // 下午接着的那次上午：中午换完正好是这次开始时的项目；没有就用这份题最近一次上午。
      const mornings = this.state.practice.filter(item => item.setId === setId && item.half === 'morning' && item.at < at).sort((a, b) => a.at.localeCompare(b.at));
      const morning = mornings.filter(item => same(noonProject(item.run.after, set), run.before)).at(-1) ?? mornings.at(-1) ?? null;
      if (morning) {
        checks = judgeAnniversaryTrial(set, { setId, morning: morning.run, afternoon: run, tests: { morning: morning.tests, afternoon: tests } }).checks;
        morningRunId = morning.runId;
      }
    }
    this.ledger(await this.options.ledger.addPractice(workspace, { runId, sessionId: archive.session.agentSessionId, setId, half, at, run, tests, checks, morningRunId }));
  }

  /** 项目换成这份题的一个样子。“上午做完”“下午开始”接着最近一次上午；没跑过上午就没有。 */
  async loadStage(setId: AnniversarySetId, stage: AnniversaryStage): Promise<void> {
    const set = ANNIVERSARY_SETS[setId];
    if (stage === 'morning-draft') { await this.options.projects.load(practiceProject(this.options.workspaceId), set.morning); this.set({ stage: { setId, stage } }); return; }
    const morning = latestPractice(this.state, setId, 'morning');
    if (!morning) throw new Error(`${set.station}还没跑完过上午。先点“开上午的对话”跑一次。`);
    await this.options.projects.load(practiceProject(this.options.workspaceId), stage === 'morning-done' ? morning.run.after : noonProject(morning.run.after, set));
    this.set({ stage: { setId, stage } });
  }
  /** 读一本小本子（练习的、彩排的、评测的都行）。 */
  book(key: string) { return this.options.memory.read(key); }
  /** 清空这份题的小本子（练习用的那本）。 */
  async clearNotebook(setId: AnniversarySetId): Promise<void> { await this.options.memory.clear(anniversaryBook(this.options.workspaceId, setId)); await this.refreshBooks(); }

  /** 彩排一份题：一本新的空小本子，没人在旁边。跑完记下来。自己点了停下，返回 null。 */
  async rehearse(setId: AnniversarySetId, driver: (signal: AbortSignal) => AnniversaryTrialDriver): Promise<RehearsalRecord | null> {
    if (this.rehearsal || this.state.round?.status === 'running') throw new Error('正在彩排或评测，一次只跑一份。');
    const abort = new AbortController(), rehearsalId = this.newId(), at = this.now();
    this.rehearsal = abort; this.set({ rehearsing: setId });
    try {
      const result = await rehearseAnniversary(ANNIVERSARY_SETS[setId], driver(abort.signal), { freshNotebook: async set => trialBook(this.options.workspaceId, set.id, 'rehearsal', rehearsalId) });
      abort.signal.throwIfAborted();
      const record: RehearsalRecord = result.status === 'judged'
        ? { rehearsalId, setId, at, status: 'judged', trial: result.outcome.trial, verdict: result.outcome.verdict }
        : { rehearsalId, setId, at, status: 'incomplete', half: result.half, reason: result.reason, runs: result.runs };
      this.ledger(await this.options.ledger.addRehearsal(this.options.workspaceId, record));
      await this.refreshBooks();
      return record;
    } catch (error) {
      // 只接住这一场主动停下时抛出的原因。服务、存档等真正的错误仍交给页面说明。
      if (abort.signal.aborted && error === abort.signal.reason) return null;
      throw error;
    } finally { this.rehearsal = null; this.set({ rehearsing: null }); }
  }
  /** 停下彩排：正在跑的那次跟着停，这次彩排不记。 */
  stopRehearsal(): void { this.rehearsal?.abort(); }

  private control(options?: { driver(signal: AbortSignal): AnniversaryTrialDriver; currentLock(): RoundLock; origin: 'real' | 'test' }): DeliveryControl {
    if (options || !this.delivery) {
      const workspace = this.options.workspaceId;
      this.delivery = new DeliveryControl({
        store: this.options.rounds, workspace, sets: DELIVERY_SET_IDS.map(id => ANNIVERSARY_SETS[id]), origin: options?.origin ?? 'real',
        driver: options?.driver ?? (() => { throw new Error('还没准备好评测。'); }),
        freshNotebook: async (set: AnniversarySet, roundId: string) => trialBook(workspace, set.id, 'evaluation', roundId),
        currentLock: options?.currentLock ?? (() => { throw new Error('还没准备好评测。'); }),
        ...this.options.now ? { now: this.options.now } : {}, ...this.options.newId ? { newId: this.options.newId } : {},
      });
    }
    return this.delivery;
  }
  /** 开始评测：三份交付题一份接一份跑。跑完（或停下、作废）返回那一轮。 */
  async evaluate(options: { driver(signal: AbortSignal): AnniversaryTrialDriver; currentLock(): RoundLock; origin: 'real' | 'test' }): Promise<AnniversaryRound> {
    if (this.rehearsal || this.state.round?.status === 'running') throw new Error('正在彩排或评测，一次只跑一份。');
    const round = await this.control(options).start(value => this.set({ round: value }));
    this.set({ round });
    return round;
  }
  /** 停下评测：这一轮作废，不出结果。 */
  stopEvaluation(): void { this.delivery?.stop(); }
  /** 毕业那一轮：最近一轮通过的评测（演示里 test 的也算）。毕业以后再评测没过，毕业页和作品卡照旧用这一轮。 */
  async graduationRound(demo: boolean): Promise<AnniversaryRound | null> {
    return (await this.options.rounds.list(this.options.workspaceId)).find(round => round.status === 'completed' && round.conclusion === 'passed' && (round.origin === 'real' || demo)) ?? null;
  }
}
