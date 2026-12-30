// 第十关的帮手页：编辑帮手卡和“同时几个”。它们跟着画布上的 Tool Use 存在方案里，评测看的也是它。细案第八节“帮手页”。
// 左边帮手卡列表和“同时几个”，右边编辑一张卡；下面是三列的预演和“看帮手怎么干活”。预演不调用模型，不花钱。
// “同时几个”和卡都要点“保存”才写进方案，按钮钉在最底下，一次全存。加进来写好的卡、删掉一张是当场算数的。
// 第一张卡学习者自己写，旁边有能照着抄的；后面几张点一下加进来（later-levels-spec.md 第十关，访谈第 60 条）。
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { PERMISSION_EFFECT_LABEL, PERMISSION_EFFECTS, PERMISSION_LIMITS, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { HelperCard, PermissionEffect, PermissionSettings, ProjectTool, Roster } from '@agent-learning/contracts';
import type { RosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import { looserThanHer } from '../../../../../../packages/levels/src/roster-settings';
import { bringIntoView } from '../../../ui/Coach';
import { motionReduced } from '../../../ui/motion';
import type { AskLine, PreviewAsk } from '../help-asks';
import { draftRule, KIND_CHOICES, MODE_ROWS, NEW_RULE, PRECEDENCE_NOTE, PREVIEW_OUTSIDE, PREVIEW_TOOLS, previewFiles } from '../level-09/permissions-view';
import type { RuleDraft } from '../level-09/permissions-view';
import { cardUnsaved, helpersUnsaved, NO_EDITS, savedRoster, shownCard, shownConcurrency, shownDraft, withCardEdit, withConcurrencyEdit, withoutCard } from './helper-edits';
import type { HelperEdits } from './helper-edits';
import { callsText, HELPER_LOOP, keyOptions, LOOSER_NOTE, STACK_NOTE, stackedPreview, UNPLACED_NOTE, UNSAVED_NOTE, withExamples } from './helpers-view';
import type { HelperDraft } from './helpers-view';
import '../level-09/permissions-panel.css';
import { toolLabel } from './helper-runs';
import './helpers.css';

export interface HelpersPanelProps {
  /** 方案里的帮手卡现在是什么样（packages/levels 的 rosterPlacement）。 */
  placement: RosterPlacement;
  /** 她的权限：权限策略接上了就是它，没接上是 null（只有平台边界）。 */
  her: PermissionSettings | null;
  /** 项目里的文件，预演用。 */
  files: readonly string[];
  /** 这个任务点一下就能加进来的卡。 */
  examples: readonly HelperCard[];
  /** 要学习者自己写的那一张：还没有它时，编辑区旁边放一份能照着抄的。 */
  sample?: HelperCard;
  /** 正在运行：只能看。 */
  locked: boolean;
  /** 改了、还没保存的。工作区拿着：换一页再回来还在，没保存也不会拿去跑。 */
  edits: HelperEdits;
  onEdit(edits: HelperEdits): void;
  /** 点了“保存”，或者加了、删了一张卡：写回方案。 */
  onChange(roster: Roster): void | Promise<void>;
  /** 预演显示了一件：哪个帮手、哪样工具、哪个文件，最后怎样。引导拿它判断“预演过，结果是拒绝”。 */
  onPreview?(shown: PreviewShown): void;
  /** 演示里“帮我做这一步”替他预演时，说一声要选哪一件。 */
  previewAsks?: AskLine<PreviewAsk>;
  /** 第十一关：预演上多一个“没人在旁边”开关。 */
  unattendedSwitch?: boolean;
  /** 第十一关：预演下面再放的一块（“没人在旁边那组”）。 */
  below?: ReactNode;
}
/** 工牌字多，照着打费劲：给一个“复制”，和前几关气泡里的一样。只复制，不替他填。 */
function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => { void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => { /* 浏览器不让复制，还能自己照着打。 */ }); };
  return <button type="button" onClick={copy}>{copied ? '已复制' : '复制'}</button>;
}
/** 自己写的那一张：每一栏写什么都列出来，照着抄就能用。不放替他填好的按钮。 */
function CardSample({ card }: { card: HelperCard }) {
  return <div className="write-sample" role="note" aria-label="可以照着写">
    <p>可以照着写：</p>
    <dl>
      <dt>名字</dt><dd>{card.name}</dd>
      <dt>什么时候找它</dt><dd>{card.when}</dd>
      <dt>工牌</dt><dd>{card.badge}<CopyText text={card.badge} /></dd>
      <dt>能用的工具</dt><dd>{card.keys.map(toolLabel).join('、')}</dd>
      <dt>权限</dt><dd>{MODE_ROWS.find(row => row.mode === card.permissions.mode)!.label}</dd>
      <dt>最多叫它几次</dt><dd>{callsText(card.maxModelCalls)}</dd>
    </dl>
  </div>;
}
export interface PreviewShown { readonly card: HelperCard; readonly tool: ProjectTool; readonly path: string; readonly effect: PermissionEffect | 'none'; readonly unattended?: boolean }
export function HelpersPanel({ placement, her, files, examples, sample, locked, edits, onEdit, onChange, onPreview, previewAsks, unattendedSwitch, below }: HelpersPanelProps) {
  const { roster } = placement, editable = placement.nodeId !== null && !locked;
  const at = shownCard(roster, edits), draft = shownDraft(roster, edits, at), unsaved = helpersUnsaved(roster, edits), title = at === null ? '新的帮手卡' : `帮手卡「${at}」`;
  const [problems, setProblems] = useState<string[]>([]), [saved, setSaved] = useState(false);
  /** 看另一张、不改了：上次没存成的那几句也收掉。 */
  const turn = (next: HelperEdits) => { setProblems([]); setSaved(false); onEdit(next); };
  const change = (next: Partial<HelperDraft>) => { setSaved(false); onEdit(withCardEdit(roster, edits, at, next)); };
  const changeRule = (index: number, next: Partial<RuleDraft>) => change({ rules: draft.rules.map((row, i) => i === index ? { ...row, ...next } : row) });
  const save = () => {
    const result = savedRoster(roster, edits, placement.tools);
    // 存不了的是另一张，就翻到那一张。
    if (!result.ok) { setProblems(result.problems); if (result.at !== at) onEdit({ ...edits, at: result.at }); return; }
    turn({ at: result.at }); setSaved(true); void onChange(result.roster);
  };
  const remove = () => { turn(withoutCard(edits, at)); if (at !== null) void onChange({ ...roster, helpers: roster.helpers.filter(card => card.name !== at) }); };
  const absent = (card: HelperCard) => !roster.helpers.some(item => item.name === card.name), missing = examples.filter(card => absent(card) && card.name !== sample?.name);
  const add = () => { turn({ ...edits, at: missing[0]!.name }); void onChange(withExamples(roster, missing)); };
  const options = useMemo(() => keyOptions(placement.tools), [placement.tools.join('\n')]);
  const looser = looserThanHer(her, { mode: draft.mode, rules: [] });
  const ruleStates = draft.rules.map(draftRule);

  return <div className="helpers-page"><div className="helpers-scroll"><div className="permissions-panel helpers-panel">
    {placement.nodeId === null && <p className="permission-unwired" role="status"><strong>{UNPLACED_NOTE}</strong></p>}
    {placement.invalid && <p className="session-readonly">存着的帮手卡写坏了，这里按一张都没有显示。存一张卡就会重新写好。</p>}
    {locked && <p className="session-readonly">正在运行，帮手卡暂时不能动。这次运行用的是开始时的帮手卡。</p>}

    <div className="helpers-layout">
      <aside className="helpers-list" aria-label="帮手卡">
        <label className="helpers-concurrency">同时几个<select aria-label="同时几个" value={shownConcurrency(roster, edits)} disabled={!editable} onChange={event => { setSaved(false); onEdit(withConcurrencyEdit(roster, edits, Number(event.target.value))); }}>{Array.from({ length: SUBAGENT_LIMITS.maxConcurrency - SUBAGENT_LIMITS.minConcurrency + 1 }, (_, i) => i + SUBAGENT_LIMITS.minConcurrency).map(value => <option key={value} value={value}>{value} 个</option>)}</select></label>
        <p className="permission-note">一次回复里派了好几个，最多同时干几个，多的排队。</p>
        <ul>{roster.helpers.map(card => <li key={card.name}><button type="button" aria-pressed={at === card.name} onClick={() => turn({ ...edits, at: card.name })}>「{card.name}」<small>{card.when}</small>{cardUnsaved(roster, edits, card.name) && <small className="helpers-unsaved">没保存</small>}</button></li>)}
          {at !== null && cardUnsaved(roster, edits, null) && <li key=""><button type="button" aria-pressed={false} onClick={() => turn({ ...edits, at: null })}>新的帮手卡<small className="helpers-unsaved">没保存</small></button></li>}</ul>
        {!roster.helpers.length && <p className="permission-note">还没有帮手。</p>}
        <div className="actions">
          <button type="button" disabled={!editable || roster.helpers.length >= SUBAGENT_LIMITS.maxHelpers} onClick={() => turn({ ...edits, at: null })}>加一个帮手</button>
        </div>
        {missing.length > 0 && <div className="helpers-ready">
          <p>写好的卡：</p>
          <ul>{missing.map(card => <li key={card.name}><strong>「{card.name}」</strong><small>{card.when}</small></li>)}</ul>
          <button type="button" className="primary" disabled={!editable || roster.helpers.length >= SUBAGENT_LIMITS.maxHelpers} onClick={add}>{missing.length > 1 ? '都加进来' : '加进来'}</button>
        </div>}
        <p className="permission-note">最多 {SUBAGENT_LIMITS.maxHelpers} 个。</p>
      </aside>

      <section className="helpers-editor" aria-label={title}>
        <h3>{title}</h3>
        {at === null && sample && absent(sample) && <CardSample card={sample} />}
        <fieldset disabled={!editable}>
          <label className="field">名字<input type="text" aria-label="名字" value={draft.name} placeholder="例如 读书的" onChange={event => change({ name: event.target.value })} /><small>最多 {SUBAGENT_LIMITS.nameCodePoints} 个字，几张卡不能重名。</small></label>
          <label className="field">什么时候找它<input type="text" aria-label="什么时候找它" value={draft.when} placeholder="一句话，会写进“派发子代理”的说明，她照着挑" onChange={event => change({ when: event.target.value })} /><small>最多 {SUBAGENT_LIMITS.whenCodePoints} 字。</small></label>
          <label className="field">工牌<textarea aria-label="工牌" value={draft.badge} placeholder="帮手的系统提示" onChange={event => change({ badge: event.target.value })} /><small>{[...draft.badge].length} / {SUBAGENT_LIMITS.badgeCodePoints} 字</small></label>
          <fieldset className="helpers-keys"><legend>能用的工具</legend>
            {options.map(option => <label key={option.key} data-disabled={option.reason ? true : undefined}><input type="checkbox" disabled={!editable || !!option.reason} checked={draft.keys.includes(option.key)} onChange={event => change({ keys: event.target.checked ? [...draft.keys, option.key] : draft.keys.filter(key => key !== option.key) })} />{option.label}<code>{option.key}</code>{option.reason && <small className="permission-note">{option.reason}</small>}</label>)}
            <small className="permission-note">只列她自己能用的。</small>
          </fieldset>
          <fieldset className="helpers-gate"><legend>权限 · {title}</legend>
            <p className="permission-precedence">{STACK_NOTE}</p>
            <div className="permission-mode-choices" role="radiogroup" aria-label="帮手卡的档位">{MODE_ROWS.map(row => <label key={row.mode}><input type="radio" name="helper-mode" disabled={!editable} checked={draft.mode === row.mode} onChange={() => change({ mode: row.mode })} />{row.label}</label>)}</div>
            {looser && <p className="helpers-looser">{LOOSER_NOTE}</p>}
            {draft.rules.length ? <table className="permission-rules">
              <thead><tr><th scope="col">工具</th><th scope="col">文件</th><th scope="col">结果</th><th scope="col"><span className="permission-hidden">删掉</span></th></tr></thead>
              <tbody>{draft.rules.map((row, index) => { const state = ruleStates[index]!; return <tr key={index} data-invalid={!state.ok || undefined}>
                <td><fieldset className="permission-kinds" disabled={!editable}><legend className="permission-hidden">帮手卡第 {index + 1} 条规则的工具</legend>{KIND_CHOICES.map(choice => <label key={choice.kind}><input type="checkbox" checked={row.kinds.includes(choice.kind)} onChange={event => changeRule(index, { kinds: event.target.checked ? [...row.kinds, choice.kind] : row.kinds.filter(kind => kind !== choice.kind) })} />{choice.label}</label>)}</fieldset></td>
                <td><input type="text" aria-label={`帮手卡第 ${index + 1} 条规则的文件`} value={row.path} placeholder="例如 src/fees.py" onChange={event => changeRule(index, { path: event.target.value })} />{!state.ok && <small className="permission-problem">{state.message}</small>}</td>
                <td><select aria-label={`帮手卡第 ${index + 1} 条规则的结果`} value={row.effect} onChange={event => changeRule(index, { effect: event.target.value as RuleDraft['effect'] })}>{PERMISSION_EFFECTS.map(effect => <option key={effect} value={effect}>{PERMISSION_EFFECT_LABEL[effect]}</option>)}</select></td>
                <td><button type="button" aria-label={`删掉帮手卡第 ${index + 1} 条规则`} onClick={() => change({ rules: draft.rules.filter((_, i) => i !== index) })}>删掉</button></td>
              </tr>; })}</tbody>
            </table> : <p className="permission-note">还没有规则。没有规则命中时照上面的档位办。</p>}
            <div className="actions"><button type="button" disabled={draft.rules.length >= PERMISSION_LIMITS.maxRules} onClick={() => change({ rules: [...draft.rules, { ...NEW_RULE, kinds: [...NEW_RULE.kinds] }] })}>加一条规则</button><span className="permission-note">{PRECEDENCE_NOTE}</span></div>
          </fieldset>
          <label className="field" data-look="calls">最多叫它几次<select aria-label="最多叫它几次" value={draft.maxModelCalls ?? ''} onChange={event => change({ maxModelCalls: event.target.value === '' ? null : Number(event.target.value) })}><option value="">{callsText(null)}</option>{Array.from({ length: SUBAGENT_LIMITS.maxModelCalls - SUBAGENT_LIMITS.minModelCalls + 1 }, (_, i) => i + SUBAGENT_LIMITS.minModelCalls).map(value => <option key={value} value={value}>{callsText(value)}</option>)}</select><small>平时不用限。限了的，每叫一次模型算一次，用完就停，交回“没办成”。</small></label>
        </fieldset>
        <div className="actions"><button type="button" disabled={!editable} onClick={remove}>{at === null ? '不加了' : '删掉这张卡'}</button></div>
      </section>
    </div>

    <HelperPreview roster={roster} her={her} files={files} {...onPreview ? { onPreview } : {}} {...previewAsks ? { previewAsks } : {}} {...unattendedSwitch ? { unattendedSwitch } : {}} />
    {below}

    <details className="helpers-loop"><summary>看帮手怎么干活</summary>
      <p className="permission-note">就是第四关搭的那个循环，帮手跑的也是它，不用您搭。这里只能看。</p>
      <ol className="helpers-loop-steps">{HELPER_LOOP.map(step => <li key={step.title}><strong>{step.title}</strong><span>{step.text}</span></li>)}</ol>
    </details></div></div>

    <div className="helpers-save">
      {problems.length > 0 && (unsaved || at === null) && <ul className="helpers-problems" role="alert">{problems.map(item => <li key={item}>{item}</li>)}</ul>}
      <div className="actions">
        <button type="button" className="primary" disabled={!editable} onClick={save}>保存</button>
        {unsaved && <button type="button" disabled={!editable} onClick={() => turn(at === null ? NO_EDITS : { at })}>不改了</button>}
        {unsaved ? <span className="helpers-unsaved" role="status">{UNSAVED_NOTE}</span> : saved && <span className="permission-note" role="status">存好了。</span>}
      </div>
    </div>
  </div>;
}

