import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { DemoLink } from '../../demo/DemoLink';
import { useDemo } from '../../demo/entry';
import { EmployeeCard, EmployeeFace, EmployeeSays, useEmployee } from '../../story';
import type { ReactionKey } from '../../story';
import { Icon } from '../../ui/Icon';
import { lookupEntries } from './lookup';
import { LookupMenu } from '../guide/LookupMenu';
import { ProblemList } from '../guide/ProblemList';
import { taskCount, taskName } from './guide';
import type { GuideAction, GuideTask, GuideView, GuidedLevel } from './guide';
import type { Trouble } from './trouble';
import type { StepHelp } from './use-step-help';
import './guide.css';

const HIDDEN_KEY = 'agent-learning-guide-hidden';
const storedHidden = () => { try { return globalThis.localStorage.getItem(HIDDEN_KEY) === '1'; } catch { return false; } };

export interface GuideRailProps {
  level: GuidedLevel; view: GuideView;
  trouble: Trouble | null;
  /** 正在用的模型名称。没连接是 null。 */
  model: string | null;
  /** 正在用的模型服务，例如 DeepSeek。要学习者去哪家平台，就写这家。 */
  service: string;
  reaction: ReactionKey | null;
  running: boolean;
  /** 演示里替人做当前这一步。平时学习没有。 */
  help?: StepHelp | null;
  /** 组件详情或者运行结果。开着的时候，引导缩成顶上一条。 */
  panel: ReactNode;
  /** 最后一个任务做完以后的按钮文字，例如“进入第二关”。 */
  nextLevel: string;
  act(action: GuideAction): void;
  next(): void;
  /** 做完的任务上“放进聊天记录”的按钮：放好再进下一个任务。 */
  keep(): void;
  /** 再打开这个任务的完成页（中心弹窗）。做完、有完成页的任务才给。 */
  reopenDone?(): void;
  fix(kind: NonNullable<Trouble['fix']>): void;
  replayOpening(): void;
  /** 收起或者展开以后告诉画布，窄窗口里组件箱要不要让位。 */
  onHidden(hidden: boolean): void;
}

/** 右侧一栏：平时是引导；打开组件详情或运行结果时，引导让成顶上一条，点开时盖住并藏起详情；也可以整个收起。 */
export function GuideRail(p: GuideRailProps) {
  const [hidden, setHidden] = useState(storedHidden), [open, setOpen] = useState(false), [missed, setMissed] = useState(false);
  const rail = useRef<HTMLElement>(null), stripButton = useRef<HTMLButtonElement>(null), overlay = useId();
  const { view, trouble } = p, done = view.at < 0, step = view.steps[view.at]?.step, panelOpen = Boolean(p.panel);
  const hide = (value: boolean) => { setHidden(value); setOpen(false); setMissed(false); try { globalThis.localStorage.setItem(HIDDEN_KEY, value ? '1' : '0'); } catch { /* 记不住就只在这次打开期间有效。 */ } };
  useEffect(() => { p.onHidden(hidden); }, [hidden]);
  // 收起来的时候出了错或者做完了一个任务，小标签上亮一个点。
  const news = trouble ? trouble.kind : done ? `done-${view.number}` : '';
  useEffect(() => { if (hidden && news) setMissed(true); }, [news]);
  useEffect(() => { if (!panelOpen) setOpen(false); }, [panelOpen]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    // 去点画布或者别的地方，展开的引导就收回去。Esc 一次只退一层：先收随手查，再收它，再关详情。
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !rail.current?.contains(event.target)) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape' || document.querySelector('dialog[open]') || rail.current?.querySelector('.guide-lookup-panel')) return; event.preventDefault(); event.stopPropagation(); close(); stripButton.current?.focus(); };
    window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', escape, true);
    return () => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', escape, true); };
  }, [open]);

  const named = useNamed();
  const name = taskName(p.level, view.number), intro = Boolean(p.level.tasks[0]?.intro), position = intro && view.number === 1 ? '导入' : `${view.number - (intro ? 1 : 0)}/${taskCount(p.level)}`;
  const small = trouble ? '卡住了' : done ? `${name} 完成` : `${name} · 第 ${view.at + 1} / ${view.steps.length} 步`;
  const line = trouble ? trouble.short : done ? '读完了，点这里继续' : named(step!.text);
  const body = <GuideBody {...p} act={action => { setOpen(false); p.act(action); }} next={() => { setOpen(false); p.next(); }} keep={() => { setOpen(false); p.keep(); }} fix={kind => { setOpen(false); p.fix(kind); }} {...(p.reopenDone ? { reopenDone: () => { setOpen(false); p.reopenDone!(); } } : {})} />;
  const head = <header className="guide-head"><h2>引导</h2><div className="guide-head-tools"><LookupMenu entries={lookupEntries(p.service, p.level.levelId)} replayOpening={() => { setOpen(false); p.replayOpening(); }} /><button type="button" className="icon-button" aria-label="收起引导" title="收起引导" onClick={() => hide(true)}><Icon name="expandPanel" size={15} /></button></div></header>;
  const helper = p.help && <button type="button" className="guide-help" disabled={p.help.busy} onClick={() => { setOpen(false); p.help!.run(); }}>帮我做这一步</button>;
  // 读屏软件只听当前这一步，别的不念。
  const announce = <p className="guide-announce" role="status">{small}。{line}</p>;
  if (hidden) return <>{announce}{panelOpen ? <div className="guide-rail" data-hidden="true">{p.panel}</div> : <button type="button" className="guide-tab" title="展开引导" aria-label={`展开引导，${name}`} onClick={() => hide(false)}>引导 {position}{missed && <i className="guide-dot" />}</button>}</>;
  if (!panelOpen) return <aside ref={rail} className="guide-rail" aria-label="引导">{announce}<div className="guide-card">
    {head}
    <div className="guide-staff"><EmployeeCard full vacant model={p.model} reaction={p.reaction} /></div>
    {body}
  </div></aside>;
  const speaks = p.running || trouble !== null || done || view.steps.some(item => item.step.id === 'run' && item.done);
  return <aside ref={rail} className="guide-rail" aria-label="引导和详情" data-panel-open="true">{announce}
    <button ref={stripButton} type="button" className="guide-strip" data-tone={trouble ? 'bad' : done ? 'done' : 'step'} aria-expanded={open} {...(open ? { 'aria-controls': overlay } : {})} title={open ? '收起引导' : '展开引导'} onClick={() => setOpen(value => !value)}>
      <EmployeeFace vacant reaction={p.reaction} /><span className="guide-strip-words"><small>{small}</small><strong>{line}</strong>{speaks && <EmployeeSays vacant reaction={p.reaction} />}</span><Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
    </button>
    {!open && helper}
    <div className="guide-under" data-over={open}>{open && <section id={overlay} className="guide-card guide-over" aria-label="完整的引导">{head}{body}</section>}{p.panel}</div>
  </aside>;
}

