import { useId } from 'react';
import type { Ref } from 'react';
import { DialogHeader } from '../ui/DialogHeader';
import { Icon } from '../ui/Icon';
import './current-task.css';

interface Props {
  ref: Ref<HTMLDialogElement>;
  value: string;
  disabled: boolean;
  readOnly: boolean;
  example?: { text: string; url: string } | undefined;
  change(text: string): void;
  close(): void;
}

/** 通关后从输入组件打开。编辑时已经更新草稿，关窗不会运行。 */
export function LetterEditor({ ref, value, disabled, readOnly, example, change, close }: Props) {
  const id = useId();
  return <dialog ref={ref} className="task-settings-dialog ui-dialog station-dialog letter-editor" aria-labelledby={`${id}-title`}
    onCancel={event => { event.preventDefault(); close(); }}>
    <DialogHeader id={`${id}-title`} icon="pencil" title="写自己的信" close={close} />
    <div data-settings="input">
      <div className="letter-caption">
        <label htmlFor={id}>您的信</label>
        <span>{[...value].length} 字</span>
      </div>
      <textarea id={id} aria-label="您的信" className="station-field" rows={5} disabled={disabled} readOnly={readOnly}
        placeholder={example ? `例如：${example.text}` : '想问什么都行，例如：怎么把信写得让奶奶一看就笑？'}
        value={value} onChange={event => change(event.target.value)} aria-describedby={`${id}-hint`} />
      <div id={`${id}-hint`}>
        {example && <p>这一关的出口只放取回的资料。信里写上资料的网址，她才会去取，例如 {example.url}</p>}
        <p>写好就关掉，点“运行”寄出去。<strong>每运行一次都会花钱。</strong></p>
      </div>
    </div>
    <footer>
      <button type="button" disabled={disabled || readOnly || !value} onClick={() => change('')}><Icon name="undo" />换回客人的信</button>
      <button type="button" className="primary" onClick={close}>写好了<Icon name="check" size={18} /></button>
    </footer>
  </dialog>;
}
