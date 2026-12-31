// 第十一关毕业以后（细案第十三节）：毕业页、毕业作品卡、自由试运行。
// 毕业页的章和作品卡上的通关日期从课程那边要（WorkspaceApp 给 course）；作品卡照毕业时的方案画：通过那一轮评测里判过的一次用的方案。
// 自由试运行：毕业时的方案接着用，选一份底稿，自己写任务，一份单独的记忆，不计成绩。演示里只能看，不能自由试运行。
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import { attemptRunId, PROJECT_DRAFT_NAMES } from '@agent-learning/contracts';
import type { AnniversaryRound, ProjectDraftId, ProjectFiles, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from '../../../../../../packages/levels/src/anniversary-sets';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import { INTEGRATED_TOPICS } from '../../../../../../packages/levels/src/integrated-level';
import type { AnniversaryHost } from '../page';
import { anniversaryRoutesFor, memoryStoreFor, projectStoreFor, projectTestsFor } from '../lifetime';
import { ProjectPanel } from '../level-09/ProjectPanel';
import { findConfiguration } from './board';
import { GraduationPage, WorkCard } from './Graduation';
import type { LevelStamp } from './Graduation';
import { freeBook, freeProject } from './routes';
import { workCardFacts } from './work-card';
import type { CardConnection, CardDelivery } from './work-card';

/** 课程里的一关：名字、章上的字、通关那天（ISO 时间，没通关是 null）。 */
export interface CourseLevel { readonly id: string; readonly title: string; readonly stamp: string; readonly passedAt: string | null }

/** 这一轮评测通过了没有。演示里 test 的那一轮也算，只是不记通关。 */
export const roundGraduated = (round: AnniversaryRound | null, demo: boolean): boolean =>
  round?.status === 'completed' && round.conclusion === 'passed' && (round.origin === 'real' || demo);

/** 交付三份的结果，照评测的顺序。 */
export function graduationDelivery(round: AnniversaryRound | null): CardDelivery[] {
  return (round?.sets ?? []).map(set => ({ station: ANNIVERSARY_SETS[set.setId].station, result: set.result === 'success' ? '成功' : set.result === 'failure' ? '失败' : '未完成' }));
}
/** 毕业时的方案：那一轮评测里判过的一次用的方案；读不到就用现在的。 */
export function graduationSolution(round: AnniversaryRound | null, archives: readonly SessionArchive[], current: SolutionSpec): SolutionSpec {
  const runs = (round?.sets ?? []).flatMap(set => set.attempts.filter(attempt => attempt.status === 'judged').map(attemptRunId));
  for (const runId of runs) { const found = findConfiguration(archives, runId); if (found) return found.solution; }
  return current;
}
/**
 * 毕业页的一排章：课程里每一关一个。第十一关在演示里没有通关记录，评测（test）通过了也盖上章，日期用那一轮结束的时候。
 * 没拿到课程（单独渲染的测试里）就只有这一关。
 */
export function graduationLevels(course: readonly CourseLevel[] | null, round: AnniversaryRound | null, levelId: string): CourseLevel[] {
  const ended = round?.endedAt ?? null;
  const list = course?.length ? course : [{ id: levelId, title: '综合挑战', stamp: '毕业', passedAt: null }];
  return list.map(level => level.id === levelId && !level.passedAt ? { ...level, passedAt: ended } : level);
}
export const levelStamps = (levels: readonly CourseLevel[]): LevelStamp[] => levels.map((level, index) => ({ level: index + 1, title: level.title, stamp: level.stamp, passed: level.passedAt !== null }));

export interface GraduationProps {
  host: AnniversaryHost;
  /** 这一关的编号（integrated）。 */
  levelId: string;
  course?: (() => Promise<readonly CourseLevel[]>) | undefined;
  /** 用的模型：服务商和模型名。没连模型是 null。 */
  connection: CardConnection | null;
  onFreeRun(): void;
  onLevels(): void;
}

export function AnniversaryGraduation({ host, levelId, course, connection, onFreeRun, onLevels }: GraduationProps) {
  const [view, setView] = useState<'page' | 'card'>('page');
  const [known, setKnown] = useState<readonly CourseLevel[] | null>(null);
  useEffect(() => {
    let live = true;
    if (course) void course().then(value => { if (live) setKnown(value); }, () => { if (live) setKnown([]); });
    return () => { live = false; };
    // 课程只在打开毕业页时读一次：WorkspaceApp 每次重画都给一个新的函数。
  }, []);
  // 毕业那一轮从评测记录里找；还没读到、或者读不到，就用板上这一轮（它通过了才会到这一页）。
  const [stored, setStored] = useState<AnniversaryRound | null>(null);
  const latest = host.now.round, latestId = latest?.roundId, latestStatus = latest?.status;
  useEffect(() => {
    let live = true;
    void host.board.graduationRound(host.demo).then(value => { if (live) setStored(value); }, () => undefined);
    return () => { live = false; };
  }, [host.board, host.demo, latestId, latestStatus]);
  const round = stored ?? (roundGraduated(latest, host.demo) ? latest : null);
  const levels = useMemo(() => graduationLevels(known, round, levelId), [known, round, levelId]);
  const facts = useMemo(() => workCardFacts({ solution: graduationSolution(round, host.archives, host.solution), levels, delivery: graduationDelivery(round), connection }), [round, host.archives, host.solution, levels, connection]);
  if (view === 'card') return <WorkCard facts={host.demo ? { ...facts, demo: true } : facts} onBack={() => setView('page')} />;
  return <>
    <GraduationPage stamps={levelStamps(levels)} demo={host.demo} onCard={() => setView('card')} onFreeRun={onFreeRun} onLevels={onLevels} />
    {host.demo && <p className="trial-note graduation-demo">作品卡照演示的方案画，能存成图片。</p>}
  </>;
}

// ---- 自由试运行 ----

/** 自由试运行能选的底稿：课程网页库（项目是空的），派件程序第九、十关的底稿，周年庆两份练习题的上午底稿。 */
export interface FreeSource { readonly id: string; readonly label: string; readonly files: ProjectFiles }
const dispatch = (draft: ProjectDraftId, level: number): FreeSource => ({ id: draft, label: `派件程序 · 第${level === 9 ? '九' : '十'}关${PROJECT_DRAFT_NAMES[draft]}`, files: DISPATCH_DRAFTS[draft] });
export const FREE_SOURCES: readonly FreeSource[] = [
  { id: 'library', label: '只用课程网页库（项目是空的）', files: {} },
  dispatch('draft-1', 9), dispatch('draft-2', 9), dispatch('delivery', 9), dispatch('draft-3', 10), dispatch('delivery-10', 10),
  { id: 'home', label: `周年庆 · ${ANNIVERSARY_SETS.home.station}上午底稿`, files: ANNIVERSARY_SETS.home.morning },
  { id: 'old-street', label: `周年庆 · ${ANNIVERSARY_SETS['old-street'].station}上午底稿`, files: ANNIVERSARY_SETS['old-street'].morning },
];
export const FREE_NOTE = '用毕业时的方案，可以接着改。不计成绩，不解锁东西，上限照第十一关。默认有人在旁边：帮手来问，您来定。';

export function AnniversaryFreeRun({ host }: { host: AnniversaryHost }) {
  const { services, workspaceId } = host, routes = anniversaryRoutesFor(services, workspaceId);
  const loadNote = useId();
  const attended = useSyncExternalStore(routes.subscribe.bind(routes), () => routes.freeAttended());
  const [source, setSource] = useState(FREE_SOURCES[0]!.id), [loaded, setLoaded] = useState<FreeSource | null>(null), [loads, setLoads] = useState(0), [clearing, setClearing] = useState(false);
  if (host.demo) return <section className="anniversary-free" aria-label="自由试运行">
    <h3>自由试运行</h3>
    <p>没有 key 的体验模式只能看演示回放，不能自由试运行。退出演示、连上自己的模型，毕业以后就能用。</p>
  </section>;
  const idle = !host.locked && !host.now.busy;
  const chosen = FREE_SOURCES.find(item => item.id === source) ?? FREE_SOURCES[0]!;
  const sessions = host.archives.filter(archive => archive.session.topic === INTEGRATED_TOPICS.free).length;
  return <section className="anniversary-free" aria-label="自由试运行">
    <h3>自由试运行</h3>
    <p className="trial-note">{FREE_NOTE}</p>
    <div className="anniversary-row">
      <label>从哪份底稿开始<select aria-label="从哪份底稿开始" aria-describedby={loadNote} value={source} disabled={!idle} onChange={event => setSource(event.target.value)}>
        {FREE_SOURCES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      <span id={loadNote} className="trial-note">点“换成这份”后才载入。</span>
      <button type="button" disabled={!idle} onClick={() => host.act(async () => { await projectStoreFor(services).load(freeProject(workspaceId), chosen.files); setLoaded(chosen); setLoads(n => n + 1); })}>换成这份</button>
      <button type="button" className="primary" disabled={!idle} onClick={() => host.act(() => host.open(`自由试运行 ${sessions + 1}`, INTEGRATED_TOPICS.free))}>开一个自由试运行的对话</button>
    </div>
    <p className="trial-note">开好对话后，到会话页写您自己的任务。</p>
    <div className="anniversary-row">
      <label className="anniversary-switch"><input type="checkbox" checked={!attended} disabled={!idle} onChange={event => routes.setFreeAttended(!event.target.checked)} />没人在旁边（帮手来问按拒绝）</label>
      {clearing ? <><span className="project-confirm">自由试运行的记忆会清空。</span><button type="button" className="danger" onClick={() => host.act(async () => { await memoryStoreFor(services).clear(freeBook(workspaceId)); setClearing(false); })}>确认清空</button><button type="button" onClick={() => setClearing(false)}>不清了</button></>
        : <button type="button" disabled={!idle} onClick={() => setClearing(true)}>清空自由试运行的记忆</button>}
    </div>
    <ProjectPanel store={projectStoreFor(services)} workspaceId={freeProject(workspaceId)} locked={!idle} draft="draft-3" runTests={projectTestsFor(services)}
      refreshKey={`${loads}-${host.archives.length}`} stage={{ heading: '当前项目', name: loaded?.label ?? '自由试运行的项目', baseline: loaded?.files ?? {}, toolbar: null }} />
  </section>;
}
