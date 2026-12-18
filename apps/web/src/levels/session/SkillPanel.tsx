// 第七关的 Skill 页：左边是两份示例，右边是可用列表（最多 4 份），下面导入。细案第十节（docs/plans/browser-only/level-07-spec.md）。
// 还有第 2 轮起设置里的 read_skill 工具定义，和第 3 轮课程页上的对比表。
// 可用列表存在浏览器里（workspace/skill-store.ts），每次运行开始时存下一份，运行中改了不影响这一次。
import { useCallback, useEffect, useState } from 'react';
import { parseSkillFile, SKILL_LIMITS, skillNotices } from '@agent-learning/contracts';
import type { SessionArchive, SolutionSpec, ToolDeclaration } from '@agent-learning/contracts';
import type { Skill } from '@agent-learning/contracts';
import type { ExampleSkill } from '../../../../../packages/levels/src/example-skills';
import { modelRequests, readSkillDeclaration, readSkillEnabled, READ_SKILL_EXAMPLE, skillBodyIn, skillListSize, skillsInContext, withReadSkillDeclaration, withReadSkillEnabled } from '../../../../../packages/levels/src/skills-level';
import { RawText } from '../../components/ReadContent';
import { SkillStoreError } from '../../workspace/skill-store';
import type { SkillStore, StoredSkill } from '../../workspace/skill-store';
import './skill-panel.css';

const problemOf = (error: unknown) => error instanceof SkillStoreError ? error.issues.map(issue => issue.message).join(' ') : '没保存上，请再试一次。';
const sameSkill = (a: Pick<Skill, 'name' | 'description' | 'body'>, b: Pick<Skill, 'name' | 'description' | 'body'>) => a.name === b.name && a.description === b.description && a.body === b.body;

/** 选中的会话里，这份 Skill 走到哪一步了。看最近一次运行。 */
export function skillState(archive: SessionArchive | null, name: string): string {
  const last = archive?.reports.at(-1);
  if (!archive || !last) return '已在可用列表';
  const inContext = skillsInContext(archive, last.runId).find(item => item.name === name);
  if (inContext) return `正文已进入本次上下文（从第 ${inContext.fromRequest} 次请求起）`;
  const read = archive.history.groups.some(group => group.runId === last.runId && group.messages.some(message => skillBodyIn(message) === name));
  return read ? '已读取，还没发给模型' : '已在可用列表';
}

function SkillEditor({ skill, disabled, onSave, onCancel }: { skill: StoredSkill; disabled: boolean; onSave(next: Skill): Promise<void>; onCancel(): void }) {
  const [name, setName] = useState(skill.name), [description, setDescription] = useState(skill.description), [body, setBody] = useState(skill.body);
  return <form className="skill-editor" onSubmit={event => { event.preventDefault(); void onSave({ ...skill, name: name.trim(), description: description.trim(), body: body.trim() }); }}>
    <label className="field">名称<input value={name} onChange={event => setName(event.target.value)} maxLength={SKILL_LIMITS.maxNameCharacters} /></label>
    <label className="field">用途<textarea rows={2} value={description} onChange={event => setDescription(event.target.value)} /></label>
    <label className="field">正文<textarea rows={10} value={body} onChange={event => setBody(event.target.value)} /></label>
    <p className="skill-count">正文 {[...body.trim()].length} / {SKILL_LIMITS.maxBodyCharacters.toLocaleString('en-US')} 字</p>
    <div className="actions"><button type="submit" className="primary" disabled={disabled}>保存</button><button type="button" onClick={onCancel}>不改了</button></div>
  </form>;
}

