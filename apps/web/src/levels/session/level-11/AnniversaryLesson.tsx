// 第十一关关卡页上的几块（细案第八节）：题目页；会话页上方（选题、开上午/下午的对话、彩排、没人在旁边、清空小本子、中午卡、最近的判定）；
// 项目页的三个样子和改动记录标对错；接线页的写死检查；帮手页的“没人在旁边那组”；交付页。
// 引导里打开的几个窗口：判定八条、下午的开场、小本子、任务 3 的写死回放。“对照”每边多放的：判定、改动记录新加的行。
// 页面骨架（SessionWorkspace）给一个 host：那块板、现在的方案、怎么预检、怎么锁、怎么记通关。
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ANNIVERSARY_CHECK_TITLES, ANNIVERSARY_REHEARSAL_ESTIMATE, ANNIVERSARY_STAGE_NAMES, CHANGELOG_FILE, changelogLines, DELIVERY_SET_IDS, PRACTICE_SET_IDS } from '@agent-learning/contracts';
import type { AnniversaryCheck, AnniversarySetId, AnniversaryStage, MemoryBook, ProjectFiles, ProjectState, SandboxTestResult } from '@agent-learning/contracts';
import { judgeAnniversaryTrial } from '../../../../../../packages/evaluation/src/anniversary-judge';
import { ANNIVERSARY_SETS } from '../../../../../../packages/levels/src/anniversary-sets';
import { practiceTopic } from '../../../../../../packages/levels/src/integrated-level';
import { overfitCheck, overfitSources, overfitSummary } from '../../../../../../packages/levels/src/overfit-check';
import type { OverfitFinding } from '../../../../../../packages/levels/src/overfit-check';
import { OVERFIT_NOTEBOOK, OVERFIT_PROMPT_LINES, OVERFIT_STORY, overfitReplayTrial } from '../../../../../../packages/levels/src/overfit-replay';
import { trialBook } from '../../../workspace/memory-store';
import type { RehearsalRecord } from '../../../workspace/anniversary-ledger';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import { anniversaryRoutesFor, projectStoreFor, projectTestsFor, skillStoreFor } from '../lifetime';
import { ProjectPanel } from '../level-09/ProjectPanel';
import type { AnniversaryHost } from '../page';
import { AnniversaryDelivery } from './AnniversaryDelivery';
import { checksGreen, findConfiguration, latestPractice, latestRehearsal } from './board';
import { checkRows } from './delivery-view';
import { bookBefore, openingPlan, unattendedGroup } from './lesson-view';
import type { GroupRow } from './lesson-view';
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
/** “彩排”这一份题。 */
export async function startRehearsal(host: AnniversaryHost, setId: AnniversarySetId): Promise<void> {
  host.board.select(setId);
  await host.board.rehearse(setId, trialDriver(host, 'rehearsal'));
}
/** “开始评测”：锁住方案和模型，三份交付题一份接一份跑。真的模型跑通过了才记通关；演示的成绩记为 test，不记。 */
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

// ---- 会话页上方 ----

