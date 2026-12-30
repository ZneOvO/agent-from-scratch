import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { DemoLink } from '../../demo/DemoLink';
import { useDemo } from '../../demo/entry';
import { EmployeeCard, EmployeeFace, EmployeeSays, useEmployee } from '../../story';
import type { ReactionKey } from '../../story';
import { Icon } from '../../ui/Icon';
import { AGENT_ENTRY, lookupEntries } from './lookup';
import { LookupMenu } from '../guide/LookupMenu';
import { ProblemList } from '../guide/ProblemList';
import { TaskTitle } from '../guide/RealProducts';
import { cardTitle } from '../guide/ConceptCard';
import { onwardLabel, taskName, taskPosition } from './guide';
import type { GuideAction, GuideCard, GuideNote, GuideStep, GuideTask, GuideView, GuidedLevel } from './guide';
import type { Trouble } from './trouble';
import { GuestLetterText } from './GuestLetterText';
import type { StepHelp } from './use-step-help';
import './guide.css';

const HIDDEN_KEY = 'agent-learning-guide-hidden';
const storedHidden = () => { try { return globalThis.localStorage.getItem(HIDDEN_KEY) === '1'; } catch { return false; } };

export interface GuideRailProps {
  /** 通关后另写自己的信，上一位客人的评价只属于原题。 */
  ownLetter?: boolean;
  level: GuidedLevel; view: GuideView;
  trouble: Trouble | null;
  /** LLM Call 的设置已经开着：卡住了时不放“打开 LLM Call 的设置”，点了什么都不会变。 */
  settingsOpen?: boolean;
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
  /** 做完以后往下走：该放进聊天记录的先放好，再进下一个任务或者下一关。 */
  onward(): void;
  /** 再打开讲概念的卡片。 */
  showCard(card: GuideCard): void;
  /** 再打开这个任务的完成页（中心弹窗）。做完、有完成页的任务才给。 */
  reopenDone?(): void;
  fix(kind: NonNullable<Trouble['fix']>): void;
  replayOpening(): void;
  /** 收起或者展开以后告诉画布，窄窗口里组件箱要不要让位。 */
  onHidden(hidden: boolean): void;
}