const CUSTOM = '__custom';
/** 三列预演：选一个帮手、一样工具、一个文件，看她的权限、帮手的权限、最后。 */
function HelperPreview({ roster, her, files, onPreview, previewAsks, unattendedSwitch }: { roster: Roster; her: PermissionSettings | null; files: readonly string[]; onPreview?(shown: PreviewShown): void; previewAsks?: AskLine<PreviewAsk>; unattendedSwitch?: boolean }) {
  const [unattended, setUnattended] = useState(false);
  const [name, setName] = useState(roster.helpers[0]?.name ?? '');
  const card = roster.helpers.find(item => item.name === name) ?? roster.helpers[0];
  const [tool, setTool] = useState<ProjectTool>(PREVIEW_TOOLS[3]!.tool), [file, setFile] = useState(files.includes('src/report.py') ? 'src/report.py' : files[0] ?? PREVIEW_OUTSIDE), [custom, setCustom] = useState('');
  const needsPath = PREVIEW_TOOLS.find(item => item.tool === tool)!.needsPath, path = file === CUSTOM ? custom : file;
  const preview = useMemo(() => card ? stackedPreview(her, card, tool, path, unattended) : null, [her, card, tool, path, unattended]);
  // 演示里点了“帮我做这一步”：要试的那一件替他选上、勾上，下面的表跟着变，露在外面。
  const whole = useRef<HTMLElement>(null);
  useEffect(() => previewAsks?.listen(ask => {
    const listed = previewFiles(files).some(item => item.value === ask.path);
    if (ask.helper !== undefined) setName(ask.helper);
    setTool(ask.tool); setFile(listed ? ask.path : CUSTOM); if (!listed) setCustom(ask.path); setUnattended(ask.unattended);
    if (whole.current) bringIntoView(whole.current, !motionReduced());
  }), [previewAsks, files]);
  useEffect(() => { if (card && preview) onPreview?.({ card, tool, path, effect: preview.effect, ...unattendedSwitch ? { unattended } : {} }); }, [preview]);
  return <section ref={whole} data-look="preview" aria-labelledby="helper-preview">
    <h3 id="helper-preview">预演</h3>
    <p className="permission-note">在这里单独选一位帮手，试试两边的权限合起来怎么判。预演用的是已保存的卡，不调用模型，不花钱。{her === null ? '她的权限策略还没接上，她那边只有平台边界。' : ''}</p>
    {!card ? <p className="permission-note">先存一张帮手卡。</p> : <>
      <div className="permission-preview-form">
        <label>帮手<select aria-label="预演哪个帮手" value={card.name} onChange={event => setName(event.target.value)}>{roster.helpers.map(item => <option key={item.name} value={item.name}>「{item.name}」</option>)}</select></label>
        <label>工具<select aria-label="预演哪样工具" value={tool} onChange={event => setTool(event.target.value as ProjectTool)}>{PREVIEW_TOOLS.map(item => <option key={item.tool} value={item.tool}>{item.label}</option>)}</select></label>
        {needsPath && <label>文件<select aria-label="预演哪个文件" value={file} onChange={event => setFile(event.target.value)}>{previewFiles(files).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}<option value={CUSTOM}>自己写…</option></select></label>}
        {needsPath && file === CUSTOM && <label>路径<input type="text" value={custom} placeholder="例如 data/old.csv" onChange={event => setCustom(event.target.value)} /></label>}
        {unattendedSwitch && <label className="helpers-unattended"><input type="checkbox" checked={unattended} onChange={event => setUnattended(event.target.checked)} />没人在旁边</label>}
      </div>
      {preview && <table className="helpers-preview" aria-label="预演结果"><thead><tr><th scope="col">她的权限</th><th scope="col">帮手的权限</th><th scope="col">最后</th></tr></thead><tbody><tr><td>{preview.her}</td><td>{preview.helper}</td><td data-effect={preview.effect} role="status">{preview.final}</td></tr></tbody></table>}
    </>}
  </section>;
}