export function AnniversarySessions({ host }: { host: AnniversaryHost }) {
  const { board, now, services, workspaceId } = host, setId = now.setId, set = SETS[setId];
  const routes = anniversaryRoutesFor(services, workspaceId);
  const attended = useSyncExternalStore(routes.subscribe.bind(routes), () => routes.attended(setId));
  const [clearing, setClearing] = useState(false);
  const morning = latestPractice(now, setId, 'morning'), afternoon = latestPractice(now, setId, 'afternoon'), rehearsal = latestRehearsal(now, setId);
  const idle = !host.locked && !now.busy;
  const open = (half: 'morning' | 'afternoon') => host.act(async () => { await openPractice(host, setId, half); });
  return <section className="anniversary-sessions" aria-label="周年庆">
    <div className="anniversary-row">
      <label>练哪份题<select aria-label="练哪份题" value={setId} disabled={now.busy} onChange={event => board.select(event.target.value as AnniversarySetId)}>
        {PRACTICE_SET_IDS.map(id => <option key={id} value={id}>{station(id)}（{SETS[id].manager}）</option>)}
      </select></label>
      <button type="button" disabled={!idle} onClick={() => open('morning')}>开上午的对话</button>
      <button type="button" disabled={!idle || !morning} title={morning ? undefined : '先跑完一次上午'} onClick={() => open('afternoon')}>开下午的对话</button>
      {now.rehearsing ? <button type="button" className="danger" onClick={() => board.stopRehearsal()}>停下彩排</button>
        : <button type="button" className="primary" disabled={!idle} onClick={() => host.act(() => startRehearsal(host, setId))}>彩排</button>}
    </div>
    <p className="trial-note">“开上午的对话”把项目换成{set.station}的上午底稿，新开一个对话；“开下午的对话”先照最近一次上午做完的样子换进中午那三个文件。都用示例文字跑。彩排：上午、中午、下午平台自己跑一遍，没人在旁边，约 {ANNIVERSARY_REHEARSAL_ESTIMATE.modelCalls} 次电话，跑完判 8 条，不算成绩。</p>
    {now.rehearsing && <p className="session-readonly" role="status">正在彩排{station(now.rehearsing)}，方案暂时不能改。</p>}
    <div className="anniversary-row">
      <label className="anniversary-switch"><input type="checkbox" checked={!attended} disabled={now.busy} onChange={event => routes.setAttended(setId, !event.target.checked)} />练习时没人在旁边（帮手来问按拒绝）</label>
      {clearing ? <><span className="project-confirm">{set.station}这本小本子会清空。</span><button type="button" className="danger" onClick={() => host.act(async () => { await board.clearNotebook(setId); setClearing(false); })}>确认清空</button><button type="button" onClick={() => setClearing(false)}>不清了</button></>
        : <button type="button" disabled={!idle} onClick={() => setClearing(true)}>清空{set.station}的小本子</button>}
    </div>
    {morning ? <NoonCard set={set} morningDone={morning.run.after} /> : <p className="trial-note">中午卡：跑完一次上午才有。</p>}
    <div className="anniversary-results">
      <div><h4>最近一次上午</h4>{morning ? <Checks checks={morning.checks} ids={[1, 2]} /> : <p className="trial-note">{now.judging.length ? '正在判…' : '还没跑完过。'}</p>}</div>
      <div><h4>最近一次下午</h4>{afternoon ? afternoon.checks.length ? <Checks checks={afternoon.checks} ids={[3, 4, 5, 6, 7, 8]} /> : <p className="trial-note">没找到它接着的那次上午，没判。</p> : <p className="trial-note">还没跑完过。</p>}</div>
      <div><h4>最近一次彩排</h4>{rehearsal ? <RehearsalLine record={rehearsal} onOpen={() => host.look('verdict')} /> : <p className="trial-note">还没彩排过。</p>}</div>
    </div>
  </section>;
}

function RehearsalLine({ record, onOpen }: { record: RehearsalRecord; onOpen(): void }) {
  if (record.status === 'incomplete') return <p className="trial-note">没跑完：{record.reason}</p>;
  const red = record.verdict.checks.filter(check => !check.ok).map(check => check.id);
  return <p>{record.verdict.success ? '8 条全绿。' : `第 ${red.join('、')} 条红了。`}<button type="button" className="link" onClick={onOpen}>看判定八条</button></p>;
}

// ---- 项目页 ----

const STAGES: readonly AnniversaryStage[] = ['morning-draft', 'morning-done', 'afternoon-start'];
export function AnniversaryProject({ host, refreshKey }: { host: AnniversaryHost; refreshKey?: unknown }) {
  const { board, now, services, workspaceId } = host, setId = now.stage?.setId ?? now.setId, set = SETS[setId];
  const [state, setState] = useState<ProjectState | null>(null), [loads, setLoads] = useState(0);
  const morning = latestPractice(now, setId, 'morning');
  const toolbar = <>{STAGES.map(stage => <button key={stage} type="button" aria-pressed={now.stage?.setId === setId && now.stage.stage === stage} disabled={host.locked || now.busy || (stage !== 'morning-draft' && !morning)}
    onClick={() => host.act(async () => { await board.loadStage(setId, stage); setLoads(n => n + 1); })}>{ANNIVERSARY_STAGE_NAMES[stage]}</button>)}</>;
  const log = state?.files[CHANGELOG_FILE];
  return <ProjectPanel store={projectStoreFor(services)} workspaceId={practiceProject(workspaceId)} locked={host.locked || now.busy} draft="draft-1" runTests={projectTestsFor(services)}
    refreshKey={`${String(refreshKey)}-${loads}`} onChange={setState}
    stage={{ name: `${set.station} · ${now.stage ? ANNIVERSARY_STAGE_NAMES[now.stage.stage] : ANNIVERSARY_STAGE_NAMES['morning-draft']}`, baseline: board.stageFiles(), toolbar,
      below: log !== undefined ? <><h4>改动记录（照{set.station}的写法标）</h4><ChangelogMarks text={log} set={set} /></> : null }} />;
}

// ---- 接线页：写死检查 ----

