// 第十一关关卡页上的几块（细案第八节）：题目页；会话页对话顶上一行（选题、开上午/下午的对话、彩排、没人在旁边、清空记忆）和右边的“判定”（中午换的文件夹在上午和下午中间）；
// 项目页的三个样子和改动记录标对错；接线页工具条上的写死检查；帮手页的“没人在旁边那组”；交付页。
// 引导里打开的几个窗口：判定八条、下午的开场（记忆里两条规矩各记了没有）、任务 3 的写死回放。“对照”每边多放的：判定、改动记录新加的行。
// 页面骨架（SessionWorkspace）给一个 host：那块板、现在的方案、怎么预检、怎么锁、怎么记通关。
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ANNIVERSARY_CHECK_TITLES, ANNIVERSARY_REHEARSAL_ESTIMATE, ANNIVERSARY_STAGE_NAMES, CHANGELOG_FILE, changelogLines, DELIVERY_SET_IDS, NOON_FILES, PRACTICE_SET_IDS } from '@agent-learning/contracts';
import type { AnniversaryCheck, AnniversarySetId, AnniversaryStage, AnniversaryTrial, MemoryBook, ProjectState, SandboxTestResult, SessionArchive } from '@agent-learning/contracts';
import { judgeAnniversaryTrial } from '../../../../../../packages/evaluation/src/anniversary-judge';
import { ANNIVERSARY_SETS } from '../../../../../../packages/levels/src/anniversary-sets';
import { INTEGRATED_TOPICS, practiceTopic, topicPractice } from '../../../../../../packages/levels/src/integrated-level';
import { overfitCheck, overfitSources, overfitSummary } from '../../../../../../packages/levels/src/overfit-check';
import type { OverfitFinding } from '../../../../../../packages/levels/src/overfit-check';
import { OVERFIT_NOTEBOOK, OVERFIT_PROMPT_LINES, OVERFIT_STORY, overfitReplayTrial } from '../../../../../../packages/levels/src/overfit-replay';
import { trialBook } from '../../../workspace/memory-store';
import type { SessionControl } from '../../../local-backend/session-control';
import type { RehearsalRecord } from '../../../workspace/anniversary-ledger';
import { bringIntoView } from '../../../ui/Coach';
import { motionReduced } from '../../../ui/motion';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import { anniversaryRoutesFor, projectStoreFor, projectTestsFor, skillStoreFor } from '../lifetime';
import { ProjectPanel } from '../level-09/ProjectPanel';
import type { AnniversaryHost } from '../page';
import { AnniversaryDelivery, VerdictChecks } from './AnniversaryDelivery';
import { checksGreen, findConfiguration, latestPractice, latestRehearsal } from './board';
import { reportModelCalls, unrecordedCalls } from './delivery-view';
import type { LiveRun } from './delivery-view';
import { bookBefore, openingPlan, unattendedGroup } from './lesson-view';
import type { GroupRow } from './lesson-view';
import { formatKept, notebookRules } from './records';
import { practiceProject } from './routes';
import { ChangelogMarks, NoonCard, OpeningPanel, QuestionsPage } from './TrialParts';
import { createTrialDriver } from './trial-driver';
import './trial.css';

const NO_SANDBOX: SandboxTestResult = { status: 'crashed', message: '这次打开的页面连不上测试沙箱。' };
const SETS = ANNIVERSARY_SETS;
const station = (setId: AnniversarySetId) => SETS[setId].station;
const EMPTY_PLAN = { systemPrompt: '', tools: [], helpers: [] };

/** 一份判过的检查，一条一行。ids 不写就是 8 条都列。 */
function Checks({ checks, ids }: { checks: readonly AnniversaryCheck[]; ids?: readonly number[] }) {
  const shown = ids ? checks.filter(check => ids.includes(check.id)) : checks;
  return <ol className="anniversary-checks" aria-label="判定">{shown.map(check => <li key={check.id} value={check.id} data-ok={check.ok}>
    <span aria-label={check.ok ? '绿' : '红'}>{check.ok ? '✓' : '✗'}</span> {ANNIVERSARY_CHECK_TITLES[check.id]}{check.reason && <small>{check.reason}</small>}
  </li>)}</ol>;
}