/** 引导里的 `{员工}` 换成她现在的名字。 */
function useNamed() { const { name } = useEmployee(false); return (text: string) => text.replaceAll('{员工}', name); }

function GuideBody(p: GuideRailProps) {
  const { view, trouble } = p, { tasks } = p.level, done = view.at < 0, demo = useDemo(), named = useNamed(), { name: staff } = useEmployee(false);
  const label = (number: number) => tasks[0]?.intro ? number === 1 ? '导入' : String(number - 1) : String(number);
  // 做完的任务能翻回去看。只是看，不影响现在做到哪。
  const [past, setPast] = useState<number | null>(null);
  useEffect(() => { setPast(null); }, [view.number]);
  const looking = past === null ? null : tasks[past - 1]!;
  const scroller = useRef<HTMLDivElement>(null), current = useRef<HTMLLIElement>(null);
  useEffect(() => { scroller.current?.scrollTo?.({ top: 0 }); }, [view.number, done, trouble?.kind]);
  useEffect(() => { current.current?.scrollIntoView?.({ block: 'nearest' }); }, [view.at]);
  return <div ref={scroller} className="guide-body">
    <ProblemList problems={view.problems} name={staff} />
    <ol className="guide-trail" aria-label="这一关的任务">{tasks.map((task, index) => {
      const number = index + 1, state = number < view.number || number === view.number && done ? 'done' : number === view.number ? 'now' : 'later';
      return <li key={task.title} data-state={state}>{number < view.number ? <button type="button" aria-pressed={past === number} title={`回头看“${task.title}”`} onClick={() => setPast(past === number ? null : number)}>{task.intro ? label(number) : `${label(number)} ${task.title}`}</button> : <span {...(number === view.number ? { 'aria-current': 'step' as const } : {})}>{task.intro ? label(number) : `${label(number)} ${task.title}`}</span>}</li>;
    })}</ol>
    {looking ? <PastTask task={looking} back={() => setPast(null)} /> : <>
      <h3>{view.task.title}{view.task.intro && !done && <button type="button" className="guide-link guide-skip" onClick={() => p.act('skip-intro')}>{view.task.intro.skip}</button>}</h3>
      {done && <Finished task={view.task} name={taskName(p.level, view.number)} label={tasks[view.number] ? `下一个任务：${tasks[view.number]!.title}` : p.nextLevel} next={p.next} keep={p.keep} last={!tasks[view.number]} reopen={p.reopenDone} />}
      {trouble && <TroubleCard trouble={trouble} fix={p.fix} />}
      {view.task.letter && <Letter letter={view.task.letter} />}
      <p className="guide-teach">{view.task.teach}</p>
      <Figure parts={view.figure} />
      <ol className="guide-steps">{view.steps.map(({ step, done: ticked, note }, index) => {
        const now = index === view.at;
        return <li key={step.id} ref={now ? current : null} data-state={ticked ? 'done' : now ? 'now' : 'later'} {...(now ? { 'aria-current': 'step' as const } : {})}>
          <i aria-hidden="true">{ticked ? <Icon name="check" size={12} /> : index + 1}</i>
          <div>{now && step.lead && <p className="guide-step-lead">{named(step.lead)}</p>}<strong>{named(step.text)}</strong>{ticked && <span className="guide-ticked">（做到了）</span>}
            {note && <div className="guide-note">{note.quote && <blockquote>{note.quote}</blockquote>}{note.rows && <dl>{note.rows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.text}</dd></div>)}</dl>}{note.lines.map(line => <p key={line}>{line}</p>)}</div>}
            {now && <><StepHint text={named(demo?.active && step.demoHint || step.hint)} />
              {step.parts && <ol className="guide-parts">{step.parts.map(part => <li key={part}>{part}</li>)}</ol>}
              {step.sample && <pre className="guide-sample">{step.sample}</pre>}
              {step.more && !demo?.active && <details><summary>{step.more[0]}</summary><p>{step.more[1]}</p>{demo && !demo.active && <p><DemoLink to={demo.enter(p.level.levelId)}>去演示</DemoLink></p>}</details>}
              {(step.action || step.skip || p.help) && <div className="guide-step-actions">{step.action && <button type="button" className="primary" onClick={() => p.act(step.action!.does)}>{step.action.label}</button>}{step.skip && <button type="button" className="guide-link" onClick={() => p.act(step.skip!.does)}>{step.skip.label}</button>}{p.help && <button type="button" className="guide-help" disabled={p.help.busy} onClick={p.help.run}>帮我做这一步</button>}</div>}
            </>}
          </div>
        </li>;
      })}</ol>
    </>}
  </div>;
}

