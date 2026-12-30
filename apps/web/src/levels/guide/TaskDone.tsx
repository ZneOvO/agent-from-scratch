import type { ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { CenterDialog } from '../../ui/CenterDialog';
import { Postmark } from './Postmark';
import './task-done.css';

export { stampLines } from './Postmark';

/** 盖邮戳（动效第四层“完成时刻”）：任务完成盖小的，通关盖大的。只是画出来，读屏软件读标题就够了。 */
export function DoneStamp({ lines, big = false }: { lines: readonly string[]; big?: boolean }) {
  return <span className="done-stamp" data-big={big} aria-hidden="true"><Postmark lines={lines} level={big} /></span>;
}

export interface TaskDoneProps {
  /** “任务 2 完成”，或者“这一关通关了”。 */
  title: string;
  /** 邮戳上的字，一两行。 */
  stamp: readonly string[];
  /** 这一关最后一个任务：盖大邮戳。 */
  last: boolean;
  /** 放在最前面的一段，例如通关时“离 Agent 还有多远”。 */
  lead?: ReactNode;
  /** 这次的回信放大，没有就不放。 */
  reply?: ReactNode;
  replyTitle?: string;
  learned?: string | undefined;
  /** 前后对照，或者打开对照的按钮。 */
  compare?: ReactNode;
  /** 往下走的按钮，例如“下一个任务：工牌”。点一下就走，不用再去引导里点。blocked 是现在还进不去的原因。没有地方可去是 null，就只留“先留在这里看看”。 */
  onward: { label: string; run(): void; blocked?: string | null; busy?: boolean } | null;
  close(): void;
}

/**
 * 任务完成的中心弹窗（访谈记录意见 6）：要看的放中间。邮戳、这次的回信、学到了什么、前后对照。
 * 主按钮直接进下一个任务。想先看看就留下，同样的按钮在右边的引导里。
 */
export function TaskDoneDialog({ title, stamp, last, lead, reply, replyTitle = '这次的回信', learned, compare, onward, close }: TaskDoneProps) {
  return <CenterDialog icon="award" className="task-done-dialog" kicker={last ? '通关' : '任务完成'} title={title} close={close}
    actions={<>{onward?.blocked && <p className="task-done-blocked">{onward.blocked}</p>}<button type="button" onClick={close}>先留在这里看看</button>{onward && <button type="button" className="primary" data-autofocus disabled={Boolean(onward.blocked) || onward.busy} onClick={() => { close(); onward.run(); }}>{onward.label}<Icon name="arrowRight" /></button>}</>}>
    <div className="task-done">
      {stamp.length > 0 && <DoneStamp lines={stamp} big={last} />}
      {lead}
      {reply && <section className="task-done-reply"><h3>{replyTitle}</h3>{reply}</section>}
      {learned && <section className="task-done-learned"><h3>学到了</h3><p>{learned}</p></section>}
      {compare}
    </div>
  </CenterDialog>;
}
