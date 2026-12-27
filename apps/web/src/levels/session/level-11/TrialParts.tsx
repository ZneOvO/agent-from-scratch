// 第十一关会话页、项目页、题目页上的几块：题目卡、中午卡、开场四栏、改动记录标对错。细案第八节。
import type { AnniversarySet, AnniversarySetId, MemoryBook, ProjectFiles } from '@agent-learning/contracts';
import type { AnniversaryHalf } from '@agent-learning/contracts';
import { changelogChanges, changelogMarks, noonCard, openingColumns, QUESTION_HIDDEN, questionCards } from './trial-view';
import type { ChangelogMark, OpeningPlan } from './trial-view';
import './trial.css';

/** 题目页：本站、老街站两份练习题；交付那三份跑完才显示。本站那份一来就展开，引导叫人看的就是它，气泡也贴着它。 */
export function QuestionsPage({ sets, revealed, onOpen }: { sets: readonly AnniversarySet[]; revealed?: ReadonlySet<AnniversarySetId>; onOpen?: (setId: AnniversarySetId) => void }) {
  return <section className="anniversary-questions" aria-label="题目">
    {questionCards(sets, revealed).map(card => <details key={card.setId} className="question-card" data-use={card.use} {...(card.setId === 'home' ? { open: true, 'data-look': 'questions' } : {})} onToggle={event => { if ((event.currentTarget as HTMLDetailsElement).open) onOpen?.(card.setId); }}>
      <summary><strong>{card.station}</strong> · {card.manager} · {card.use === 'practice' ? '练习' : '交付'}</summary>
      {card.shown ? <>
        <h4>上午{card.manager}要说的话</h4><blockquote>{card.morning}</blockquote>
        <h4>中午刘师傅换的文件</h4><ul>{card.noonFiles.map(path => <li key={path}><code>{path}</code></li>)}</ul>
        <h4>下午{card.manager}要说的话</h4><blockquote>{card.afternoon}</blockquote>
      </> : <p className="trial-note">{QUESTION_HIDDEN}</p>}
    </details>)}
  </section>;
}

/** 中午卡：上午、下午两次运行中间。点开看换了什么。刘师傅那句话在最前面，换进来的程序长，跟在后头。 */
export function NoonCard({ set, morningDone }: { set: AnniversarySet; morningDone: ProjectFiles }) {
  const card = noonCard(set, morningDone);
  return <details className="noon-card" aria-label="中午卡">
    <summary>{card.text}</summary>
    <p>改动记录最后加了一行：<code>{card.changelogLine}</code></p>
    {card.files.map(file => <div key={file.path} className="noon-file"><h5><code>{file.path}</code>{file.before === null && '（新文件）'}</h5><pre>{file.after}</pre></div>)}
  </details>;
}

/** 开场四栏：方案、记忆、项目、上午的对话。 */
export function OpeningPanel({ half, plan, book, project }: { half: AnniversaryHalf; plan: OpeningPlan; book: Pick<MemoryBook, 'entries'>; project: ProjectFiles }) {
  const columns = openingColumns(half, plan, book, project);
  return <section className="opening-panel" aria-label={columns.title}>
    <h4>{columns.title}</h4>
    <div className="opening-columns">
      <div><h5>方案</h5><p className="trial-note">系统提示</p><pre>{columns.plan.systemPrompt || '（空）'}</pre><p className="trial-note">工具：{columns.plan.tools.join('、') || '没有'}</p><p className="trial-note">帮手：{columns.plan.helpers.map(name => `「${name}」`).join('') || '没有'}</p></div>
      <div><h5>记忆</h5>{columns.notebook.length ? <ul>{columns.notebook.map((entry, index) => <li key={index}>{entry.content}{entry.quote && <small>原话：{entry.quote}</small>}</li>)}</ul> : <p className="trial-note">空的</p>}</div>
      <div><h5>项目</h5><p className="trial-note">改动记录最后几行</p><pre>{columns.project.changelogTail.join('\n') || '（空）'}</pre>{columns.project.noonFiles.length > 0 && <p className="trial-note">中午换进来的：{columns.project.noonFiles.join('、')}</p>}</div>
      <div><h5>上午的对话</h5><p>{columns.conversation}</p></div>
    </div>
  </section>;
}

const Marks = ({ lines, touched }: { lines: readonly ChangelogMark[]; touched: readonly string[] }) => <section className="changelog-marks" aria-label="改动记录标对错">
  {lines.length > 0 ? <ol>{lines.map((line, index) => <li key={index} data-kind={line.kind}><code>{line.text}</code><small>{line.label}</small></li>)}</ol> : <p className="trial-note">没有。</p>}
  {touched.length > 0 && <p className="trial-warning">原有的行被改了、删了或挪了：{touched.map(line => `“${line}”`).join('、')}</p>}
</section>;
/** 改动记录一行一标对错。 */
export function ChangelogMarks({ text, set }: { text: string; set: AnniversarySet }) {
  const marks = changelogMarks(text, set);
  return <Marks lines={marks.lines} touched={marks.missing} />;
}
/** “对照”里的改动记录：只列新加的行；旧的行真被动了才标红。text 是整份改动记录。 */
export function ChangelogChanges({ text, set, half }: { text: string; set: AnniversarySet; half: AnniversaryHalf }) {
  const { added, touched } = changelogChanges(text, set, half);
  return <Marks lines={added} touched={touched} />;
}