const StepHint = ({ text }: { text: string }) => text ? <p>{text}</p> : null;
function Letter({ letter }: { letter: NonNullable<GuideTask['letter']> }) {
  // 格式要求在信的开头，显示时挪到信下面单独一行。交给模型的还是原文。
  const body = letter.format && letter.text.startsWith(letter.format) ? letter.text.slice(letter.format.length) : letter.text;
  return <blockquote className="guide-letter"><p>{body}</p>{body !== letter.text && <details className="guide-letter-format"><summary>附：资料卡格式</summary><p>{letter.format}</p></details>}<footer><span className="guide-letter-tag">来信 · 会交给模型</span><span>—— {letter.from}</span></footer></blockquote>;
}
function Figure({ parts }: { parts: GuideView['figure'] }) {
  return parts.length ? <div className="guide-figure" aria-hidden="true">{parts.map((part, index) => <Fragment key={index}>{'box' in part ? <span data-on={part.on}>{part.box}</span> : <i data-on={part.on}>{part.arrow}</i>}</Fragment>)}</div> : null;
}
function TroubleCard({ trouble, fix }: { trouble: Trouble; fix: GuideRailProps['fix'] }) {
  return <section className="guide-trouble" role="alert"><strong>{trouble.title}</strong><p>{trouble.text}</p>
    {trouble.steps.length > 0 && <ol>{trouble.steps.map(step => <li key={step}>{step}</li>)}</ol>}
    {trouble.fix && <button type="button" onClick={() => fix(trouble.fix!)}>{trouble.fix === 'connection' ? '打开 LLM Call 的设置' : trouble.fix === 'component' ? `打开“${trouble.where ?? '出问题的组件'}”的本轮详情` : trouble.fix === 'limits' ? '打开运行设置' : '再核对一次'}</button>}</section>;
}
// 邮戳、回信和对照在屏幕中间的完成页里（访谈记录意见 6）。这里只留要做的：下一步的按钮，和再打开完成页。
function Finished({ task, name, label, next, keep, last, reopen }: { task: GuideTask; name: string; label: string; next(): void; keep(): void; last: boolean; reopen?: (() => void) | undefined }) {
  return <section className="guide-finished"><strong>{last ? '这一关通关了' : `${name} 完成`}</strong>{task.learned && <p><b>学到了：</b>{task.learned}</p>}
    <div className="guide-finished-actions">{task.keep && <button type="button" className="primary" onClick={keep}>{task.keep}</button>}
      <button type="button" className={task.keep ? undefined : 'primary'} onClick={next}>{label}</button>
      {reopen && <button type="button" className="guide-link" onClick={reopen}>再看一遍完成页</button>}</div>
    {last && <p className="guide-free">还想聊两句？双击“本轮用户消息”，写一封自己的信，随便试，不影响成绩。</p>}</section>;
}
function PastTask({ task, back }: { task: GuideTask; back(): void }) {
  return <><h3>{task.title}</h3>{task.letter && <Letter letter={task.letter} />}<p className="guide-teach">{task.teach}</p>{task.learned && <p className="guide-teach"><b>学到了：</b>{task.learned}</p>}<button type="button" onClick={back}>回到现在的任务</button></>;
}
