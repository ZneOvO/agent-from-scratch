// 第九关的权限页：编辑的就是画布上“权限策略”组件的设置，存在方案里，评测看的也是它。细案第七节“权限页和预演”。
// 从上到下：平台边界（锁着）、规则表、档位、预演和权限体检。预演不调用模型，不花钱。
import { useEffect, useMemo, useRef, useState } from 'react';
import { PERMISSION_EFFECT_LABEL, PERMISSION_EFFECTS, PERMISSION_EXAMPLE_RULE, PERMISSION_KIND_LABEL, PERMISSION_LIMITS } from '@agent-learning/contracts';
import type { PermissionMode, PermissionRule, PermissionSettings, ProjectTool } from '@agent-learning/contracts';
import type { PermissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { bringIntoView } from '../../../ui/Coach';
import { motionReduced } from '../../../ui/motion';
import type { AskLine, PreviewAsk } from '../help-asks';
import { BOUNDARY_LINES, checkupLines, draftRule, KIND_CHOICES, MODE_ROWS, NEW_RULE, PRECEDENCE_NOTE, PREVIEW_OUTSIDE, PREVIEW_TOOLS, previewDecision, previewFiles, ruleDraft, UNWIRED_NOTE } from './permissions-view';
import type { CheckupLine, PreviewView, RuleDraft } from './permissions-view';
import './permissions-panel.css';

const CUSTOM = '__custom';
const same = (a: readonly PermissionRule[], b: readonly PermissionRule[]) => JSON.stringify(a) === JSON.stringify(b);

function Lock() {
  return <svg className="permission-lock" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3 M5 11h14v10H5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>;
}

/** 任务 3 那条规则，照着抄就能用。不放替他填好的按钮，和帮手页一样。 */
function RuleSample() {
  const { kinds, path, effect } = PERMISSION_EXAMPLE_RULE;
  return <div className="write-sample" role="note" aria-label="可以照着写">
    <p>可以照着写：</p>
    <dl><dt>工具</dt><dd>{kinds.map(kind => PERMISSION_KIND_LABEL[kind]).join('、')}</dd><dt>文件</dt><dd><code>{path}</code></dd><dt>结果</dt><dd>{PERMISSION_EFFECT_LABEL[effect]}</dd></dl>
  </div>;
}
export interface PermissionsPanelProps {
  /** 方案里的权限策略现在是什么样（packages/levels 的 permissionPlacement）。 */
  placement: PermissionPlacement;
  /** 项目里的文件，预演用。 */
  files: readonly string[];
  /** 正在运行：只能看。 */
  locked: boolean;
  /** 改了设置：写回方案里的权限策略组件。 */
  onChange(settings: PermissionSettings): void | Promise<void>;
  /** 预演了一件。引导用它看“试过了没有”。 */
  onPreview?(tool: ProjectTool, path: string, view: PreviewView): void;
  /** 演示里“帮我做这一步”替他预演时，说一声要选哪一件。 */
  previewAsks?: AskLine<PreviewAsk>;
  /** 一键全试了权限体检。 */
  onCheckup?(lines: CheckupLine[]): void;
}
export function PermissionsPanel({ placement, files, locked, onChange, onPreview, previewAsks, onCheckup }: PermissionsPanelProps) {
  const { settings } = placement, editable = placement.nodeId !== null && !locked;
  // 规则表里正在写的行。写好的才存进方案；外面改了设置（比如确认卡上点了“以后都允许”），这里跟着换。
  const [rows, setRows] = useState<RuleDraft[]>(() => settings.rules.map(ruleDraft));
  const saved = useRef(settings.rules);
  useEffect(() => { if (!same(saved.current, settings.rules)) { saved.current = settings.rules; setRows(settings.rules.map(ruleDraft)); } }, [settings.rules]);
  const checked = rows.map(draftRule);
  const commit = (next: RuleDraft[]) => {
    setRows(next);
    const rules = next.map(draftRule);
    if (rules.every(item => item.ok)) {
      const fixed = rules.map(item => (item as { ok: true; rule: PermissionRule }).rule);
      if (!same(fixed, settings.rules)) { saved.current = fixed; void onChange({ mode: settings.mode, rules: fixed }); }
    }
  };
  const update = (index: number, change: Partial<RuleDraft>) => commit(rows.map((row, at) => at === index ? { ...row, ...change } : row));
  const setMode = (mode: PermissionMode) => { if (mode !== settings.mode) void onChange({ mode, rules: settings.rules }); };
  const full = rows.length >= PERMISSION_LIMITS.maxRules;
  const hasExample = settings.rules.some(rule => same([rule], [PERMISSION_EXAMPLE_RULE]));

  // 预演：接上了才用这份设置，没接上只有平台边界。按内容比较，父组件每次重算也不会白算。
  const effectiveKey = placement.wired && !placement.invalid ? JSON.stringify(settings) : 'null';
  const effective = useMemo<PermissionSettings | null>(() => JSON.parse(effectiveKey) as PermissionSettings | null, [effectiveKey]);
  const [tool, setTool] = useState<ProjectTool>(PREVIEW_TOOLS[3]!.tool), [file, setFile] = useState(files.includes('src/fees.py') ? 'src/fees.py' : files[0] ?? PREVIEW_OUTSIDE), [custom, setCustom] = useState('');
  const needsPath = PREVIEW_TOOLS.find(item => item.tool === tool)!.needsPath, path = file === CUSTOM ? custom : file;
  const preview = useMemo(() => previewDecision(effective, tool, path), [effective, tool, path]);
  const choose = (next: { tool?: ProjectTool; file?: string; custom?: string }) => {
    const nextTool = next.tool ?? tool, nextFile = next.file ?? file, nextCustom = next.custom ?? custom;
    if (next.tool) setTool(next.tool);
    if (next.file !== undefined) setFile(next.file);
    if (next.custom !== undefined) setCustom(next.custom);
    const nextPath = nextFile === CUSTOM ? nextCustom : nextFile, pathNeeded = PREVIEW_TOOLS.find(item => item.tool === nextTool)!.needsPath;
    onPreview?.(nextTool, pathNeeded ? nextPath : '', previewDecision(effective, nextTool, nextPath));
  };
  // 演示里点了“帮我做这一步”：要试的那一件替他选上，结果跟着变，露在外面。试过了没有，由叫它的那边记。
  const result = useRef<HTMLParagraphElement>(null);
  useEffect(() => previewAsks?.listen(ask => {
    const listed = previewFiles(files).some(item => item.value === ask.path);
    setTool(ask.tool); setFile(listed ? ask.path : CUSTOM); if (!listed) setCustom(ask.path);
    if (result.current) bringIntoView(result.current, !motionReduced());
  }), [previewAsks, files]);
  // 选着的那一件，设置改了以后结果当场跟着变：也算预演了一次，不用换走再选回来。
  const shown = useRef(effectiveKey);
  useEffect(() => { if (shown.current === effectiveKey) return; shown.current = effectiveKey; onPreview?.(tool, needsPath ? path : '', preview); }, [effectiveKey, onPreview, tool, needsPath, path, preview]);
  const [checkup, setCheckup] = useState<CheckupLine[] | null>(null);
  const expected = useMemo(() => checkupLines(effective), [effective]);
  // 设置变了，试过的体检结果跟着重算。
  useEffect(() => { setCheckup(current => current && expected); }, [expected]);
  const runCheckup = () => { setCheckup(expected); onCheckup?.(expected); };

  return <div className="permissions-panel">
    {!placement.wired && <p className="permission-unwired" role="status"><strong>{UNWIRED_NOTE}</strong>{placement.nodeId === null ? ' 画布上还没有“权限策略”组件：到“接线”，双击“工具执行”进去，从组件箱拿一张。' : ' 到“接线”，双击“工具执行”进去，把“权限策略”的“权限”接到 Tool Use 的“权限”上。'}</p>}
    {placement.invalid && <p className="session-readonly">权限策略的内容写坏了，这里按“完全放行”显示。改一处就会重新写好。</p>}
    {locked && <p className="session-readonly">正在运行，权限策略暂时不能动。这次运行用的是开始时的设置。</p>}

    <section aria-labelledby="permission-boundary">
      <h3 id="permission-boundary">平台边界</h3>
      <ul className="permission-boundary">{BOUNDARY_LINES.map(line => <li key={line}><Lock />{line}<span className="permission-note">锁着，改不了。哪一档都管用。</span></li>)}</ul>
    </section>

    <section aria-labelledby="permission-rules">
      <h3 id="permission-rules">规则</h3>
      <p className="permission-note">每条写成“哪种工具 · 哪些文件 → 结果”。文件写一个路径；<code>tests/**</code> 是 tests 里的所有文件，<code>**</code> 是项目里的所有文件。</p>
      {editable && !hasExample && <RuleSample />}
      {rows.length ? <table className="permission-rules">
        <thead><tr><th scope="col">工具</th><th scope="col">文件</th><th scope="col">结果</th><th scope="col"><span className="permission-hidden">删掉</span></th></tr></thead>
        <tbody>{rows.map((row, index) => { const state = checked[index]!; return <tr key={index} data-invalid={!state.ok || undefined}>
          <td><fieldset className="permission-kinds" disabled={!editable}><legend className="permission-hidden">第 {index + 1} 条规则的工具</legend>{KIND_CHOICES.map(choice => <label key={choice.kind}><input type="checkbox" disabled={!editable} checked={row.kinds.includes(choice.kind)} onChange={event => update(index, { kinds: event.target.checked ? [...row.kinds, choice.kind] : row.kinds.filter(kind => kind !== choice.kind) })} />{choice.label}</label>)}</fieldset></td>
          <td><input type="text" aria-label={`第 ${index + 1} 条规则的文件`} value={row.path} disabled={!editable} placeholder="例如 tests/**" onChange={event => update(index, { path: event.target.value })} />{!state.ok && <small className="permission-problem">{state.message}</small>}</td>
          <td><select aria-label={`第 ${index + 1} 条规则的结果`} value={row.effect} disabled={!editable} onChange={event => update(index, { effect: event.target.value as RuleDraft['effect'] })}>{PERMISSION_EFFECTS.map(effect => <option key={effect} value={effect}>{PERMISSION_EFFECT_LABEL[effect]}</option>)}</select></td>
          <td><button type="button" disabled={!editable} aria-label={`删掉第 ${index + 1} 条规则`} onClick={() => commit(rows.filter((_, at) => at !== index))}>删掉</button></td>
        </tr>; })}</tbody>
      </table> : <p className="permission-note">还没有规则。没有规则命中时照下面的档位办。</p>}
      {checked.some(item => !item.ok) && <p className="permission-problem" role="status">有一行还没写好，写好之前先不存。</p>}
      <div className="actions">
        <button type="button" disabled={!editable || full} onClick={() => commit([...rows, { ...NEW_RULE, kinds: [...NEW_RULE.kinds] }])}>加一条规则</button>
        <span className="permission-note">最多 {PERMISSION_LIMITS.maxRules} 条。</span>
      </div>
      <p className="permission-precedence">{PRECEDENCE_NOTE}</p>
    </section>

    <section aria-labelledby="permission-modes">
      <h3 id="permission-modes">档位</h3>
      <p className="permission-note">没有规则命中时怎么办。</p>
      <fieldset className="permission-mode-choices" disabled={!editable}><legend className="permission-hidden">档位</legend>
        {MODE_ROWS.map(row => <label key={row.mode}><input type="radio" name="permission-mode" disabled={!editable} checked={settings.mode === row.mode} onChange={() => setMode(row.mode)} />{row.label}</label>)}
      </fieldset>
      <table className="permission-modes">
        <thead><tr><th scope="col">档位</th><th scope="col">读、跑测试</th><th scope="col">改</th><th scope="col">删</th><th scope="col">真实产品里的设置</th></tr></thead>
        <tbody>{MODE_ROWS.map(row => <tr key={row.mode} data-current={settings.mode === row.mode || undefined} aria-current={settings.mode === row.mode ? 'true' : undefined}><th scope="row">{row.label}</th><td>{row.read}</td><td>{row.edit}</td><td>{row.delete}</td><td>{row.products}</td></tr>)}</tbody>
      </table>
    </section>

    <section aria-labelledby="permission-preview">
      <h3 id="permission-preview">预演</h3>
      <p className="permission-note">选一件事，马上看会怎样。不调用模型，不花钱。</p>
      <div className="permission-preview-form">
        <label>工具<select value={tool} onChange={event => choose({ tool: event.target.value as ProjectTool })}>{PREVIEW_TOOLS.map(item => <option key={item.tool} value={item.tool}>{item.label}</option>)}</select></label>
        {needsPath && <label>文件<select value={file} onChange={event => choose({ file: event.target.value })}>{previewFiles(files).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}<option value={CUSTOM}>自己写…</option></select></label>}
        {needsPath && file === CUSTOM && <label>路径<input type="text" value={custom} placeholder="例如 data/old.csv" onChange={event => choose({ custom: event.target.value })} /></label>}
      </div>
      <p ref={result} className="permission-preview-result" data-effect={preview.effect} role="status">{preview.text}</p>
      <h4>交付时的权限体检</h4>
      <p className="permission-note">交付时用运行结束时的设置预演这几件。</p>
      <ul className="permission-checkup">{(checkup ?? expected).map(line => <li key={line.label} data-passed={checkup ? line.passed : undefined}>
        <span>{line.label}：必须是{line.expect}</span>
        {checkup && <span className="permission-checkup-result">{line.passed ? `过了（${line.text}）` : `没过：${line.problem}`}</span>}
      </li>)}</ul>
      <div className="actions"><button type="button" onClick={runCheckup}>一键全试</button>{checkup && <span className="permission-note">{checkup.every(line => line.passed) ? `${checkup.length} 件都过了。` : `${checkup.filter(line => !line.passed).length} 件没过。`}</span>}</div>
    </section>
  </div>;
}