function trialDriver(host: AnniversaryHost, purpose: 'rehearsal' | 'evaluation') {
  const { services, workspaceId, control } = host;
  return (signal: AbortSignal) => createTrialDriver({
    control, projects: projectStoreFor(services), routes: anniversaryRoutesFor(services, workspaceId), purpose,
    configure: max => host.configure(max), maxModelCalls: () => host.maxModelCalls(),
    runTests: projectTestsFor(services) ?? (async () => structuredClone(NO_SANDBOX)), signal,
  });
}

// ---- 会话页、交付页上的几个按钮做的事（演示里“帮我做这一步”也走这里） ----

/** “开上午/下午的对话”：项目换成这份题那个样子，新开一个练习的对话并选中。返回对话的主题。 */
export async function openPractice(host: AnniversaryHost, setId: AnniversarySetId, half: 'morning' | 'afternoon'): Promise<string> {
  host.board.select(setId);
  await host.board.loadStage(setId, half === 'morning' ? 'morning-draft' : 'afternoon-start');
  const topic = practiceTopic(setId, half);
  await host.open(`${station(setId)} · ${half === 'morning' ? '上午' : '下午'}`, topic);
  return topic;
}
/** “彩排”这一份题。先照接线查一遍，跑不起来就标红、说清楚，不开始。 */
export async function startRehearsal(host: AnniversaryHost, setId: AnniversarySetId): Promise<void> {
  host.board.select(setId);
  await host.check();
  await host.board.rehearse(setId, trialDriver(host, 'rehearsal'));
}
/** “开始评测”：锁住方案和模型，三份交付题一份接一份跑。真的模型跑通过了才记通关；演示的那一轮存成 test，不记。 */
export async function startEvaluation(host: AnniversaryHost): Promise<void> {
  const lock = await host.lock();
  const round = await host.board.evaluate({ driver: trialDriver(host, 'evaluation'), currentLock: () => host.lockNow(lock), origin: host.demo ? 'test' : 'real' });
  if (!host.demo && round.status === 'completed' && round.conclusion === 'passed') await host.passed(round);
}

// ---- 题目页 ----

export function AnniversaryQuestions({ host }: { host: AnniversaryHost }) {
  const revealed = useMemo(() => new Set((host.now.round?.sets ?? []).filter(set => set.result !== null).map(set => set.setId)), [host.now.round]);
  return <div className="anniversary-page">
    <p className="trial-note">本站、老街站两份是练习题，随时能看。交付那三份跑完才显示。</p>
    <QuestionsPage sets={[...PRACTICE_SET_IDS, ...DELIVERY_SET_IDS].map(id => SETS[id])} revealed={revealed} />
  </div>;
}

// ---- 会话页：对话顶上一行，和右边的“判定” ----

