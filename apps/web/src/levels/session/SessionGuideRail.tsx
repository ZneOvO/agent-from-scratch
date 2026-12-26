// 会话关（第 5–9 关）右边的引导。样子照画布关的引导栏（../canvas/GuideRail.tsx），共用它的样式和问题清单；
// 会话关的页是几个标签，不和组件详情抢一栏，所以没有“缩成顶上一条”。
import { useEffect, useRef, useState } from 'react';
import { EmployeeCard, useEmployee } from '../../story';
import type { ReactionKey } from '../../story';
import { Icon } from '../../ui/Icon';
import { LookupMenu } from '../guide/LookupMenu';
import { ProblemList } from '../guide/ProblemList';
import { TaskTitle } from '../guide/RealProducts';
import type { LookupEntry } from '../canvas/lookup';
import type { SessionGuidedLevel, SessionGuideStep, SessionGuideTask, SessionGuideView, SessionPage, SessionSight } from './guide';
import '../canvas/guide.css';

const HIDDEN_KEY = 'agent-learning-guide-hidden';
const storedHidden = () => { try { return globalThis.localStorage.getItem(HIDDEN_KEY) === '1'; } catch { return false; } };
export const SESSION_PAGE_NAMES: Readonly<Record<SessionPage, string>> = { kernel: '接线', skills: 'Skill', memory: '记忆', project: '项目', permissions: '权限', helpers: '帮手', sessions: '会话', delivery: '作品与评测', questions: '题目' };

export interface SessionGuideRailProps {
  level: SessionGuidedLevel; view: SessionGuideView;
  /** 员工用的模型名称。没连上是 null。 */
  model: string | null; reaction: ReactionKey | null;
  /** 随手查的几条，在引导头部的“随手查”里。 */
  lookup: readonly LookupEntry[];
  /** 现在开着哪一页。“去……”按钮在这一页时不显示。 */
  page: SessionPage;
  /** 下一个任务现在还进不去的原因（例如方案还有要改的地方）。能进是 null。 */
  blocked: string | null;
  /** 正在运行、正在保存这类时候，按钮先不让按。 */
  busy: boolean;
  /** 演示里的“帮我做这一步”。不在演示里、这一步没法替做，是 null。 */
  help?: { readonly busy: boolean; run(): void } | null;
  go(page: SessionPage): void;
  /** 跳过先跑的那一步，或者别的可以跳过的步骤。 */
  skip(step: SessionGuideStep): void;
  skipIntro(): void;
  compare(): void;
  /** 看的一步打开页面给的窗口（第十关：三本意见簿、冲突回放）：按钮上的字，按看的是什么找。 */
  views?: Partial<Record<SessionSight, string>>;
  /** 这一关自己叫法不同的几页（第十一关的“交付”）。 */
  pageNames?: Partial<Record<SessionPage, string>>;
  openView?(sight: SessionSight): void;
  /** 最后一个任务：收好信（第十关是“收工”，字在 level.finish）。 */
  finish(): void;
  next(): void;
  /** 通关以后往哪走，例如“进入第六关”。没有地方可去、已经在那一页，是 null。 */
  onward?: { readonly label: string; run(): void } | null;
  /** 再打开这个任务的完成页（中心弹窗）。做完、有完成页的任务才给。 */
  reopenDone?(): void;
  replayOpening(): void;
  /** 新画布上接线的一步：点开“卡住了”，还差什么。不在接线、算不出来，是 null。 */
  stuck?: StuckWiring | null;
  /** 引导收起、展开时说一声：画布好知道右边盖住多宽。 */
  onHidden?(hidden: boolean): void;
}
/** “卡住了”一层一层给：断在哪（步骤上写好的一句）、接错的和还空着的口、再点一下才亮（session-canvas-spec.md 第五节）。 */
export interface StuckWiring {
  readonly loose: readonly { readonly id: string; readonly name: string; readonly ports: string }[];
  /** 自己接自己的卡：wrong 接在名字后面，说清哪两个口；fix 是怎么改。 */
  readonly selfs?: readonly { readonly id: string; readonly name: string; readonly wrong: string; readonly fix: string }[];
  /** 接错了地方的：哪张卡、哪个口、该接到哪，和点了运行说的是同一句话。 */
  readonly wrong?: readonly { readonly id: string; readonly name: string; readonly text: string }[];
  /** 放错了一层，要先挪过去的那张，上面两样里都没有它的时候才写。 */
  readonly move?: { readonly id: string; readonly name: string; readonly to: string } | undefined;
  /** 组件箱里还有没拿的。 */
  readonly missing: readonly string[];
  /** 手上的卡还有没接对的口，亮得出来。有一张放错了一层的，先挪它，这时候没有口可亮。 */
  readonly next: boolean;
  readonly lit: boolean;
  light(): void;
  locate(id: string): void;
}

