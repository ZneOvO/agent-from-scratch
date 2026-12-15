import { MarkdownText } from '../../../components/ModelReply';
import { RawText } from '../../../components/ReadContent';
import { useMemo, useRef } from 'react';
import { parseSessionArtifact, SESSION_BRANCH_CODE, SESSION_PUBLIC_QUESTIONS, sessionArtifactView } from '../../../../../../packages/levels/src';
import { outputSourceLabel, outputVersionLabel } from '../presentation';
import type { SessionWork } from '../page';
import { useShowDevInfo } from '../../../ui/dev-info';

/** Only the fixed public Python questions have an implicit code contract. Raw data stays unchanged. */
function ArtifactPrompt({ id, prompt }: { id: string; prompt: string }) {
  const normalized = prompt.replace(/\r\n?/g, '\n');
  const known = SESSION_PUBLIC_QUESTIONS.conditionals.find(question => question.id === id && question.prompt === normalized);
  if (!known) return <MarkdownText text={prompt} />;
  return <div className="model-markdown"><MarkdownText text={normalized.slice(0, -(SESSION_BRANCH_CODE.length + 1))} /><pre tabIndex={0}><code className="language-python">{SESSION_BRANCH_CODE}</code></pre></div>;
}
export function SessionArtifact({ value, preferred = false }: { value: SessionWork; preferred?: boolean }) {
  const artifact = useMemo(() => parseSessionArtifact(value.raw), [value.raw]);
  const article = useRef<HTMLElement>(null);
  const dev = useShowDevInfo();
  const print = () => {
    const element = article.current; if (!element) return;
    const answers = element.querySelector<HTMLDetailsElement>('.answers'), wasOpen = answers?.open;
    element.classList.add('print-selected'); if (answers) answers.open = true;
    const restore = () => { element.classList.remove('print-selected'); if (answers) answers.open = !!wasOpen; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore); window.print();
  };
  const view = artifact.ok ? sessionArtifactView(artifact.value) : null;
  return <article ref={article} className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}><h3>{view?.title ?? '这份作品的格式不对'}</h3>{preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{outputVersionLabel(value)}</p>{dev && <details><summary>运行与来源标识</summary><p>{outputSourceLabel(value)}</p><p>Run {value.runId} · callId {value.callId}</p><p>会话 {value.session?.agentSessionId ?? '未记录'} · 配置 {value.fingerprint} · 来源 {value.origin}</p></details>}<details><summary>模型输出的原文</summary><RawText text={value.raw} label="原始作品 JSON" /></details>{!artifact.ok && <div role="alert">{artifact.diagnostics.map((d, i) => <p key={i}>{dev && `${d.code} · ${d.path.join('.')}：`}{d.message}</p>)}</div>}{view && <><div className="questions"><h4>题目</h4>{view.questions.map((question, index) => <section key={question.id}><h5>第 {index + 1} 题</h5><ArtifactPrompt id={question.id} prompt={question.prompt} /><ul className="artifact-options">{question.options.map(option => <li key={option.key}><span className="option-key">{option.key}</span><MarkdownText text={option.text} mode="inline" /></li>)}</ul></section>)}</div><details className="answers"><summary>答案与解析</summary>{view.answers.map(answer => <section key={answer.questionId}><h5>第 {view.questions.findIndex(question => question.id === answer.questionId) + 1} 题 · 答案 {answer.optionKey}</h5><MarkdownText text={answer.explanation} /><div>常见错误：<MarkdownText text={answer.commonMistake} /></div>{answer.sourceUrls.map(url => <a key={url} href={url} target="_blank" rel="noreferrer">{url}</a>)}</section>)}</details><button onClick={print}>打印（题目和答案分开）</button></>}</article>;
}