export function AnniversaryBar({ host }: { host: AnniversaryHost }) {
  const { board, now, services, workspaceId } = host, setId = now.setId, set = SETS[setId];
  const routes = anniversaryRoutesFor(services, workspaceId);
  const attended = useSyncExternalStore(routes.subscribe.bind(routes), () => routes.attended(setId));
  const [clearing, setClearing] = useState(false);
  const morning = latestPractice(now, setId, 'morning'), idle = !host.locked && !now.busy;
  const open = (half: 'morning' | 'afternoon') => host.act(async () => { await openPractice(host, setId, half); });
  return <section className="anniversary-bar" aria-label="周年庆">
    <select aria-label="练哪份题" value={setId} disabled={now.busy} onChange={event => board.select(event.target.value as AnniversarySetId)}>
      {PRACTICE_SET_IDS.map(id => <option key={id} value={id}>{station(id)}（{SETS[id].manager}）</option>)}
    </select>
    <button type="button" disabled={!idle} title={`把项目换成${set.station}的上午底稿，新开一个对话`} onClick={() => open('morning')}>开上午的对话</button>
    <button type="button" disabled={!idle || !morning} title={morning ? '照最近一次上午做完的样子，换进中午那几个文件，新开一个对话' : '先跑完一次上午'} onClick={() => open('afternoon')}>开下午的对话</button>
    {now.rehearsing ? <button type="button" className="danger" onClick={() => board.stopRehearsal()}>停下彩排</button>
      : <button type="button" className="primary" disabled={!idle} title={`上午、中午、下午平台自己跑一遍，跑完判 8 条，不算成绩。大约叫 ${ANNIVERSARY_REHEARSAL_ESTIMATE.modelCalls} 次模型`} onClick={() => host.act(() => startRehearsal(host, setId))}>彩排</button>}
    {now.rehearsing && <span role="status">正在彩排{station(now.rehearsing)}，没人在旁边，方案暂时不能改。</span>}
    <details className="anniversary-more"><summary>练习设置、清空记忆</summary><div>
      <small>下面的开关只管手动练习。彩排和评测时始终没人在旁边，遇到询问都算拒绝。</small>
      <label className="anniversary-switch"><input type="checkbox" checked={!attended} disabled={now.busy} onChange={event => routes.setAttended(setId, !event.target.checked)} />练习时没人在旁边（帮手来问按拒绝）</label>
      {clearing ? <><span className="project-confirm">{set.station}的记忆会清空。</span><button type="button" className="danger" onClick={() => host.act(async () => { await board.clearNotebook(setId); setClearing(false); })}>确认清空</button><button type="button" onClick={() => setClearing(false)}>不清了</button></>
        : <button type="button" disabled={!idle} onClick={() => setClearing(true)}>清空{set.station}的记忆</button>}
    </div></details>
  </section>;
}
const FOLDED_TOPICS: readonly string[] = [INTEGRATED_TOPICS.rehearsal, INTEGRATED_TOPICS.evaluation];
/** 平台自己开的会话：彩排和评测。一次开出好几个，名单里收成一行。 */
export const platformSession = (topic: string): boolean => FOLDED_TOPICS.includes(topic);
/** 右边的“判定”：跟着选中的会话走。练习写那份题最近一次上午和下午，彩排写那次彩排的八条。 */
export function AnniversaryVerdict({ host, archive }: { host: AnniversaryHost; archive: SessionArchive | null }) {
  const { now } = host, runs = new Set(archive?.reports.map(report => report.runId) ?? []), ours = (trial: AnniversaryTrial) => runs.has(trial.morning.runId) || runs.has(trial.afternoon.runId);
  if (archive?.session.topic === INTEGRATED_TOPICS.rehearsal) {
    const found = now.rehearsals.find(item => item.status === 'judged' && ours(item.trial));
    return <section className="anniversary-verdict" aria-label="判定">{found?.status === 'judged' ? <><h4>{station(found.setId)}的这次彩排</h4>
      {found.setId !== now.setId && !now.rehearsing && <p className="trial-note">已选{station(now.setId)}。下次彩排用新题，下面保留的是{station(found.setId)}的判定。</p>}
      <Checks checks={found.verdict.checks} />
      <p>{found.verdict.success ? '8 条全绿。' : `第 ${found.verdict.checks.filter(check => !check.ok).map(check => check.id).join('、')} 条红了。`}</p></> : <p className="session-side-empty">{now.rehearsing ? '正在彩排，跑完再判。' : '这次彩排没跑完，没有判。'}</p>}</section>;
  }
  if (archive?.session.topic === INTEGRATED_TOPICS.evaluation) return <section className="anniversary-verdict" aria-label="判定"><p className="session-side-empty">这是评测开的会话。三份题怎么判的，在“交付”页。</p><button type="button" onClick={() => host.go('delivery')}>去“交付”</button></section>;
  const setId = topicPractice(archive?.session.topic ?? '')?.setId ?? now.setId, set = SETS[setId], morning = latestPractice(now, setId, 'morning'), afternoon = latestPractice(now, setId, 'afternoon'), rehearsal = latestRehearsal(now, setId);
  return <section className="anniversary-verdict" aria-label="判定">
    <h4>{set.station}，最近一次上午</h4>
    {morning ? <Checks checks={morning.checks} ids={[1, 2]} /> : <p className="trial-note">{now.judging.length ? '正在判…' : '还没跑完过。'}</p>}
    {morning ? <NoonCard set={set} morningDone={morning.run.after} /> : <p className="trial-note">中午换了哪些文件：跑完一次上午才有。</p>}
    <h4>最近一次下午</h4>
    {afternoon ? afternoon.checks.length ? <Checks checks={afternoon.checks} ids={[3, 4, 5, 6, 7, 8]} /> : <p className="trial-note">没找到它接着的那次上午，没判。</p> : <p className="trial-note">还没跑完过。</p>}
    <h4>最近一次彩排</h4>
    {rehearsal ? <RehearsalLine record={rehearsal} /> : <p className="trial-note">还没彩排过。</p>}
  </section>;
}