/** 右侧一栏的引导，可以整个收起。 */
export function SessionGuideRail(p: SessionGuideRailProps) {
  const [hidden, setHidden] = useState(storedHidden), [missed, setMissed] = useState(false);
  const { view } = p, step = view.steps[view.at]?.step;
  const hide = (value: boolean) => { setHidden(value); setMissed(false); try { globalThis.localStorage.setItem(HIDDEN_KEY, value ? '1' : '0'); } catch { /* 记不住就只在这次打开期间有效。 */ } };
  useEffect(() => { p.onHidden?.(hidden); }, [hidden]);
  // 收起来的时候做完了一个任务，小标签上亮一个点。
  const news = view.complete ? `done-${view.number}` : '';
  useEffect(() => { if (hidden && news) setMissed(true); }, [news]);
  const named = useNamed(), position = view.task.intro ? '导入' : `${view.number - (p.level.tasks[0]?.intro ? 1 : 0)}/${view.total}`;
  const small = view.complete ? `${view.name} 完成` : `${view.name} · 第 ${view.at + 1} / ${view.steps.length} 步`;
  const line = view.complete ? '这个任务做完了' : step ? named(step.text) : '';
  // 读屏软件只听当前这一步，别的不念。
  const announce = <p className="guide-announce" role="status">{small}。{line}</p>;
  if (hidden) return <>{announce}<button type="button" className="guide-tab" title="展开引导" aria-label={`展开引导，${view.name}`} onClick={() => hide(false)}>引导 {position}{missed && <i className="guide-dot" />}</button></>;
  return <aside className="guide-rail session-guide" aria-label="引导">{announce}<div className="guide-card">
    <header className="guide-head"><h2>引导</h2><div className="guide-head-tools"><LookupMenu entries={p.lookup} replayOpening={p.replayOpening} /><button type="button" className="icon-button" aria-label="收起引导" title="收起引导" onClick={() => hide(true)}><Icon name="expandPanel" size={15} /></button></div></header>
    <div className="guide-staff"><EmployeeCard full model={p.model} reaction={p.reaction} /></div>
    <GuideBody {...p} />
  </div></aside>;
}

/** 引导里的 `{员工}` 换成她现在的名字。 */
function useNamed() { const { name } = useEmployee(false); return (text: string) => text.replaceAll('{员工}', name); }