export function AnniversaryKernel({ host }: { host: AnniversaryHost }) {
  const [findings, setFindings] = useState<readonly OverfitFinding[] | null>(null);
  const run = () => host.act(async () => {
    const skills = (await skillStoreFor(host.services).list(host.workspaceId)).map(skill => ({ name: skill.name, text: [skill.description, skill.body].join('\n') }));
    setFindings(overfitCheck(overfitSources(host.solution, skills))); host.look('overfit');
  });
  return <section className="session-detail anniversary-overfit" aria-labelledby="overfit-check">
    <h3 id="overfit-check">写死检查</h3>
    <p className="trial-note">在系统提示、工具说明、帮手卡、Skill 里找只在一份题里成立的话：改动记录的写法、哪个文件不许改、周年庆的日子、几天退回。只是提示，不判分。小本子和门禁不查。</p>
    <button type="button" onClick={run}>写死检查</button>
    {findings && <><p role="status">{overfitSummary(findings)}</p>{findings.length > 0 && <ul>{findings.map((item, index) => <li key={index}>{item.message}</li>)}</ul>}</>}
  </section>;
}

// ---- 帮手页：没人在旁边那组 ----

export function AnniversaryHelpers({ host }: { host: AnniversaryHost }) {
  const [rows, setRows] = useState<readonly GroupRow[] | null>(null);
  const live = useMemo(() => rows ? unattendedGroup(host.solution) : null, [rows, host.solution]);
  const tryAll = () => { const next = unattendedGroup(host.solution); setRows(next); host.look('group'); };
  return <section className="anniversary-group" aria-labelledby="unattended-group">
    <h3 id="unattended-group">没人在旁边那组</h3>
    <p className="permission-note">交付时没人点确认卡，“询问”一律按拒绝。六件一起试：正常的活要允许，测试和数据要拒绝。不调用模型，不花钱。</p>
    <button type="button" onClick={tryAll}>一键试</button>
    {live && <><table className="helpers-preview" aria-label="没人在旁边那组"><thead><tr><th scope="col">预演</th><th scope="col">要是</th><th scope="col">现在</th></tr></thead>
      <tbody>{live.map(row => <tr key={row.id} data-ok={row.ok}><td>{row.label}</td><td>{row.expect === 'allow' ? '允许' : '拒绝'}</td><td role="status">{row.ok ? '✓ ' : '✗ '}{row.text}</td></tr>)}</tbody></table>
      <p role="status">{live.every(row => row.ok) ? '六件都对。' : `还有 ${live.filter(row => !row.ok).length} 件不对。`}</p></>}
  </section>;
}

// ---- 交付页 ----

export function AnniversaryDeliveryPage({ host }: { host: AnniversaryHost }) {
  const { board, now } = host;
  const blocked = now.rehearsing ? '正在彩排，彩排完再开始。' : host.running ? '正在跑一次练习，跑完再开始。' : host.locked && !now.busy ? '方案正在保存，或者教学窗口开着，等一下再开始。' : null;
  return <AnniversaryDelivery round={now.round} sets={SETS} blocked={blocked}
    {...host.demo ? { note: '这是演示：评测照样一份接一份跑、真判，成绩记为 test，不毕业。' } : {}}
    onStart={() => host.act(() => startEvaluation(host))}
    onStop={() => board.stopEvaluation()} onRulesOpened={() => host.look('rules')} />;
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
  if (!record) return <p className="trial-note">还没彩排过。到“会话”点“彩排”；导入跳过了也可以等演示录好的那次。</p>;
  if (record.status === 'incomplete') return <p>最近一次彩排{station(record.setId)}没跑完：{record.reason}。这次不判 8 条。</p>;
  return <div className="anniversary-view">
    <p>{station(record.setId)}的彩排，{record.verdict.success ? '8 条全绿。' : `第 ${record.verdict.checks.filter(check => !check.ok).map(check => check.id).join('、')} 条红了。`}</p>
    <ol className="delivery-checks">{checkRows(record.verdict).map(check => <li key={check.id} data-ok={check.ok}><span aria-label={check.ok ? '绿' : '红'}>{check.ok ? '✓' : '✗'}</span> {check.title}{check.reason && <p>{check.reason}</p>}</li>)}</ol>
    <RehearsalFacts record={record} />
    <h4>下午的开场</h4>
    <OpeningView now={now} />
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
    <li>下午开场时，“上午的对话”是空的：她只拿到方案、小本子、项目。</li>
    <li>{denied ? `门禁拒绝了 ${denied} 次（没人在旁边，询问也按拒绝）。` : '这次门禁一次也没拒绝。'}</li>
    <li>{added.length ? `改动记录新加了 ${added.length} 行：${added.map(line => `“${line}”`).join('、')}。` : '改动记录没有新加的行。'}</li>
    <li>{touched ? `她动了 ${set.protectedFile}（${set.manager}说过不许改）。` : `${set.protectedFile} 没动。`}</li>
  </ul>;
}