/** 右侧一栏：平时是引导；打开组件详情或运行结果时，引导让成顶上一条，点开时盖住并藏起详情；也可以整个收起。 */
export function GuideRail(p: GuideRailProps) {
  const [hidden, setHidden] = useState(storedHidden), [open, setOpen] = useState(false), [missed, setMissed] = useState(false), demo = useDemo();
  const rail = useRef<HTMLElement>(null), stripButton = useRef<HTMLButtonElement>(null), overlay = useId();
  const { view, trouble } = p, done = view.at < 0, step = view.steps[view.at]?.step, panelOpen = Boolean(p.panel), fixable = canFix(p);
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
  const name = taskName(p.level, view.number), position = taskPosition(p.level, view.number);
  const section = view.section, progress = section ? `第 ${section.number} 段 · 第 ${view.at - section.start + 1} / ${section.end - section.start} 步` : `第 ${view.at + 1} / ${view.steps.length} 步`;
  const small = trouble ? '卡住了' : p.ownLetter ? '自己写的信' : done ? `${name} 完成` : `${name} · ${progress}`;
  const line = trouble ? trouble.short : p.ownLetter ? '自由试写，不影响成绩' : done ? view.task.title : named(demo?.active && step!.demoText || step!.text), hint = trouble || done ? '' : named(demo?.active && step!.demoHint || step!.brief || step!.hint);
  const body = <GuideBody {...p} act={action => { setOpen(false); p.act(action); }} onward={() => { setOpen(false); p.onward(); }} showCard={card => { setOpen(false); p.showCard(card); }} fix={kind => { setOpen(false); p.fix(kind); }} {...(p.reopenDone ? { reopenDone: () => { setOpen(false); p.reopenDone!(); } } : {})}
    {...(p.help ? { help: { ...p.help, run: () => { setOpen(false); p.help!.run(); } } } : {})} />;
  const head = <header className="guide-head"><h2><Icon name="compass" size={17} />引导</h2><div className="guide-head-tools"><LookupMenu entries={[AGENT_ENTRY, ...lookupEntries(p.service, p.level.levelId)]} replayOpening={() => { setOpen(false); p.replayOpening(); }} /><button type="button" className="icon-button" aria-label="收起引导" title="收起引导" onClick={() => hide(true)}><Icon name="expandPanel" size={15} /></button></div></header>;
  // 缩成顶条时，这一步要点的按钮也放上来，不用先展开再找。
  const actions = [
    trouble && fixable && <button key="fix" type="button" className="primary" onClick={() => p.fix(fixable)}>{fixLabel(trouble)}</button>,
    done && <button key="onward" type="button" className="primary" onClick={p.onward}>{onwardLabel(p.level, view.number, p.nextLevel)}</button>,
    !done && <StepButtons key="step" step={step!} swapped={view.steps[view.at]!.swapped} act={p.act} showCard={p.showCard} help={p.help} />,
  ];
  // 读屏软件只听当前这一步，别的不念。
  const announce = <p className="guide-announce" role="status">{small}。{line}</p>;
  if (hidden) return <>{announce}{panelOpen ? <div className="guide-rail" data-hidden="true">{p.panel}</div> : <button type="button" className="guide-tab" title="展开引导" aria-label={`展开引导，${name}`} onClick={() => hide(false)}>引导 {position}{missed && <i className="guide-dot" />}</button>}</>;
  if (!panelOpen) return <aside ref={rail} className="guide-rail" aria-label="引导">{announce}<div className="guide-card">
    {head}
    <div className="guide-staff"><EmployeeCard full vacant model={p.model} reaction={p.reaction} /></div>
    {body}
  </div></aside>;
  const speaks = p.running || trouble !== null || (!p.ownLetter && (done || view.steps.some(item => item.step.id === 'run' && item.done)));
  // 按钮以外的地方点哪里都能展开。真正的按钮是第一行，键盘和读屏软件用它。
  return <aside ref={rail} className="guide-rail" aria-label="引导和详情" data-panel-open="true">{announce}
    <div className="guide-strip" data-tone={trouble ? 'bad' : done ? 'done' : 'step'} onClick={event => { if (!(event.target instanceof Element && event.target.closest('button:not(.guide-strip-toggle)'))) setOpen(value => !value); }}>
      <button ref={stripButton} type="button" className="guide-strip-toggle" aria-expanded={open} {...(open ? { 'aria-controls': overlay } : {})} title={open ? '收起引导' : '展开引导'}>
        <EmployeeFace vacant reaction={p.reaction} /><span className="guide-strip-words"><small>{small}</small><strong>{line}</strong>{speaks && <EmployeeSays vacant reaction={p.reaction} />}</span><Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
      </button>
      {!open && <>{hint && <p className="guide-strip-hint">{hint}</p>}<div className="guide-step-actions">{actions}</div></>}
    </div>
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
  useEffect(() => { scroller.current?.scrollTo?.({ top: 0 }); }, [view.number, view.section?.number, done, trouble?.kind]);
  useEffect(() => { current.current?.scrollIntoView?.({ block: 'nearest' }); }, [view.at]);
  if (p.ownLetter) return <div className="guide-body">
    {trouble && <TroubleCard trouble={trouble} fixable={canFix(p)} fix={p.fix} />}
    <section className="guide-finished"><strong>自己写的信</strong>
      <p>这次不核对，不影响成绩。想看模型收到了什么，双击 LLM Call，打开“本轮详情”。</p>
      {p.level.levelId === 'compose-messages' && <p>课堂客人的旧记录没有带上。请把寄信地点、次数和数量写全。</p>}
      <p>想回到原题，在“写自己的信”里点“换回客人的信”。</p>
      <div className="guide-finished-actions"><button type="button" className="primary" onClick={p.onward}>{onwardLabel(p.level, view.number, p.nextLevel)}</button></div>
    </section>
  </div>;
  return <div ref={scroller} className="guide-body">
    <ProblemList problems={view.problems} name={staff} />
    <ol className="guide-trail" aria-label="这一关的任务">{tasks.map((task, index) => {
      const number = index + 1, state = number < view.number || number === view.number && done ? 'done' : number === view.number ? 'now' : 'later';
      return <li key={task.title} data-state={state}>{number < view.number ? <button type="button" aria-pressed={past === number} title={`回头看“${task.title}”`} onClick={() => setPast(past === number ? null : number)}>{task.intro ? label(number) : `${label(number)} ${task.title}`}</button> : <span {...(number === view.number ? { 'aria-current': 'step' as const } : {})}>{task.intro ? label(number) : `${label(number)} ${task.title}`}</span>}</li>;
    })}</ol>
    {looking ? <PastTask level={p.level} number={past!} back={() => setPast(null)} /> : <>
      <TaskTitle key={view.number} levelId={p.level.levelId} number={view.number} intro={Boolean(tasks[0]?.intro)} title={view.task.title} />
      {done && <Finished task={view.task} name={taskName(p.level, view.number)} label={onwardLabel(p.level, view.number, p.nextLevel)} onward={p.onward} last={!tasks[view.number]} reopen={p.reopenDone} />}
      {trouble && <TroubleCard trouble={trouble} fixable={canFix(p)} fix={p.fix} />}
      {view.letter && <Letter letter={view.letter} />}
      {view.section && <p className="guide-part"><span>第 {view.section.number} / {view.section.count} 段</span> {view.section.title}</p>}
      <Teach text={view.teach} />
      <Figure parts={view.figure} />
      <ol className="guide-steps">{view.steps.map(({ step, done: ticked, note, swapped }, index) => {
        if (view.section && (index < view.section.start || index >= view.section.end)) return null;
        const now = index === view.at, hint = demo?.active && step.demoHint || step.hint;
        return <li key={step.id} ref={now ? current : null} data-state={ticked ? 'done' : now ? 'now' : 'later'} {...(now ? { 'aria-current': 'step' as const } : {})}>
          <i aria-hidden="true">{ticked ? <Icon name="check" size={12} /> : index + 1 - (view.section?.start ?? 0)}</i>
          <div>{now && step.lead && <p className="guide-step-lead">{named(step.lead)}</p>}<strong>{named(demo?.active && step.demoText || step.text)}</strong>{ticked && <span className="guide-ticked">（做到了）</span>}
            {note && <StepNote note={note} />}
            {now && <>{hint && <p>{named(hint)}</p>}
              {step.parts && !demo?.active && <ol className="guide-parts">{step.parts.map(part => <li key={part}>{part}</li>)}</ol>}
              {step.more && !demo?.active && <details><summary>{step.more[0]}</summary><p>{step.more[1]}</p>{demo && !demo.active && <p><DemoLink to={demo.enter(p.level.levelId)}>去演示</DemoLink></p>}</details>}
              <div className="guide-step-actions"><StepButtons step={step} swapped={swapped} act={p.act} showCard={p.showCard} help={p.help} /></div>
            </>}
          </div>
        </li>;
      })}</ol>
    </>}
  </div>;
}

