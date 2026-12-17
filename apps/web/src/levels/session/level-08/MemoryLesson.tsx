// 第八关页面上的三样东西：设置里的三个记忆工具、课程页上的对照、作品里的回信。
// 记忆页本身在 MemoryPanel.tsx。
import { useMemo, useState } from 'react';
import type { MemoryTool, SessionArchive, SolutionSpec, ToolDeclaration } from '@agent-learning/contracts';
import { checkLetter } from '../../../../../../packages/levels/src/memory-letter';
import { MEMORY_INPUTS, MEMORY_PROMPT, MEMORY_TOOL_EXAMPLES, memoryToolDeclaration, memoryToolEnabled, notesOfRun, withMemoryToolDeclaration, withMemoryToolEnabled } from '../../../../../../packages/levels/src/memory-level';
import { RawText } from '../../../components/ReadContent';
import type { SessionWork } from '../page';
import { outputVersionLabel, sessionOutputs } from '../presentation';
import { LETTER_FORMAT } from './copy';
// 对比表的样式在 ../skill-panel.css，会话页（SessionWorkspace 里的 SkillPanel）已经加载。这里不能再引入：端到端测试要在 Node 里读这个页面。

const PARAMETERS: Record<MemoryTool, string> = { remember: 'content、quote', revise: 'id、content、quote', forget: 'id、quote' };
const USE: Record<MemoryTool, string> = { remember: '记一条站长亲口交代的习惯', revise: '改一条记录', forget: '划掉一条记录' };
/** 设置里的一个记忆工具：写工具定义，再在“执行工具”里勾上。和第七关的 read_skill 一样。 */
function MemoryToolSettings({ tool, solution, disabled, onChange }: { tool: MemoryTool; solution: SolutionSpec; disabled: boolean; onChange(next: (solution: SolutionSpec) => SolutionSpec): void }) {
  const example = MEMORY_TOOL_EXAMPLES[tool], declared = memoryToolDeclaration(solution, tool), [description, setDescription] = useState(declared?.function.description ?? ''), [name, setName] = useState(declared?.function.name ?? '');
  const declaration = (): ToolDeclaration => ({ ...structuredClone(example), function: { ...structuredClone(example.function), description: description.trim() } });
  return <fieldset className="read-skill-settings" disabled={disabled}>
    <legend>工具定义：{tool}</legend>
    <p>{USE[tool]}。名称固定是 {tool}，参数是 {PARAMETERS[tool]}，都是必填的字符串。</p>
    <label className="field">名称<input value={name} onChange={event => setName(event.target.value)} /></label>
    <label className="field">用途<textarea rows={2} value={description} onChange={event => setDescription(event.target.value)} /></label>
    <p>参数：{declared ? PARAMETERS[tool] : '还没有'}</p>
    <div className="actions">
      <button type="button" onClick={() => { setName(tool); setDescription(example.function.description ?? ''); }}>填入示例</button>
      <button type="button" className="primary" disabled={name.trim() !== tool || !description.trim()} onClick={() => onChange(current => withMemoryToolDeclaration(current, tool, declaration()))}>保存工具定义</button>
    </div>
    {name.trim() && name.trim() !== tool && <p className="skill-message">名称要写 {tool}，记忆只认这个名字。</p>}
    <label className="compaction-check"><input type="checkbox" checked={memoryToolEnabled(solution, tool)} disabled={!declared} onChange={event => { const on = event.target.checked; onChange(current => withMemoryToolEnabled(current, tool, on)); }} />在“执行工具”里勾上 {tool}</label>
  </fieldset>;
}
export function MemoryToolsSettings({ tools, solution, disabled, onChange }: { tools: readonly MemoryTool[]; solution: SolutionSpec; disabled: boolean; onChange(next: (solution: SolutionSpec) => SolutionSpec): void }) {
  return <>{tools.map(tool => <MemoryToolSettings key={`${tool}-${JSON.stringify(memoryToolDeclaration(solution, tool) ?? null)}`} tool={tool} solution={solution} disabled={disabled} onChange={onChange} />)}</>;
}

const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
/** 用这段文字、正常完成的最近一次运行。 */
function latest(archives: readonly SessionArchive[], text: string, exclude?: string) {
  return archives.filter(archive => archive.session.agentSessionId !== exclude).flatMap(archive => sessionOutputs(archive).filter(output => output.report.status === 'completed' && usedInput(archive, output.runId, text)).map(output => ({ archive, runId: output.runId, at: output.report.createdAt })))
    .sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null;
}
/** 第一次请求带了哪几条习惯，写成一句话。 */
const notesLine = (archive: SessionArchive, runId: string) => { const notes = notesOfRun(archive, runId); return notes.length ? notes.map(note => `[${note.id}] ${note.content}`).join('；') : '一条也没带'; };
/** 课程页上的对照。第 1 轮是对话 A 和 B 的小表；第 3、4 轮各一行：这次第一次请求带了哪几条习惯。数据取自真实的运行记录。 */
export function MemoryComparison({ round, archives, sessionLabel }: { round: number; archives: readonly SessionArchive[]; sessionLabel(sessionId: string): string | null }) {
  if (round === 1) {
    const told = latest(archives, MEMORY_INPUTS.habits), asked = latest(archives, MEMORY_INPUTS.glove, told?.archive.session.agentSessionId);
    const cell = (found: typeof told) => !found ? '还没做' : notesOfRun(found.archive, found.runId).length ? '有' : '没有';
    const title = (found: typeof told, letter: string) => found ? `对话 ${letter}（${sessionLabel(found.archive.session.agentSessionId) ?? found.archive.session.name}）` : `对话 ${letter}`;
    return <section aria-label="两个对话的对照"><h4>两个对话的对照</h4>
      <table className="skill-comparison" aria-label="两个对话的对照"><thead><tr><th></th><th>{title(told, 'A')}</th><th>{title(asked, 'B')}</th></tr></thead>
        <tbody><tr><th scope="row">谁说了站长的习惯</th><td>{told ? '站长在这里说的' : '还没做'}</td><td>{asked ? '没人说过' : '还没做'}</td></tr>
          <tr><th scope="row">发给模型的消息里有没有站长的习惯</th><td>{told ? '有（站长刚说的）' : '还没做'}</td><td>{cell(asked)}</td></tr></tbody></table>
    </section>;
  }
  if (round !== 3 && round !== 4) return null;
  const found = latest(archives, round === 3 ? MEMORY_INPUTS.glove : MEMORY_PROMPT);
  return <section aria-label="这次带了哪几条习惯"><h4>这次第一次请求带了哪几条习惯</h4><p>{found ? notesLine(found.archive, found.runId) : '还没做'}</p>
    {round === 4 && <details className="session-format-reference"><summary>评测看什么</summary>{LETTER_FORMAT.map(line => <p key={line}>{line}</p>)}</details>}</section>;
}

/** 模型写的回信，和按站长现在的习惯逐条看的结果。资料读没读过、任务对不对，要到评测时才看。 */
export function LetterView({ value, preferred = false }: { value: SessionWork; preferred?: boolean }) {
  const problems = useMemo(() => checkLetter(value.raw), [value.raw]);
  return <article className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}>
    <h3>回信</h3>
    {preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{outputVersionLabel(value)}</p>
    <RawText text={value.raw} label="回信原文" />
    {problems.length ? <ul>{problems.map(item => <li key={item.code}>{item.message}</li>)}</ul> : <p>照站长现在的习惯看，这封信的写法没有问题。</p>}
  </article>;
}