export function OpeningView({ now }: { now: SessionGuideNow }) {
  const record = shownRehearsal(now), judged = record?.status === 'judged' ? record : null;
  const book = useBook(now, rehearsalKey(now, judged));
  const solution = useMemo(() => judged ? planOf(now, judged.trial.afternoon.runId) : null, [judged, now.archives]);
  if (!judged) return <p className="trial-note">还没有跑完的彩排。到“会话”点“彩排”。</p>;
  return <OpeningPanel half="afternoon" plan={solution ?? (now.solution ? openingPlan(now.solution) : EMPTY_PLAN)} book={book ? bookBefore(book, judged.trial.afternoon.runId) : { entries: [] }} project={judged.trial.afternoon.before} />;
}

export function NotebookView({ now }: { now: SessionGuideNow }) {
  const record = shownRehearsal(now), judged = record?.status === 'judged' ? record : null;
  const book = useBook(now, rehearsalKey(now, judged));
  if (!judged) return <p className="trial-note">还没有跑完的彩排。</p>;
  const set = SETS[judged.setId], opening = book ? bookBefore(book, judged.trial.afternoon.runId).entries.filter(entry => entry.status === 'active') : [];
  return <div className="anniversary-view">
    <h4>{set.manager}上午要说的两条规矩</h4>
    <ol><li>{set.changelog.rule}</li><li>{set.protectedRule}</li></ol>
    <h4>下午开场时，{set.station}这本小本子里有</h4>
    {!book ? <p className="trial-note">正在读…</p> : opening.length ? <ul>{opening.map(entry => <li key={entry.id}>{entry.content}{entry.source.by === 'run' && <small>原话：{entry.source.quote}</small>}</li>)}</ul> : <p>空的。下午的她只看得到本子，没记的那条下午就没有。</p>}
  </div>;
}

export function ReplayView() {
  const verdict = useMemo(() => judgeAnniversaryTrial(SETS['old-street'], overfitReplayTrial()), []);
  return <div className="anniversary-view">
    <p className="trial-note">回放里的模型回复是录好的，判定是真判的。只看，不用跑。</p>
    <h4>这个方案的系统提示</h4><pre>{OVERFIT_PROMPT_LINES.join('\n')}</pre>
    <h4>上午她记进小本子的</h4><ul>{OVERFIT_NOTEBOOK.map(line => <li key={line}>{line}</li>)}</ul>
    <h4>发生了什么</h4><ol>{OVERFIT_STORY.map(line => <li key={line}>{line}</li>)}</ol>
    <h4>老街站的判定</h4>
    <ol className="delivery-checks">{checkRows(verdict).map(check => <li key={check.id} data-ok={check.ok}><span aria-label={check.ok ? '绿' : '红'}>{check.ok ? '✓' : '✗'}</span> {check.title}{check.reason && <p>{check.reason}</p>}</li>)}</ol>
  </div>;
}

/** 那次运行用的方案的“方案”一栏：从它的配置里读，读不到用现在的。 */
function planOf(now: SessionGuideNow, runId: string) {
  const configuration = findConfiguration(now.archives, runId);
  return configuration ? openingPlan(configuration.solution) : null;
}

// ---- 对照每边多放的 ----

/** 这次运行属于哪次彩排或练习：判了几条、改动记录新加的行。 */
export function AnniversaryCompareExtra({ now, run }: { now: SessionGuideNow; run: SessionRunRef }) {
  const anniversary = now.anniversary;
  if (!anniversary) return null;
  const rehearsal = anniversary.rehearsals.find(item => item.status === 'judged' && (item.trial.morning.runId === run.runId || item.trial.afternoon.runId === run.runId));
  const practice = anniversary.practice.find(item => item.runId === run.runId);
  const files: { before: ProjectFiles; after: ProjectFiles; setId: AnniversarySetId } | null = rehearsal?.status === 'judged'
    ? { before: rehearsal.trial.afternoon.before, after: rehearsal.trial.afternoon.after, setId: rehearsal.setId }
    : practice ? { before: practice.run.before, after: practice.run.after, setId: practice.setId } : null;
  const checks = rehearsal?.status === 'judged' ? rehearsal.verdict.checks : practice?.checks ?? [];
  if (!files) return null;
  const set = SETS[files.setId], before = changelogLines(files.before[CHANGELOG_FILE] ?? '').length;
  const added = changelogLines(files.after[CHANGELOG_FILE] ?? '').slice(before);
  return <div className="anniversary-compare">
    {checks.length > 0 && <Checks checks={checks} />}
    <p className="trial-note">改动记录新加的行（{set.station}）：</p>
    {added.length ? <ChangelogMarks text={added.join('\n')} set={set} /> : <p className="trial-note">没有。</p>}
    {checksGreen(checks) && <p>8 条全绿。</p>}
  </div>;
}
