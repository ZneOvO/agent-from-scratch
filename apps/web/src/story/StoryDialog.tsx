import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { EmployeePortrait, useStill } from './EmployeePortrait';
import { OpeningLetter } from './OpeningLetter';
import { LineTag } from './LineTag';
import { sceneFor } from './lines';
import type { SceneKey } from './lines';
import { pagesOf } from './pages';
import type { Line } from './pages';
import { useEmployee } from './staff';
import { Icon } from '../ui/Icon';
import { playExit } from '../ui/motion';
import '../ui/ui.css';

interface Props {
  /** 放哪一段。只收登记过的键，不收文字。 */
  scene: SceneKey;
  /** 第一关还没选人时，只展示老站长的来信。 */
  vacant?: boolean;
  reduceMotion?: boolean;
  /** 看完、跳过、按 Esc 都走这里。 */
  onClose(): void;
}

/** 剧情对话框：一页一段对话，站长回话的地方才翻页。需要时才挂载，卸载时焦点回到原处。 */
export function StoryDialog({ scene: key, vacant = false, reduceMotion, onClose }: Props) {
  const id = useId(), dialog = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null), still = useStill(reduceMotion);
  const employee = useEmployee(vacant), scene = sceneFor(key, employee), pages = pagesOf(scene.steps);
  // `picked` 是翻到这一页时选的那句。
  const [{ at, picked }, go] = useState({ at: 0, picked: 0 });
  const { asked, lines, ask } = pages[at]!, answer = asked?.options[picked];
  const shown: Line[] = answer ? [{ kind: 'say', text: answer.reply }, ...lines] : lines;
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null, modal = dialog.current;
    modal?.showModal();
    // 焦点要等弹窗关了才放得回去，所以退场的副本在关之前留。
    return () => { if (modal) playExit(modal); modal?.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  // 每翻一页，焦点落在下一步要按的按钮上，一路按回车就能看完。窗口太矮要滚动时，仍然从第一句看起。
  useEffect(() => { dialog.current?.querySelector<HTMLElement>('[data-story-next]')?.focus({ preventScroll: true }); if (body.current) body.current.scrollTop = 0; }, [at]);
  const speaking = shown.some(line => line.kind === 'say');
  return <dialog ref={dialog} className="story-dialog station-dialog ui-dialog" data-still={still} aria-labelledby={`${id}-title`} aria-describedby={`${id}-page`} onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button')], start = items[0], end = items.at(-1);
      if (event.shiftKey && document.activeElement === start) { event.preventDefault(); end?.focus(); }
      if (!event.shiftKey && document.activeElement === end) { event.preventDefault(); start?.focus(); }
    }}>
    <header>
      <span className="station-symbol"><Icon name={speaking ? 'book' : 'mail'} size={21} /></span>
      <div><small>剧情</small><h2 id={`${id}-title`}>{scene.title}</h2></div>
      <button type="button" onClick={onClose}>跳过<Icon name="expandPanel" /></button>
    </header>
    <div ref={body} className="story-body">
      <div className="story-figure" data-character={employee.id}>
        {!employee.id && !speaking ? <OpeningLetter /> : <EmployeePortrait key={employee.id} employee={employee} state={speaking ? 'talk' : 'idle'} still={still} />}
      </div>
      <div className="story-words">
        <div id={`${id}-page`} aria-live="polite"><div className="story-page" key={at}>
          {answer && <p className="story-answer">站长：{answer.text}</p>}
          {shown.map((line, index) => line.kind === 'letter'
            ? <blockquote key={index} className="story-letter">{line.lines.map(text => <p key={text}>{text}</p>)}<footer>—— {line.signature}</footer></blockquote>
            : <Fragment key={index}>
              {shown[index - 1]?.kind !== 'say' && <p className="story-speaker"><strong>{employee.name}</strong> <LineTag /></p>}
              <p className="story-text">{line.text}</p>
            </Fragment>)}
          {ask && <p id={`${id}-ask`} className="story-ask"><strong>站长</strong> 怎么回？选一句。</p>}
        </div></div>
        {ask && <div className="story-options" role="group" aria-labelledby={`${id}-ask`}>{ask.options.map((option, index) => <button type="button" key={option.text} {...(index === 0 ? { 'data-story-next': true } : {})} onClick={() => go({ at: at + 1, picked: index })}>{option.text}<Icon name="arrowRight" /></button>)}</div>}
      </div>
    </div>
    <footer>
      {pages.length > 1 && <span className="story-count">{pages.map((_, index) => <i key={index} data-current={index === at} />)}{at + 1} / {pages.length}</span>}
      {at > 0 && <button type="button" onClick={() => go({ at: 0, picked: 0 })}><Icon name="refresh" />从头再看</button>}
      {!ask && <button type="button" className="primary" data-story-next onClick={onClose}>{scene.done}<Icon name="arrowRight" size={18} /></button>}
    </footer>
  </dialog>;
}