function GuideBody(p: SessionGuideRailProps) {
  const { view } = p, { tasks } = p.level, named = useNamed(), { name: staff } = useEmployee(false), intro = Boolean(tasks[0]?.intro);
  const label = (number: number) => intro ? number === 1 ? '导入' : String(number - 1) : String(number);
  // 做完的任务能翻回去看。只是看，不影响现在做到哪。
  const [past, setPast] = useState<number | null>(null);
  useEffect(() => { setPast(null); }, [view.number]);
  const looking = past === null ? null : tasks[past - 1]!;
  const scroller = useRef<HTMLDivElement>(null), current = useRef<HTMLLIElement>(null);
  useEffect(() => { scroller.current?.scrollTo?.({ top: 0 }); }, [view.number, view.complete]);
  useEffect(() => { current.current?.scrollIntoView?.({ block: 'nearest' }); }, [view.at]);
  const last = view.number === tasks.length;
  return <div ref={scroller} className="guide-body">
    <ProblemList problems={view.problems} name={staff} />
    <ol className="guide-trail" aria-label="这一关的任务">{tasks.map((task, index) => {
      const number = index + 1, state = number < view.number || number === view.number && view.complete ? 'done' : number === view.number ? 'now' : 'later', text = task.intro ? label(number) : `${label(number)} ${task.title}`;
      return <li key={task.title} data-state={state}>{number < view.number ? <button type="button" aria-pressed={past === number} title={`回头看“${task.title}”`} onClick={() => setPast(past === number ? null : number)}>{text}</button> : <span {...(number === view.number ? { 'aria-current': 'step' as const } : {})}>{text}</span>}</li>;
    })}</ol>
    {looking ? <PastTask level={p.level} number={past!} back={() => setPast(null)} /> : <>
      <TaskTitle key={view.number} levelId={p.level.levelId} number={view.number} intro={intro} title={view.task.title}>{view.task.intro && !view.complete && <button type="button" className="guide-link guide-skip" disabled={p.busy} onClick={p.skipIntro}>{view.task.intro.skip}</button>}</TaskTitle>
      {/* 紧跟在标题下面：放在步骤后头，一打勾、一收起哪句话，它就往上挪，正要点就点空了。 */}
      {view.task.compare && (view.complete || view.at > 0) && view.steps[view.at]?.step.look !== 'compare' && <p className="session-guide-compare"><button type="button" className="guide-link" onClick={p.compare}>对照：{view.task.compare.before}和{view.task.compare.after}</button></p>}
      {view.complete && <Finished task={view.task} name={view.name} last={last} next={tasks[view.number]} blocked={p.blocked} busy={p.busy} go={p.next} onward={p.onward} reopen={p.reopenDone} />}
      <Teach text={named(view.teach)} />
      {view.seen && <p className="guide-teach session-guide-seen">{named(view.seen)}</p>}
      <ol className="guide-steps">{view.steps.map(({ step, done, hint, said, trouble }, index) => {
        const now = index === view.at;
        return <li key={step.id} ref={now ? current : null} data-state={done ? 'done' : now ? 'now' : 'later'} {...(now ? { 'aria-current': 'step' as const } : {})}>
          <i aria-hidden="true">{done ? <Icon name="check" size={12} /> : index + 1}</i>
          <div><strong>{named(step.text)}</strong>{done && <span className="guide-ticked">（做到了）</span>}
            {done && said && said.split('\n').map(line => <p key={line} className="session-guide-said">{named(line)}</p>)}
            {now && <StepNow step={step} hint={hint} trouble={trouble} {...p} />}
          </div>
        </li>;
      })}</ol>
    </>}
  </div>;
}

