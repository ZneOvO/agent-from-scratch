// 第十一关交付页背后的那一轮：开始、停下、存档、刷新以后接着显示。一轮怎么跑在 packages/evaluation 的 runAnniversaryRound，
// 真的上午、下午怎么跑（driver）由关卡页给。一次只跑一轮；中途关掉页面的那一轮，再打开记作废。细案第十节。
import type { AnniversaryRound, AnniversarySet, RoundLock } from '@agent-learning/contracts';
import { runAnniversaryRound } from '../../../../../../packages/evaluation/src/anniversary-round';
import type { AnniversaryTrialDriver } from '../../../../../../packages/evaluation/src/anniversary-trial';
import type { RoundStore } from '../../../workspace/round-store';
import { settleInterrupted } from './delivery-view';

export interface DeliveryControlOptions {
  store: RoundStore; workspace: string;
  /** 交付的三份题，照桥头站、渡口站、集市站的顺序。 */
  sets: readonly AnniversarySet[];
  /** real 记成绩；体验模式的回放是 test。 */
  origin: 'real' | 'test';
  /** 跑上午、下午的那一套。signal 是站长点停时断开的那根线，正在打的电话要跟着停。 */
  driver(signal: AbortSignal): AnniversaryTrialDriver;
  /** 新拿一本空的小本子，返回存它的位置。 */
  freshNotebook(set: AnniversarySet, roundId: string): Promise<string>;
  /** 现在的方案和模型。 */
  currentLock(): RoundLock;
  now?(): string; newId?(): string;
}

export class DeliveryControl {
  private live: { roundId: string; abort: AbortController; done: Promise<AnniversaryRound> } | null = null;
  constructor(private readonly options: DeliveryControlOptions) {}

  get running(): boolean { return this.live !== null; }

  /** 最近一轮。中途关掉页面没跑完的，记作废再存回去。 */
  async load(): Promise<AnniversaryRound | null> {
    const latest = await this.options.store.latest(this.options.workspace);
    if (!latest) return null;
    const settled = settleInterrupted(latest, this.live?.roundId ?? null, (this.options.now ?? (() => new Date().toISOString()))());
    if (settled !== latest) await this.options.store.save(this.options.workspace, settled);
    return settled;
  }

  /** 开始一轮。每有变化存一份、给页面一份；返回跑完（或停下、作废）的那一份。 */
  start(onChange: (round: AnniversaryRound) => void): Promise<AnniversaryRound> {
    if (this.live) throw new Error('已经在评测了，一次只跑一轮。');
    const { store, workspace } = this.options, abort = new AbortController(), roundId = (this.options.newId ?? (() => crypto.randomUUID()))();
    let saving = Promise.resolve();
    const keep = (round: AnniversaryRound) => { saving = saving.then(() => store.save(workspace, round)); onChange(round); };
    const done = runAnniversaryRound({
      roundId, origin: this.options.origin, lock: this.options.currentLock(), sets: this.options.sets,
      driver: this.options.driver(abort.signal), freshNotebook: set => this.options.freshNotebook(set, roundId), currentLock: () => this.options.currentLock(),
      signal: abort.signal, onProgress: keep, ...this.options.now ? { now: this.options.now } : {}, ...this.options.newId ? { newId: this.options.newId } : {},
    }).then(async round => { await saving; return round; }).finally(() => { this.live = null; });
    this.live = { roundId, abort, done };
    return done;
  }

  /** 停下：这一轮作废，不出结果。正在打的电话由 driver 跟着 signal 断开。 */
  stop(): void { this.live?.abort.abort(); }
}
