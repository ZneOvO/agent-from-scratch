import { useEffect, useRef } from 'react';
import type { CanvasCatalog } from './canvas-api';
import { nextOpenCase } from './evaluation-feedback';
import type { CurrentFeedback } from './evaluation-feedback';
import { Icon } from '../ui/Icon';
import { useShowDevInfo } from '../ui/dev-info';
import { useExit } from '../ui/motion';

/** What finishing each level taught, in one sentence. */
const takeaways: Record<string, string> = {
  'connect-model': '你学会了：组件之间的连线就是消息走的路——问题经过 LLM Call，回答回到你面前。',
  'compose-messages': '你学会了：模型不会自己记住之前的对话，要把系统提示、历史和这次的问题一起交给它。',
  'call-tools': '你学会了：模型自己上不了网，它只能提出请求，由程序去执行工具。',
  'build-loop': '你学会了：让模型反复“提请求、拿结果、再判断”，直到不再需要工具——这就是 Agent 的循环。',
};

interface Props {
  feedback: CurrentFeedback;
  catalog: CanvasCatalog;
  caseId: string | null;
  title: string;
  round: number;
  nextLevel: string;
  close(restoreFocus: boolean): void;
  selectCase(id: string): void;
  openInputs(): void;
  enterLevel(): void;
}

/** Only mounted for a single current evaluation, after any other reader has closed. */
export function EvaluationFeedback({ feedback, catalog, caseId, title, round, nextLevel, close, selectCase, openInputs, enterLevel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), leaving = useExit(dialog);
  const consumed = useRef(false);
  const devInfo = useShowDevInfo();
  useEffect(() => { dialog.current?.showModal(); }, []);
  const finish = (action?: () => void) => {
    if (consumed.current) return;
    consumed.current = true;
    close(!action);
    action?.();
  };
  const { progress, judgment } = feedback.result;
  const next = caseId ? nextOpenCase(catalog.taskSet.cases, caseId, progress) : undefined;
  const complete = Boolean(caseId && progress.methodCompleted);
  const publicReady = !caseId && round === catalog.teaching.totalRounds && catalog.teaching.readyForCases;
  return <dialog ref={leaving} data-feedback-dialog data-run-id={feedback.runId} data-evaluate-action={feedback.requestId}
    className="workbench-result ui-dialog" aria-labelledby="workbench-result-heading" onCancel={event => { event.preventDefault(); finish(); }}>
    <div className="workbench-result-body">
      <span className="workbench-result-mark" aria-hidden="true"><Icon name="check" size={26} /></span>
      <h2 id="workbench-result-heading">{caseId ? '本题通过' : '练习通过'}</h2>
      <strong>{title}</strong>
      {devInfo && <p>{judgment.summary}</p>}
      <p className="workbench-result-count">{caseId ? `已通过 ${progress.passed}/${progress.required} 道正式题` : publicReady ? '练习都做完了，接下来用同一个方案做正式题。' : `第 ${round}/${catalog.teaching.totalRounds} 轮练习完成`}</p>
      {complete && <p className="workbench-result-next"><strong>本关完成{progress.origin === 'test' && '（测试）'}</strong><br/>{takeaways[catalog.taskSet.levelId] ?? ''}<br/>下一关：{nextLevel}</p>}
      {next && <p className="workbench-result-next">下一题：{next.title}</p>}
    </div>
    <div className="feedback-actions">
      <button autoFocus onClick={() => finish()}>留在画布</button>
      {complete && <button className="primary" onClick={() => finish(enterLevel)}>进入下一关</button>}
      {next && !complete && <button className="primary" onClick={() => finish(() => selectCase(next.caseId))}>做下一题</button>}
      {publicReady && <button className="primary" onClick={() => finish(() => selectCase(catalog.taskSet.cases[0]!.caseId))}>开始做正式题</button>}
      {!caseId && round < catalog.teaching.totalRounds && <button className="primary" onClick={() => finish(openInputs)}>{catalog.taskSet.levelId === 'compose-messages' ? '把这次问答加入历史' : '查看结果，继续下一轮'}</button>}
    </div>
  </dialog>;
}

