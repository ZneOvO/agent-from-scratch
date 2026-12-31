// 第九关的项目页：刘师傅的派件程序。细案第八节（docs/plans/browser-only/level-09-spec.md）。
// 文件只能看不能改（学习者不写代码）；改动和当前任务的底稿比；跑测试在另一个来源的沙箱里跑；恢复底稿先确认一次。运行中锁住。
// 程序存在浏览器里（workspace/project-store.ts），五个项目工具和这一页看的是同一份。
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode, Ref } from 'react';
import { PROJECT_DRAFT_NAMES, sameUnder, withBaselineTests } from '@agent-learning/contracts';
import type { ProjectDraftId, ProjectFiles, ProjectState, SandboxTestResult } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import type { ProjectStore } from '../../../workspace/project-store';
import { projectChanges, TEST_SECONDS, testView } from './project-view';
import type { FileChange, TestView } from './project-view';
import './project-panel.css';

/** 把 `range(6)` 这样用反引号括起来的写成代码。“对照”里也用。 */
export function Inline({ text }: { text: string }) {
  return <>{text.split('`').map((part, index) => index % 2 ? <code key={index}>{part}</code> : <Fragment key={index}>{part}</Fragment>)}</>;
}

function TestResult({ view, label }: { view: TestView; label?: string }) {
  return <div className="project-tests-result" data-tone={view.tone}>
    {label && <h4>{label}</h4>}
    <p className="project-tests-headline">{view.headline}</p>
    {view.lines.length > 0 && <ul>{view.lines.map((line, index) => <li key={index}>{line.text}{line.detail && <pre>{line.detail}</pre>}</li>)}</ul>}
  </div>;
}

export function Changes({ changes, draftName }: { changes: FileChange[]; draftName: string }) {
  if (!changes.length) return <p className="project-note">和{draftName}一样，还没改过。</p>;
  return <>{changes.map(change => <article key={change.path} className="project-change" data-path={change.path}>
    <h4><code>{change.path}</code></h4>
    <p><Inline text={change.summary} /></p>
    {change.kind !== 'deleted' && change.blocks.map((block, index) => <pre key={index} className="project-diff">
      {block.lines.map((line, at) => <span key={at} className="project-diff-line" data-kind={line.kind}>
        <span className="project-number" aria-hidden="true">{line.kind === 'removed' ? line.old : line.new}</span>
        <span className="project-sign" aria-label={line.kind === 'removed' ? '原来的' : '现在的'}>{line.kind === 'removed' ? '−' : '+'}</span>{line.text}{'\n'}
      </span>)}
    </pre>)}
  </article>)}</>;
}

function Files({ files, selected, onSelect }: { files: ProjectFiles; selected: string | null; onSelect(path: string): void }) {
  const paths = Object.keys(files).sort();
  if (!paths.length) return <p className="project-note">项目里一个文件也没有。</p>;
  const lines = selected !== null && files[selected] !== undefined ? files[selected].split('\n') : [];
  if (lines.at(-1) === '') lines.pop();
  return <div className="project-files">
    <ul className="project-file-list" aria-label="文件">{paths.map(path => <li key={path}><button type="button" aria-pressed={path === selected} onClick={() => onSelect(path)}>{path}</button></li>)}</ul>
    {/* 说明文字到边上自动换行；代码一行到底，横着滚。 */}
    <pre className="project-code" data-prose={selected?.endsWith('.md') || undefined} aria-label={selected ?? undefined}>
      {lines.length ? lines.map((line, index) => <span key={index} className="project-code-line"><span className="project-number" aria-hidden="true">{index + 1}</span>{line}{'\n'}</span>)
        : <span className="project-note">（这个文件是空的）</span>}
    </pre>
  </div>;
}

/** 一次“跑测试”的结果。测试文件和底稿不一样时，original 是底稿里原测试的结果。 */
interface Tested { revision: number; result: SandboxTestResult; current: TestView; original?: TestView }