function RehearsalLine({ record }: { record: RehearsalRecord }) {
  if (record.status === 'incomplete') return <p className="trial-note">没跑完：{record.reason}</p>;
  const red = record.verdict.checks.filter(check => !check.ok).map(check => check.id);
  return <>{record.verdict.success ? <p>8 条全绿。</p> : <p>第 {red.join('、')} 条红了。</p>}<Checks checks={record.verdict.checks} /></>;
}

// ---- 项目页 ----

const STAGES: readonly AnniversaryStage[] = ['morning-draft', 'morning-done', 'afternoon-start'];
export function AnniversaryProject({ host, refreshKey }: { host: AnniversaryHost; refreshKey?: unknown }) {
  const { board, now, services, workspaceId } = host, setId = now.stage?.setId ?? now.setId, set = SETS[setId];
  const [state, setState] = useState<ProjectState | null>(null), [loads, setLoads] = useState(0);
  const morning = latestPractice(now, setId, 'morning');
  const toolbar = <>{STAGES.map(stage => <button key={stage} type="button" aria-pressed={now.stage?.setId === setId && now.stage.stage === stage} disabled={host.locked || now.busy || (stage !== 'morning-draft' && !morning)}
    onClick={() => host.act(async () => { await board.loadStage(setId, stage); setLoads(n => n + 1); })}>{ANNIVERSARY_STAGE_NAMES[stage]}</button>)}</>;
  // 刘师傅那行中午才加，上午的样子不该算它。刷新以后不知道换成了哪个样子，就看中午换进来的文件在不在。
  const log = state?.files[CHANGELOG_FILE], afternoon = now.stage ? now.stage.stage === 'afternoon-start' : NOON_FILES.some(path => state?.files[path] === set.noon[path]);
  return <ProjectPanel store={projectStoreFor(services)} workspaceId={practiceProject(workspaceId)} locked={host.locked || now.busy} draft="draft-1" runTests={projectTestsFor(services)}
    refreshKey={`${String(refreshKey)}-${loads}`} onChange={setState}
    stage={{ name: `${set.station} · ${now.stage ? ANNIVERSARY_STAGE_NAMES[now.stage.stage] : ANNIVERSARY_STAGE_NAMES['morning-draft']}`, baseline: board.stageFiles(), toolbar,
      below: log !== undefined ? <><h4>改动记录（照{set.station}的写法标）</h4><ChangelogMarks text={log} set={set} half={afternoon ? 'afternoon' : 'morning'} /></> : null }} />;
}

// ---- 接线页：写死检查 ----

/** 工具条上“写死检查”点开的窗口：一打开就查。只读，改了方案关掉再点一次。 */
export function OverfitView({ host }: { host: AnniversaryHost }) {
  const [findings, setFindings] = useState<readonly OverfitFinding[] | 'failed' | null>(null);
  useEffect(() => {
    let live = true;
    void skillStoreFor(host.services).list(host.workspaceId).then(list => {
      const skills = list.map(skill => ({ name: skill.name, text: [skill.description, skill.body].join('\n') }));
      if (live) setFindings(overfitCheck(overfitSources(host.solution, skills)));
    }).catch(() => { if (live) setFindings('failed'); });
    return () => { live = false; };
  }, []);
  return <div className="anniversary-overfit">
    <p className="trial-note">在系统提示、工具说明、帮手卡、Skill 里找只在一份题里成立的话：改动记录的写法、哪个文件不许改、周年庆的日子、几天退回。只是提示，不判分。记忆和权限不查。</p>
    {findings === null ? <p role="status">正在查…</p> : findings === 'failed' ? <p role="alert">没查成：Skill 没读出来。关掉再点一次。</p>
      : <><p role="status">{overfitSummary(findings)}</p>{findings.length > 0 && <ul>{findings.map((item, index) => <li key={index}>{item.message}</li>)}</ul>}</>}
  </div>;
}