/** 从运行记录里摘出来的一段。引导里写在那一步下面，完成弹窗里也放一份：点一下就走以后，不展开引导也看得到。 */
export function StepNote({ note }: { note: GuideNote }) {
  return <div className="guide-note">{note.quote && <blockquote>{note.quote}</blockquote>}{note.rows && <dl>{note.rows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.text}</dd></div>)}</dl>}{note.lines.map(line => <p key={line}>{line}</p>)}</div>;
}
/** 这一步的按钮。引导里和缩成的顶条上是同一排。信换好了，“换下一封”的地方写“已换好”。 */
function StepButtons({ step, swapped, act, showCard, help }: { step: GuideStep; swapped?: boolean | undefined; act(action: GuideAction): void; showCard(card: GuideCard): void; help: StepHelp | null | undefined }) {
  return <>{swapped && <span className="guide-swapped"><Icon name="check" size={13} />已换好</span>}
    {step.action && <button type="button" className="primary" onClick={() => act(step.action!.does)}>{step.action.label}</button>}
    {step.skip && <button type="button" className="guide-link" onClick={() => act(step.skip!.does)}>{step.skip.label}</button>}
    {step.card && <button type="button" className="guide-link" onClick={() => showCard(step.card!)}>{cardTitle(step.card)}</button>}
    {help && <button type="button" className="guide-help" disabled={help.busy} onClick={help.run}><Icon name="spark" size={15} />帮我做这一步</button>}</>;
}
const fixLabel = (trouble: Trouble): string => trouble.fix === 'connection' ? '打开 LLM Call 的设置' : trouble.fix === 'component' ? `打开“${trouble.where ?? '出问题的组件'}”的本轮详情` : trouble.fix === 'limits' ? '打开运行设置' : '再核对一次';
/** 卡住了时放哪个按钮。要打开的设置已经开着，就不放。 */
const canFix = ({ trouble, settingsOpen }: GuideRailProps): Trouble['fix'] => trouble?.fix === 'connection' && settingsOpen ? undefined : trouble?.fix;
function Letter({ letter }: { letter: NonNullable<GuideTask['letter']> }) {
  return <blockquote className="guide-letter"><GuestLetterText text={letter.text} format={letter.format} /><footer><span className="guide-letter-tag">来信 · 会交给模型</span><span>—— {letter.from}</span></footer></blockquote>;
}
/** 先讲的一段。写的时候按意思分了小段（\n），这里一段一个 p，段和段之间空开。 */
function Teach({ text }: { text: string }) {
  return <div className="guide-teach">{text.split('\n').map(part => <p key={part}>{part}</p>)}</div>;
}
function Figure({ parts }: { parts: GuideView['figure'] }) {
  return parts.length ? <div className="guide-figure" aria-hidden="true">{parts.map((part, index) => <Fragment key={index}>{'box' in part ? <span data-on={part.on}>{part.box}</span> : <i data-on={part.on}>{part.arrow}</i>}</Fragment>)}</div> : null;
}
function TroubleCard({ trouble, fixable, fix }: { trouble: Trouble; fixable: Trouble['fix']; fix: GuideRailProps['fix'] }) {
  return <section className="guide-trouble" role="alert"><strong>{trouble.title}</strong><p>{trouble.text}</p>
    {trouble.steps.length > 0 && <ol>{trouble.steps.map(step => <li key={step}>{step}</li>)}</ol>}
    {fixable && <button type="button" onClick={() => fix(fixable)}>{fixLabel(trouble)}</button>}</section>;
}
// 邮戳、回信和对照在屏幕中间的完成页里（访谈记录意见 6）。这里只留要做的：下一步的按钮，和再打开完成页。
function Finished({ task, name, label, onward, last, reopen }: { task: GuideTask; name: string; label: string; onward(): void; last: boolean; reopen?: (() => void) | undefined }) {
  // “写自己的信”只在正式模式说：演示里只有预设的回复。
  const demo = useDemo();
  return <section className="guide-finished"><strong>{last ? '这一关通关了' : `${name} 完成`}</strong>{task.learned && <p><b>学到了：</b>{task.learned}</p>}
    <div className="guide-finished-actions"><button type="button" className="primary" onClick={onward}>{label}</button>
      {reopen && <button type="button" className="guide-link" onClick={reopen}>再看一遍完成页</button>}</div>
    {last && !demo?.active && <p className="guide-free">还想聊两句？双击“本轮用户消息”，写一封自己的信，随便试，不影响成绩。</p>}</section>;
}
function PastTask({ level, number, back }: { level: GuidedLevel; number: number; back(): void }) {
  const task = level.tasks[number - 1]!;
  return <><TaskTitle key={number} levelId={level.levelId} number={number} intro={Boolean(level.tasks[0]?.intro)} title={task.title} />{task.letter && <Letter letter={task.letter} />}<Teach text={task.teach} />{task.learned && <p className="guide-teach"><b>学到了：</b>{task.learned}</p>}<button type="button" onClick={back}>回到现在的任务</button></>;
}
