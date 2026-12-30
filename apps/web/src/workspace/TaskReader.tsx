import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { useExit } from '../ui/motion';
import { DialogHeader } from '../ui/DialogHeader';

export function TaskReader({ title, context, goal, input, requirements, expected, hint, actions, onClose }: {
  title: string; context: string; goal: string; input: ReactNode; requirements: readonly string[];
  expected: unknown; hint: string; actions: ReactNode; onClose(): void;
}) {
  const id = useId(), dialog = useRef<HTMLDialogElement>(null), leaving = useExit(dialog);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return <dialog className="task-reader ui-dialog" ref={leaving} aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]')];
      const start = items[0], end = items.at(-1);
      if (event.shiftKey && document.activeElement === start) { event.preventDefault(); end?.focus(); }
      if (!event.shiftKey && document.activeElement === end) { event.preventDefault(); start?.focus(); }
    }}>
    <DialogHeader id={id} kicker={context} title={title} close={onClose} autoFocus closeLabel="返回画布" />
    <div className="task-reader-body" tabIndex={0} aria-label="任务内容和完成条件">
      <section><h3>要做什么</h3><p>{goal}</p></section>
      <section><h3>这次的问题</h3>{input}</section>
      <section className="current-task-requirements"><h3>怎样算完成</h3><ol>{requirements.map(text => <li key={text}>{text}</li>)}</ol></section>
      {!!expected && Object.keys(expected).length > 0 && <section><h3>期望的结果</h3><pre data-task-expected>{JSON.stringify(expected, null, 2)}</pre></section>}
      <section><h3>下一步</h3><p>{hint}</p></section>
    </div>
    <footer>{actions}</footer>
  </dialog>;
}