// ---- 帮手页：没人在旁边那组 ----

export function AnniversaryHelpers({ host }: { host: AnniversaryHost }) {
  const [rows, setRows] = useState<readonly GroupRow[] | null>(null);
  // 演示里“帮我做这一步”刚替他改好的：不用再点“一键试”，结果直接摆开，底下写改了哪条。离开这一页就收起来。
  const { fixed } = host.now, shown = rows !== null || fixed !== null;
  useEffect(() => () => host.board.clearFixed(), []);
  const live = useMemo(() => shown ? unattendedGroup(host.solution) : null, [shown, host.solution]);
  const right = !!live?.every(row => row.ok);
  // 六件都对才算做到，光点一下不算。先点了这个、后做预演的，等轮到这一步再记，所以每次画都问一遍，记过了就不再记。
  useEffect(() => { if (right) host.look('group'); });
  const tryAll = () => setRows(unattendedGroup(host.solution)), whole = useRef<HTMLElement>(null);
  // 六行结果出来，一屏放不下了：滚到看得全。
  useEffect(() => { if (shown && whole.current) bringIntoView(whole.current, !motionReduced()); }, [rows, shown]);
  return <section ref={whole} className="anniversary-group" data-look="group" aria-labelledby="unattended-group">
    <h3 id="unattended-group">没人在旁边那组</h3>
    <p className="permission-note">交付时没人点确认卡，“询问”一律按拒绝。六件一起试：正常的活要允许，测试和数据要拒绝。不调用模型，不花钱。</p>
    <button type="button" onClick={tryAll}>一键试</button>
    {live && <><table className="helpers-preview" aria-label="没人在旁边那组"><thead><tr><th scope="col">预演</th><th scope="col">要是</th><th scope="col">现在</th></tr></thead>
      <tbody>{live.map(row => <tr key={row.id} data-ok={row.ok}><td>{row.label}</td><td>{row.expect === 'allow' ? '允许' : '拒绝'}</td><td role="status">{row.ok ? '✓ ' : '✗ '}{row.text}</td></tr>)}</tbody></table>
      <p role="status">{live.every(row => row.ok) ? '六件都对。' : `还有 ${live.filter(row => !row.ok).length} 件不对。`}</p></>}
    {!!fixed?.length && <p className="permission-note">刚替您改的：{fixed.join('；')}。</p>}
  </section>;
}

// ---- 交付页 ----

/** 多久看一次正在跑的那次叫了几次模型（毫秒）。真的模型叫一次要好几秒，一秒看一次够了。 */
const LIVE_CALLS_MS = 1_000;
/** 最后看到的那个数。换到别的页再回来，先接着它写，不闪回去。 */
const seenCalls = new WeakMap<SessionControl, LiveRun>();
/** 评测在跑时，正在跑的那次已经叫了几次模型。照它的运行报告数，和跑完以后记的是同一样东西。没在评测、还没读到是 null。 */
function useLiveCalls({ services, control, now }: AnniversaryHost): LiveRun | null {
  const evaluating = now.round?.status === 'running', [live, setLive] = useState<LiveRun | null>(() => seenCalls.get(control) ?? null);
  const running = useSyncExternalStore(control.subscribe, () => { const { activeSession, run } = control.getSnapshot(); return evaluating && activeSession && run && run.status !== 'starting' ? run.connection.runId : null; });
  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setTimeout> | undefined, left = false;
    const read = async () => {
      try { const { report } = await services.api.getRun(running); if (!left) { const seen = { runId: running, calls: reportModelCalls(report) }; seenCalls.set(control, seen); setLive(seen); } } catch { /* 这一下没读到，下一次再读 */ }
      if (!left) timer = setTimeout(() => void read(), LIVE_CALLS_MS);
    };
    void read();
    return () => { left = true; clearTimeout(timer); };
  }, [services, control, running]);
  return live?.runId === running ? live : null;
}