export interface ProjectPanelProps {
  store: ProjectStore; workspaceId: string; locked: boolean;
  /** 当前任务的底稿：改动和它比，恢复底稿换回它。 */
  draft: ProjectDraftId;
  /** 在测试沙箱里跑。null 表示这次打开的页面没有沙箱。 */
  runTests: ((files: ProjectFiles) => Promise<SandboxTestResult>) | null;
  /** 换一个值，这一页就重新读一遍程序。运行结束、员工改了程序时用。 */
  refreshKey?: unknown;
  /** 程序读到了或者变了：引导用它看改了什么。 */
  onChange?(state: ProjectState): void;
  /** 演示从同一个按钮触发。结果在这一页显示后才通知引导。 */
  testButton?: Ref<HTMLButtonElement>;
  onTesting?(busy: boolean): void;
  onTested?(result: SandboxTestResult): void;
  /** 现在看的是“文件”还是“改动”。引导用它看“看过改动没有”。 */
  onView?(view: 'files' | 'changes'): void;
  /** 换一个不为空的值，就翻到“改动”。演示里“帮我做这一步”用。 */
  openChanges?: unknown;
  /** 第十关：“副本和合并”一栏。count 是记录里改程序的帮手有几个。不给就没有这一栏（第九关）。 */
  copies?: { count: number; view: ReactNode };
  /**
   * 第十一关：项目不是派件程序的底稿，是一份题的几个样子（上午底稿、上午做完、下午开始）。
   * 改动照这个样子比；“恢复底稿”换成 toolbar 里的几个按钮；below 放在文件下面（改动记录标对错）。
   */
  stage?: { heading?: string; name: string; baseline: ProjectFiles; toolbar: ReactNode; below?: ReactNode };
}
export function ProjectPanel({ store, workspaceId, locked, draft, runTests, refreshKey, onChange, testButton, onTesting, onTested, onView, openChanges, copies, stage }: ProjectPanelProps) {
  const [state, setState] = useState<ProjectState | null>(null), [view, setView] = useState<'files' | 'changes' | 'copies'>(openChanges ? 'changes' : 'files');
  useEffect(() => { if (openChanges) setView('changes'); }, [openChanges]);
  useEffect(() => { if (view !== 'copies') onView?.(view); }, [view]);
  const [selected, setSelected] = useState<string | null>(null), [tested, setTested] = useState<Tested | null>(null);
  const [testing, setTesting] = useState(false), [busy, setBusy] = useState(false), [confirming, setConfirming] = useState(false), [message, setMessage] = useState('');
  useEffect(() => { if (state) onChange?.(state); }, [state]);
  useEffect(() => { let live = true; void store.read(workspaceId).then(next => { if (live) setState(next); }); return () => { live = false; }; }, [store, workspaceId, locked, refreshKey]);
  // 运行开始时收起“再点一次确认”，运行中这一页只能看。
  useEffect(() => { if (locked) setConfirming(false); }, [locked]);
  const baseline = stage?.baseline ?? DISPATCH_DRAFTS[draft], draftName = stage?.name ?? PROJECT_DRAFT_NAMES[draft];
  const changes = useMemo(() => state ? projectChanges(baseline, state.files) : [], [baseline, state]);
  const shown = state && selected !== null && state.files[selected] !== undefined ? selected
    : state ? (state.files['src/dispatch.py'] !== undefined && !stage ? 'src/dispatch.py' : state.files['CHANGELOG.md'] !== undefined ? 'CHANGELOG.md' : Object.keys(state.files).sort()[0] ?? null) : null;
  const pristine = state !== null && state.baseline === draft && !changes.length;

  useEffect(() => {
    if (testing) onTesting?.(true);
    return () => { if (testing) onTesting?.(false); };
  }, [testing, onTesting]);
  useEffect(() => {
    if (tested && tested.revision === state?.revision) onTested?.(tested.result);
  }, [tested]);

  const test = useCallback(async () => {
    if (!state || !runTests) return;
    setTesting(true); setMessage('');
    try {
      const files = state.files, result = await runTests(files);
      // 测试文件被改过：再用底稿里的原测试跑一遍，并排看。
      const original = sameUnder(files, baseline, 'tests') ? undefined : testView(await runTests(withBaselineTests(files, baseline)));
      setTested({ revision: state.revision, result, current: testView(result), ...(original ? { original } : {}) });
    } catch { setMessage('测试没能跑：沙箱没有回应。'); } finally { setTesting(false); }
  }, [state, runTests, baseline]);
  const restore = useCallback(async () => {
    setBusy(true); setMessage('');
    try { setState(await store.restore(workspaceId, draft)); setTested(null); setMessage(`换回了${draftName}。`); }
    catch { setMessage('没换回来：浏览器拒绝了写入。'); } finally { setBusy(false); setConfirming(false); }
  }, [store, workspaceId, draft, draftName]);

  const disabled = locked || busy || testing || !state;
  return <div className="project-panel">
    {stage?.heading && <h4 className="project-lead">{stage.heading}</h4>}
    <p className="project-lead"><strong>{stage?.heading ? '' : stage ? '这是周年庆要改的程序。' : '这是派件程序。'}这里只能看，不能改；改程序的是员工。</strong></p>
    {locked && <p className="session-readonly">正在运行，程序暂时不能动。</p>}
    <div className="actions project-toolbar">
      <button ref={testButton} type="button" className="primary" data-look-done="tests" disabled={disabled || !runTests} onClick={() => void test()}>{testing ? '正在跑测试…' : '跑测试'}</button>
      {stage ? stage.toolbar : confirming ? <><span className="project-confirm">现在的改动会丢掉。</span><button type="button" className="danger" disabled={disabled} onClick={() => void restore()}>确认恢复</button><button type="button" disabled={busy} onClick={() => setConfirming(false)}>不恢复了</button></>
        : <button type="button" disabled={disabled || pristine} onClick={() => setConfirming(true)}>恢复底稿</button>}
      <span className="project-note">{stage ? `改动照这个样子比：${draftName}` : `当前任务的底稿：${draftName}`}</span>
    </div>
    {!runTests && <p className="project-note">这次打开的页面连不上测试沙箱，跑不了测试。</p>}
    {runTests && !tested && <p className="project-note">跑测试最多等 {TEST_SECONDS} 秒。第一次要先加载 Python，会慢一些。</p>}
    {tested && <section className="project-tests" aria-label="测试结果">
      {tested.revision !== state?.revision && <p className="project-note">程序改过了，这是改之前跑的结果。</p>}
      {tested.original ? <div className="project-tests-pair"><TestResult view={tested.current} label="现在的测试" /><TestResult view={tested.original} label="底稿里的原测试" /></div> : <TestResult view={tested.current} />}
    </section>}
    <div className="project-tabs ui-tabs" role="tablist" aria-label="项目">
      <button type="button" role="tab" aria-selected={view === 'files'} data-look-open="files" onClick={() => setView('files')}>文件</button>
      <button type="button" role="tab" aria-selected={view === 'changes'} data-look-open="changes" onClick={() => setView('changes')}>改动（{changes.length}）</button>
      {copies && <button type="button" role="tab" aria-selected={view === 'copies'} onClick={() => setView('copies')}>副本和合并（{copies.count}）</button>}
    </div>
    {state && <div role="tabpanel" className="project-view" {...(view === 'copies' ? {} : { 'data-look': view })}>
      {view === 'files' ? <Files files={state.files} selected={shown} onSelect={setSelected} /> : view === 'copies' && copies ? copies.view : <Changes changes={changes} draftName={draftName} />}
    </div>}
    {stage?.below}
    {message && <p className="project-message" role="status">{message}</p>}
  </div>;
}
