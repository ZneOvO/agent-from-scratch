import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LineTag } from './EmployeeCard';
import { EmployeePortrait, useStill } from './EmployeePortrait';
import { employeeFor } from './employees';
import { sceneFor } from './lines';
import type { SceneKey } from './lines';
import { playExit } from '../ui/motion';
import '../ui/ui.css';

interface Props {
  /** 放哪一段。只收登记过的键，不收文字。 */
  scene: SceneKey;
  /** 当前连接的模型名称。没连接传 null。 */
  model: string | null;
  reduceMotion?: boolean;
  /** 看完、跳过、按 Esc 都走这里。 */
  onClose(): void;
}

/** 剧情对话框：一次一句。需要时才挂载，卸载时焦点回到原处。 */
export function StoryDialog({ scene: key, model, reduceMotion, onClose }: Props) {
  const id = useId(), dialog = useRef<HTMLDialogElement>(null), still = useStill(reduceMotion);
  const employee = employeeFor(model), scene = sceneFor(key, employee);
  const [{ at, picked }, go] = useState<{ at: number; picked: number | null }>({ at: 0, picked: null });
  const step = scene.steps[at]!, last = at === scene.steps.length - 1;
  const choosing = step.kind === 'choose' && picked === null;
  const answer = step.kind === 'choose' && picked !== null ? step.options[picked] : undefined;
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null, modal = dialog.current;
    modal?.showModal();
    // 焦点要等弹窗关了才放得回去，所以退场的副本在关之前留。
    return () => { if (modal) playExit(modal); modal?.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  // 每换一句，焦点落在下一步要按的按钮上，一路按回车就能看完。
  useEffect(() => { dialog.current?.querySelector<HTMLElement>('[data-story-next]')?.focus(); }, [at, picked]);
  return <dialog ref={dialog} className="story-dialog ui-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-line`} onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button')], start = items[0], end = items.at(-1);
      if (event.shiftKey && document.activeElement === start) { event.preventDefault(); end?.focus(); }
      if (!event.shiftKey && document.activeElement === end) { event.preventDefault(); start?.focus(); }
    }}>
    <header><div><small>剧情</small><h2 id={`${id}-title`}>{scene.title}</h2></div><button type="button" onClick={onClose}>跳过</button></header>
    <div className="story-body">
      <div className="story-figure"><EmployeePortrait key={employee.name} employee={employee} state={step.kind === 'letter' ? 'idle' : 'talk'} still={still} /></div>
      <div className="story-words">
        <div id={`${id}-line`} aria-live="polite"><div className="story-line" key={`${at}:${picked}`}>
          {step.kind === 'letter'
            ? <blockquote className="story-letter">{step.lines.map(text => <p key={text}>{text}</p>)}<footer>—— {step.signature}</footer></blockquote>
            : <>
              {answer && <p className="story-answer">站长：{answer.text}</p>}
              <p className="story-speaker"><strong>{choosing ? '站长' : employee.name}</strong> <LineTag /></p>
              <p className="story-text">{choosing ? '怎么回？选一句。' : answer ? answer.reply : step.kind === 'say' && step.text}</p>
            </>}
        </div></div>
        {choosing && <div className="story-options">{step.options.map((option, index) => <button type="button" key={option.text} {...(index === 0 ? { 'data-story-next': true } : {})} onClick={() => go({ at, picked: index })}>{option.text}</button>)}</div>}
      </div>
    </div>
    <footer>
      <span className="story-count">{at + 1} / {scene.steps.length}</span>
      {at > 0 && <button type="button" onClick={() => go({ at: 0, picked: null })}>从头再看</button>}
      {!choosing && <button type="button" className="primary" data-story-next onClick={() => last ? onClose() : go({ at: at + 1, picked: null })}>{last ? scene.done : '继续'}</button>}
    </footer>
  </dialog>;
}