/** 任务开头的话，换行就是分段，两个星号中间的加粗。 */
const Teach = ({ text }: { text: string }) => <div className="guide-teach">{text.split('\n').map(line => <p key={line}>{line.split('**').map((part, index) => index % 2 ? <strong key={index}>{part}</strong> : part)}</p>)}</div>;
/** 还差什么，点名字跳过去；再点才把该接的口亮出来。 */
function Stuck({ loose, selfs = [], wrong = [], move, missing, next, lit, light, locate }: StuckWiring) {
  // 名字自己带引号（“工具执行”里的……），点得动的字又是蓝的，外面不再套一层。
  const jump = (id: string, name: string) => <button type="button" className="guide-link" title="在画布上找到它" onClick={() => locate(id)}>{name}</button>;
  return <div className="guide-stuck">
    {selfs.map(item => <p key={item.id}>{jump(item.id, item.name)}{item.wrong}。{item.fix}。</p>)}
    {wrong.length > 0 && <><p>接错了地方：</p><ul>{wrong.map(item => <li key={`${item.id} ${item.text}`}>{jump(item.id, item.name)}：{item.text}</li>)}</ul></>}
    {move && <p>{jump(move.id, move.name)}{move.to}。</p>}
    {loose.length > 0 && <><p>还空着的口：</p><ul>{loose.map(item => <li key={item.id}>{jump(item.id, item.name)}：{item.ports}</li>)}</ul></>}
    {missing.length > 0 && <p>组件箱里还有没拿的：{missing.join('、')}。</p>}
    {!loose.length && !selfs.length && !wrong.length && !missing.length && next && <p>还差一处：可能是漏了一根，也可能是接错了地方。</p>}
    {next && <button type="button" aria-pressed={lit} onClick={light}>{lit ? '不亮了' : '把该接的口亮出来'}</button>}
  </div>;
}
function StepNow({ step, hint, trouble, ...p }: SessionGuideRailProps & { step: SessionGuideStep; hint: string; trouble: string | null }) {
  const named = useNamed(), skippable = Boolean(step.trial && !step.trial.only || step.skippable);
  const go = step.go && step.go !== p.page ? step.go : null, compare = step.look === 'compare', finish = step.id === 'finish' && p.view.number === p.level.tasks.length;
  const sight = step.look && p.views?.[step.look] && p.openView ? step.look : null;
  return <>
    {hint && <p>{named(hint)}</p>}
    {step.trial && !step.trial.only && <p className="session-guide-free">这一次不核对，跑出什么样都行。</p>}
    {(trouble || p.stuck) && <details><summary>卡住了</summary>{trouble && <p>{named(trouble)}</p>}{p.stuck && <Stuck {...p.stuck} />}</details>}
    {step.more && <details><summary>{step.more[0]}</summary><p>{named(step.more[1])}</p></details>}
    {(go || compare || finish || sight || skippable || p.help) && <div className="guide-step-actions">
      {p.help && <button type="button" className="guide-help" disabled={p.help.busy} onClick={p.help.run}>帮我做这一步</button>}
      {finish && <button type="button" className="primary" disabled={p.busy} onClick={p.finish}>{p.level.finish ?? '收好信'}</button>}
      {compare && <button type="button" className="primary" onClick={p.compare}>对照</button>}
      {sight && <button type="button" className="primary" onClick={() => p.openView!(sight)}>{p.views![sight]}</button>}
      {go && <button type="button" className={finish || compare || sight ? undefined : 'primary'} onClick={() => p.go(go)}>去{p.pageNames?.[go] ?? SESSION_PAGE_NAMES[go]}</button>}
      {skippable && <button type="button" className="guide-link" disabled={p.busy} onClick={() => p.skip(step)}>跳过这一步</button>}
    </div>}
  </>;
}

// 邮戳、学到了什么和前后对照在屏幕中间的完成页里（访谈记录意见 6）。这里只留要做的：下一步的按钮，和再打开完成页。
function Finished({ task, name, last, next, blocked, busy, go, onward, reopen }: { task: SessionGuideTask; name: string; last: boolean; next: SessionGuideTask | undefined; blocked: string | null; busy: boolean; go(): void; onward: SessionGuideRailProps['onward']; reopen?: (() => void) | undefined }) {
  return <section className="guide-finished"><strong>{last ? '这一关通关了' : `${name} 完成`}</strong>{task.learned && <p><b>学到了：</b>{task.learned}</p>}
    <div className="guide-finished-actions">{next ? <button type="button" className="primary" disabled={busy || blocked !== null} onClick={go}>下一个任务：{next.title}</button>
      : onward && <button type="button" className="primary" onClick={onward.run}>{onward.label}</button>}
      {reopen && <button type="button" className="guide-link" onClick={reopen}>再看一遍完成页</button>}</div>
    {next && blocked && <p className="session-guide-blocked">{blocked}</p>}</section>;
}
function PastTask({ level, number, back }: { level: SessionGuidedLevel; number: number; back(): void }) {
  const named = useNamed(), task = level.tasks[number - 1]!;
  return <><TaskTitle key={number} levelId={level.levelId} number={number} intro={Boolean(level.tasks[0]?.intro)} title={task.title} /><Teach text={named(task.after ?? task.teach)} />{task.learned && <p className="guide-teach"><b>学到了：</b>{task.learned}</p>}<button type="button" onClick={back}>回到现在的任务</button></>;
}