export interface SkillPanelProps { store: SkillStore; workspaceId: string; examples: readonly ExampleSkill[]; archive: SessionArchive | null; locked: boolean; /** 可用列表读到了或者改了：引导用它数有几份。 */ onChange?(skills: readonly StoredSkill[]): void }
export function SkillPanel({ store, workspaceId, examples, archive, locked, onChange }: SkillPanelProps) {
  const [skills, setSkills] = useState<StoredSkill[] | null>(null), [editing, setEditing] = useState<string | null>(null);
  useEffect(() => { if (skills) onChange?.(skills); }, [skills]);
  const [message, setMessage] = useState(''), [pasted, setPasted] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; void store.list(workspaceId).then(list => { if (live) setSkills(list); }); return () => { live = false; }; }, [store, workspaceId]);
  const change = useCallback(async (work: () => Promise<StoredSkill[]>, done: string) => {
    setBusy(true); setMessage('');
    try { setSkills(await work()); setMessage(done); return true; } catch (error) { setMessage(problemOf(error)); return false; } finally { setBusy(false); }
  }, []);
  const importText = async (text: string) => {
    const { skill, issues } = parseSkillFile(text);
    if (!skill) { setMessage(issues.map(issue => issue.line ? `第 ${issue.line} 行：${issue.message}` : issue.message).join(' ')); return; }
    const notices = skillNotices(skill).map(item => item.message).join(' ');
    if (await change(() => store.add(workspaceId, skill), `收下了 ${skill.name}。${notices}`)) setPasted('');
  };
  const list = skills ?? [], full = list.length >= SKILL_LIMITS.maxAvailable, disabled = locked || busy || !skills;
  return <div className="skill-panel">
    {locked && <p className="session-readonly">正在运行，可用列表暂时不能改。这次运行用的是开始时的那一份。</p>}
    <div className="skill-columns">
      <section aria-label="示例">
        <h3>示例</h3>
        <p className="skill-note">预览不等于发给了模型。加入可用列表以后，模型才看得到它的名称和用途。</p>
        {examples.map(example => { const added = list.some(item => item.example === example.name); return <article key={example.name} className="skill-card">
          <h4>{example.label} · <code>{example.name}</code></h4><p>{example.skill.description}</p>
          <details><summary>预览</summary><RawText text={example.file} label={`${example.name} 原文`} /></details>
          <button disabled={disabled || added || full} onClick={() => void change(() => store.add(workspaceId, example.skill, example.name), `加入了 ${example.name}。`)}>{added ? '已在可用列表' : '加入可用列表'}</button>
        </article>; })}
      </section>
      <section aria-label="可用列表">
        <h3>可用列表（{list.length} / {SKILL_LIMITS.maxAvailable}）</h3>
        {skills && !list.length && <p className="skill-note">还没有。从左边加一份示例，或者在下面导入。</p>}
        {list.map(skill => { const example = examples.find(item => item.name === skill.example); return <article key={skill.name} className="skill-card" data-skill={skill.name}>
          <h4><code>{skill.name}</code></h4><p>{skill.description}</p><p className="skill-state">{skillState(archive, skill.name)}</p>
          {editing === skill.name ? <SkillEditor skill={skill} disabled={disabled} onCancel={() => setEditing(null)} onSave={async next => { if (await change(() => store.update(workspaceId, skill.name, next), `改好了 ${next.name}。`)) setEditing(null); }} />
            : <div className="actions"><button disabled={disabled} onClick={() => setEditing(skill.name)}>编辑</button><button disabled={disabled} onClick={() => void change(() => store.remove(workspaceId, skill.name), `移走了 ${skill.name}。`)}>移除</button>{example && !sameSkill(skill, example.skill) && <button disabled={disabled} onClick={() => void change(() => store.restore(workspaceId, skill.name, example.skill), `${example.name} 恢复成示例了。`)}>恢复成示例</button>}</div>}
        </article>; })}
      </section>
    </div>
    <section aria-label="导入" className="skill-import">
      <h3>导入</h3>
      <p className="skill-note">贴一份 SKILL.md，或者选一个文件。只收文字：名称、用途和正文。</p>
      <textarea aria-label="SKILL.md 原文" rows={6} value={pasted} disabled={disabled} onChange={event => setPasted(event.target.value)} />
      <div className="actions"><button disabled={disabled || full || !pasted.trim()} onClick={() => void importText(pasted)}>导入</button>
        <label className="skill-file">选文件<input type="file" accept=".md,text/markdown,text/plain" disabled={disabled || full} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void file.text().then(importText); }} /></label></div>
    </section>
    {message && <p className="skill-message" role="status">{message}</p>}
  </div>;
}

