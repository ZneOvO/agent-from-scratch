// 会话关（第 5–9 关）右边的引导。样子照画布关的引导栏（../canvas/GuideRail.tsx），共用它的样式和问题清单；
// 会话关的页是几个标签，不和组件详情抢一栏，所以没有“缩成顶上一条”。
import { useEffect, useRef, useState } from 'react';
import { EmployeeCard, useEmployee } from '../../story';
import type { ReactionKey } from '../../story';
import { Icon } from '../../ui/Icon';
import { ProblemList } from '../guide/ProblemList';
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
  /** 随手查的几条。 */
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
  replayOpening(): void;
}

/** 右侧一栏的引导，可以整个收起。 */
export function SessionGuideRail(p: SessionGuideRailProps) {
  const [hidden, setHidden] = useState(storedHidden), [missed, setMissed] = useState(false);
  const { view } = p, step = view.steps[view.at]?.step;
  const hide = (value: boolean) => { setHidden(value); setMissed(false); try { globalThis.localStorage.setItem(HIDDEN_KEY, value ? '1' : '0'); } catch { /* 记不住就只在这次打开期间有效。 */ } };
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
    <header className="guide-head"><h2>引导</h2><button type="button" className="icon-button" aria-label="收起引导" title="收起引导" onClick={() => hide(true)}><Icon name="expandPanel" size={15} /></button></header>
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
    {looking ? <PastTask task={looking} back={() => setPast(null)} /> : <>
      <h3>{view.task.title}{view.task.intro && !view.complete && <button type="button" className="guide-link guide-skip" disabled={p.busy} onClick={p.skipIntro}>{view.task.intro.skip}</button>}</h3>
      {view.complete && <Finished task={view.task} name={view.name} last={last} next={tasks[view.number]} blocked={p.blocked} busy={p.busy} go={p.next} delivery={() => p.go('delivery')} />}
      <p className="guide-teach">{named(view.teach)}</p>
      {view.seen && <p className="guide-teach session-guide-seen">{named(view.seen)}</p>}
      <ol className="guide-steps">{view.steps.map(({ step, done, hint, said, trouble }, index) => {
        const now = index === view.at;
        return <li key={step.id} ref={now ? current : null} data-state={done ? 'done' : now ? 'now' : 'later'} {...(now ? { 'aria-current': 'step' as const } : {})}>
          <i aria-hidden="true">{done ? <Icon name="check" size={12} /> : index + 1}</i>
          <div><strong>{named(step.text)}</strong>{done && <span className="guide-ticked">（做到了）</span>}
            {done && said && <p className="session-guide-said">{named(said)}</p>}
            {now && <StepNow step={step} hint={hint} trouble={trouble} {...p} />}
          </div>
        </li>;
      })}</ol>
      {view.task.compare && (view.complete || view.at > 0) && view.steps[view.at]?.step.look !== 'compare' && <p className="session-guide-compare"><button type="button" className="guide-link" onClick={p.compare}>对照：{view.task.compare.before}和{view.task.compare.after}</button></p>}
    </>}
    <section className="guide-lookup" aria-label="随手查"><h3>随手查</h3>{p.lookup.map(entry => <details key={entry.title}><summary>{entry.title}</summary><p>{entry.text}</p></details>)}
      <button type="button" className="guide-link" onClick={p.replayOpening}>重看开场</button></section>
  </div>;
}

function StepNow({ step, hint, trouble, ...p }: SessionGuideRailProps & { step: SessionGuideStep; hint: string; trouble: string | null }) {
  const named = useNamed(), skippable = Boolean(step.trial || step.skippable);
  const go = step.go && step.go !== p.page ? step.go : null, compare = step.look === 'compare', finish = step.id === 'finish' && p.view.number === p.level.tasks.length;
  const sight = step.look && p.views?.[step.look] && p.openView ? step.look : null;
  return <>
    {hint && <p>{named(hint)}</p>}
    {step.trial && <p className="session-guide-free">这一次不核对，跑出什么样都行。</p>}
    {trouble && <details><summary>卡住了</summary><p>{named(trouble)}</p></details>}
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

/** 章上的字：四个字以内一行，再长就折成两行。 */
const stampLines = (text: string) => text.length <= 4 ? [text] : [text.slice(0, Math.ceil(text.length / 2)), text.slice(Math.ceil(text.length / 2))];
function Stamp({ text, big }: { text: string; big: boolean }) { return text ? <span className="guide-stamp" data-big={big} aria-hidden="true">{stampLines(text).map(part => <span key={part}>{part}</span>)}</span> : null; }
function Finished({ task, name, last, next, blocked, busy, go, delivery }: { task: SessionGuideTask; name: string; last: boolean; next: SessionGuideTask | undefined; blocked: string | null; busy: boolean; go(): void; delivery(): void }) {
  return <section className="guide-finished"><Stamp text={task.stamp} big={last} /><strong>{last ? '这一关通关了' : `${name} 完成`}</strong>{task.learned && <p><b>学到了：</b>{task.learned}</p>}
    {next ? <><button type="button" className="primary" disabled={busy || blocked !== null} onClick={go}>下一个任务：{next.title}</button>{blocked && <p className="session-guide-blocked">{blocked}</p>}</>
      : <button type="button" onClick={delivery}>去作品与评测看通关奖励</button>}</section>;
}
function PastTask({ task, back }: { task: SessionGuideTask; back(): void }) {
  const named = useNamed();
  return <><h3>{task.title}</h3><p className="guide-teach">{named(task.after ?? task.teach)}</p>{task.learned && <p className="guide-teach"><b>学到了：</b>{task.learned}</p>}<button type="button" onClick={back}>回到现在的任务</button></>;
}