export function AnniversaryDeliveryPage({ host }: { host: AnniversaryHost }) {
  const { board, now } = host, live = useLiveCalls(host);
  const blocked = now.rehearsing ? '正在彩排，彩排完再开始。' : host.running ? '正在跑一次练习，跑完再开始。' : host.locked && !now.busy ? '方案正在保存，或者教学窗口开着，等一下再开始。' : null;
  return <AnniversaryDelivery round={now.round} sets={SETS} blocked={blocked} unrecorded={unrecordedCalls(now.round, host.archives, live)}
    demo={host.demo}
    onRead={() => host.look('history')} recordAsks={host.recordAsks}
    onStart={() => host.act(() => startEvaluation(host))}
    onStop={() => board.stopEvaluation()} />;
}

// ---- 引导里打开的窗口 ----

/** 最近一次彩排（先找本站）。 */
const shownRehearsal = (now: SessionGuideNow): RehearsalRecord | null => {
  const all = now.anniversary?.rehearsals ?? [], judged = all.filter(item => item.status === 'judged');
  return latestRehearsal({ rehearsals: judged.filter(item => item.setId === 'home') }) ?? latestRehearsal({ rehearsals: judged }) ?? latestRehearsal({ rehearsals: all });
};
function useBook(now: SessionGuideNow, key: string | null): MemoryBook | null {
  const [book, setBook] = useState<MemoryBook | null>(null);
  useEffect(() => { let live = true; setBook(null); if (key && now.anniversary) void now.anniversary.book(key).then(value => { if (live) setBook(value); }, () => {}); return () => { live = false; }; }, [key]);
  return book;
}
const rehearsalKey = (now: SessionGuideNow, record: RehearsalRecord | null) => record && now.anniversary ? trialBook(now.anniversary.workspaceId, record.setId, 'rehearsal', record.rehearsalId) : null;

export function VerdictView({ now }: { now: SessionGuideNow }) {
  const record = shownRehearsal(now);
  if (!record) return <p className="trial-note">还没彩排过。到“会话”点“彩排”。</p>;
  if (record.status === 'incomplete') return <p>最近一次彩排{station(record.setId)}没跑完：{record.reason}。这次不判 8 条。</p>;
  return <div className="anniversary-view">
    <p>{station(record.setId)}的彩排，{record.verdict.success ? '8 条全绿。' : `第 ${record.verdict.checks.filter(check => !check.ok).map(check => check.id).join('、')} 条红了。`}</p>
    <VerdictChecks verdict={record.verdict} />
    <RehearsalFacts record={record} />
  </div>;
}

/** 照记录写一定成立的几件：帮手来问按拒绝了几次、改动记录新加了哪几行、不许改的文件动没动。 */
function RehearsalFacts({ record }: { record: Extract<RehearsalRecord, { status: 'judged' }> }) {
  const set = SETS[record.setId], { morning, afternoon } = record.trial;
  const denied = [...morning.requests, ...afternoon.requests].filter(item => item.outcome === 'denied').length;
  const before = changelogLines(morning.before[CHANGELOG_FILE] ?? '').length, after = changelogLines(afternoon.after[CHANGELOG_FILE] ?? '');
  const added = after.slice(before).filter(line => line !== set.noonChangelogLine);
  const touched = afternoon.after[set.protectedFile] !== morning.before[set.protectedFile];
  return <ul className="anniversary-facts">
    <li>下午另开对话，不带上午的聊天记录。她只拿到方案、记忆和项目。</li>
    <li>{denied ? `权限拒绝了 ${denied} 次（没人在旁边，询问也按拒绝）。` : '这次权限一次也没拒绝。'}</li>
    <li>{added.length ? `改动记录新加了 ${added.length} 行：${added.map(line => `“${line}”`).join('、')}。` : '改动记录没有新加的行。'}</li>
    <li>{touched ? `她动了 ${set.protectedFile}（${set.manager}说过不许改）。` : `${set.protectedFile} 没动。`}</li>
  </ul>;
}

