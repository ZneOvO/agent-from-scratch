// 第十一关：一次运行用哪本小本子、哪份项目、有没有人在旁边，按会话的主题挑（细案第六、七节）。
// 练习：每份题一本小本子，项目是练习那份，默认有人在旁边（会话页上可以关掉）。
// 彩排、评测：由开跑的一方（trial-driver.ts）事先定好一本新的空本子和彩排那份项目，一定没人在旁边。
// 自由试运行：一本单独的本子，一份单独的项目，默认有人在旁边（自由试运行页上可以关掉）。
import type { AnniversarySetId } from '@agent-learning/contracts';
import { INTEGRATED_TOPICS, topicPractice } from '../../../../../../packages/levels/src/integrated-level';
import { anniversaryBook } from '../../../workspace/memory-store';

export interface AnniversaryRoute { book: string; project: string; attended: boolean }
/** 练习用的项目。第九、十关的派件程序存在工作区本身那一格，这一关不碰它。 */
export const practiceProject = (workspace: string): string => `${workspace}::anniversary`;
/** 彩排、评测用的项目：每次运行开始前换成题里那一份。 */
export const trialProject = (workspace: string): string => `${workspace}::anniversary-trial`;
/** 自由试运行的项目：从哪份底稿开始由学习者在自由试运行页上选。 */
export const freeProject = (workspace: string): string => `${workspace}::anniversary-free`;
/** 自由试运行的小本子。 */
export const freeBook = (workspace: string): string => `${workspace}::anniversary:free`;

export class AnniversaryRoutes {
  private trial: AnniversaryRoute | null = null;
  private readonly unattendedSets = new Set<AnniversarySetId>();
  private freeUnattended = false;
  private readonly listeners = new Set<() => void>();
  constructor(readonly workspaceId: string) {}

  route(topic: string): AnniversaryRoute {
    const practice = topicPractice(topic), workspace = this.workspaceId;
    if (practice) return { book: anniversaryBook(workspace, practice.setId), project: practiceProject(workspace), attended: !this.unattendedSets.has(practice.setId) };
    if (topic === INTEGRATED_TOPICS.rehearsal || topic === INTEGRATED_TOPICS.evaluation) {
      // 没人事先定好（比如刷新后队列里剩下的一条）：也不碰练习的东西，照没人在旁边跑。
      return this.trial ? { ...this.trial } : { book: `${trialProject(workspace)}:orphan`, project: trialProject(workspace), attended: false };
    }
    return { book: freeBook(workspace), project: freeProject(workspace), attended: !this.freeUnattended };
  }
  /** 彩排、评测这次运行用的本子和项目。跑完交回 null。 */
  setTrial(route: { book: string; project: string } | null): void { this.trial = route ? { ...route, attended: false } : null; }
  /** 练习这份题时有没有人在旁边。 */
  attended(setId: AnniversarySetId): boolean { return !this.unattendedSets.has(setId); }
  setAttended(setId: AnniversarySetId, attended: boolean): void {
    if (attended === this.attended(setId)) return;
    if (attended) this.unattendedSets.delete(setId); else this.unattendedSets.add(setId);
    for (const listener of [...this.listeners]) listener();
  }
  /** 自由试运行时有没有人在旁边。 */
  freeAttended(): boolean { return !this.freeUnattended; }
  setFreeAttended(attended: boolean): void {
    if (attended === this.freeAttended()) return;
    this.freeUnattended = !attended;
    for (const listener of [...this.listeners]) listener();
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
}