/** 第 2 轮起，设置里加 read_skill：写工具定义，再在“执行工具”里勾上。 */
export function ReadSkillSettings({ solution, disabled, onChange }: { solution: SolutionSpec; disabled: boolean; onChange(next: (solution: SolutionSpec) => SolutionSpec): void }) {
  const declared = readSkillDeclaration(solution), [description, setDescription] = useState(declared?.function.description ?? ''), [name, setName] = useState(declared?.function.name ?? '');
  const parameter = declared ? Object.keys((declared.function.parameters as { properties?: Record<string, unknown> }).properties ?? {})[0] ?? '' : '';
  const declaration = (): ToolDeclaration => ({ ...structuredClone(READ_SKILL_EXAMPLE), function: { ...structuredClone(READ_SKILL_EXAMPLE.function), description: description.trim() } });
  return <fieldset className="read-skill-settings" disabled={disabled}>
    <legend>工具定义：read_skill</legend>
    <p>模型要读 Skill 的正文，得有这个工具。名称固定是 read_skill，参数是一个必填的字符串 name。</p>
    <label className="field">名称<input value={name} onChange={event => setName(event.target.value)} /></label>
    <label className="field">用途<textarea rows={2} value={description} onChange={event => setDescription(event.target.value)} /></label>
    <p>参数：{parameter ? `${parameter}（字符串，必填）` : '还没有'}</p>
    <div className="actions">
      <button type="button" onClick={() => { setName(READ_SKILL_EXAMPLE.function.name); setDescription(READ_SKILL_EXAMPLE.function.description ?? ''); }}>填入示例</button>
      <button type="button" className="primary" disabled={name.trim() !== READ_SKILL_EXAMPLE.function.name || !description.trim()} onClick={() => onChange(current => withReadSkillDeclaration(current, declaration()))}>保存工具定义</button>
    </div>
    {name.trim() && name.trim() !== READ_SKILL_EXAMPLE.function.name && <p className="skill-message">名称要写 read_skill，读正文的工具只认这个名字。</p>}
    <label className="compaction-check"><input type="checkbox" checked={readSkillEnabled(solution)} disabled={!declared} onChange={event => { const on = event.target.checked; onChange(current => withReadSkillEnabled(current, on)); }} />在“执行工具”里勾上 read_skill</label>
  </fieldset>;
}

/** 第 3 轮课程页上的对照表：糖糖的告示和周老师的问答，同一套配置，读的 Skill 不一样。数据取自两个对话真实的运行记录。 */
export interface SkillRunSummary { firstRequest: string; skills: string; fromRequest: string; kind: string }
export function summarizeSkillRun(archive: SessionArchive, runId: string, output: string | null): SkillRunSummary {
  const requests = modelRequests(archive, runId), first = requests[0] ?? [], inContext = skillsInContext(archive, runId);
  const parts = [first.some(message => message.role === 'system') ? '系统提示' : null, skillListSize(first) ? 'Skill 清单' : null, first.some(message => message.role === 'user') ? '任务' : null].filter(Boolean);
  let kind = '—'; try { const value: unknown = output ? JSON.parse(output) : null; const found: unknown = value && typeof value === 'object' ? Reflect.get(value, 'kind') : undefined; if (typeof found === 'string') kind = found; } catch { kind = '不是 JSON'; }
  return { firstRequest: parts.join('、') || '—', skills: inContext.map(item => item.name).join('、') || '没读', fromRequest: inContext.length ? `第 ${inContext[0]!.fromRequest} 次` : '—', kind };
}
export function SkillComparison({ columns }: { columns: readonly { title: string; summary: SkillRunSummary | null }[] }) {
  const rows: [string, keyof SkillRunSummary][] = [['第一次请求带了什么', 'firstRequest'], ['读了哪份 Skill', 'skills'], ['正文从第几次请求起进入上下文', 'fromRequest'], ['交出来的 kind', 'kind']];
  return <table className="skill-comparison" aria-label="两个任务的对照"><thead><tr><th></th>{columns.map(column => <th key={column.title}>{column.title}</th>)}</tr></thead>
    <tbody>{rows.map(([label, key]) => <tr key={key}><th scope="row">{key === 'kind' ? <>交出来的 <code>kind</code></> : label}</th>{columns.map(column => <td key={column.title}>{column.summary?.[key] ?? '还没做'}</td>)}</tr>)}</tbody></table>;
}