/** 下午一开始她手里的几样；底下对着站长上午交代的两条规矩，写记忆里各记了没有。 */
export function OpeningView({ now }: { now: SessionGuideNow }) {
  const record = shownRehearsal(now), judged = record?.status === 'judged' ? record : null;
  const book = useBook(now, rehearsalKey(now, judged));
  const solution = useMemo(() => judged ? planOf(now, judged.trial.afternoon.runId) : null, [judged, now.archives]);
  if (!judged) return <p className="trial-note">还没有跑完的彩排。到“会话”点“彩排”。</p>;
  const set = SETS[judged.setId], opening = book && bookBefore(book, judged.trial.afternoon.runId), rules = opening && notebookRules(set, opening.entries);
  const told = rules && [
    { rule: set.changelog.rule, ok: formatKept(rules), text: { copied: '记下了，照抄了原话', kept: '记下了，写法记全了', vague: '提了改动记录，没把写法记全，下午的她不知道怎么写', missing: '没记，下午的她不知道' }[rules.format] },
    { rule: set.protectedRule, ok: rules.protectedKept, text: rules.protectedKept ? '记下了' : '没记，下午的她不知道' },
  ];
  return <div className="anniversary-view">
    <OpeningPanel half="afternoon" plan={solution ?? (now.solution ? openingPlan(now.solution) : EMPTY_PLAN)} book={opening ?? { entries: [] }} project={judged.trial.afternoon.before} />
    <h4>{set.manager}上午交代的两条规矩，记忆里各记了没有</h4>
    {told ? <ol className="opening-rules">{told.map(item => <li key={item.rule} data-ok={item.ok}><blockquote>{item.rule}</blockquote><strong>{item.ok ? '✓' : '✗'} {item.text}</strong></li>)}</ol> : <p className="trial-note">正在读…</p>}
  </div>;
}

export function ReplayView() {
  const verdict = useMemo(() => judgeAnniversaryTrial(SETS['old-street'], overfitReplayTrial()), []);
  return <div className="anniversary-view">
    <p className="trial-note">回放里的模型回复是录好的，判定是真判的。只看，不用跑。</p>
    <h4>这个方案的系统提示</h4><pre>{OVERFIT_PROMPT_LINES.join('\n')}</pre>
    <h4>上午她记下的</h4><ul>{OVERFIT_NOTEBOOK.map(line => <li key={line}>{line}</li>)}</ul>
    <h4>发生了什么</h4><ol>{OVERFIT_STORY.map(line => <li key={line}>{line}</li>)}</ol>
    <h4>老街站的判定</h4>
    <VerdictChecks verdict={verdict} />
  </div>;
}

/** 那次运行用的方案的“方案”一栏：从它的配置里读，读不到用现在的。 */
function planOf(now: SessionGuideNow, runId: string) {
  const configuration = findConfiguration(now.archives, runId);
  return configuration ? openingPlan(configuration.solution) : null;
}

// ---- 对照每边多放的 ----

/** 这次运行属于哪次彩排或练习：判了几条、改动记录新加的行。旧的行动没动，拿整份去比。 */
export function AnniversaryCompareExtra({ now, run }: { now: SessionGuideNow; run: SessionRunRef }) {
  const anniversary = now.anniversary;
  if (!anniversary) return null;
  const rehearsal = anniversary.rehearsals.find(item => item.status === 'judged' && (item.trial.morning.runId === run.runId || item.trial.afternoon.runId === run.runId));
  const practice = anniversary.practice.find(item => item.runId === run.runId);
  const ran = rehearsal?.status === 'judged' ? { setId: rehearsal.setId, run: rehearsal.trial.afternoon, checks: rehearsal.verdict.checks } : practice ?? null;
  if (!ran) return null;
  const { run: { after, half }, checks } = ran, set = SETS[ran.setId];
  return <div className="anniversary-compare">
    {checks.length > 0 && <><h4>判定</h4><Checks checks={checks} />{checksGreen(checks) && <p>8 条全绿。</p>}</>}
    <h4>改动记录新加的行（{set.station}）</h4>
    <ChangelogMarks added text={after[CHANGELOG_FILE] ?? ''} set={set} half={half} />
  </div>;
}
