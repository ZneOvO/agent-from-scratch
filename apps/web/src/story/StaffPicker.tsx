import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { playExit } from '../ui/motion';
import { EmployeePortrait, useStill } from './EmployeePortrait';
import { StoryDialog } from './StoryDialog';
import { DEFAULT_STAFF, allEmployees, employeeFor } from './employees';
import { preloadStaff } from './preload';
import { NAME_LIMIT, cleanName, useStaff, useStaffStore } from './staff';

interface Props {
  /** 当前连接的模型名称。写在小字里，说明回信的是谁。 */
  model: string | null;
  /** 已经有员工了，这次是换人或者改名：选完就关，不再放自我介绍。 */
  change?: boolean;
  /** 选好了、先不选、按 Esc，都走这里。 */
  onClose(): void;
}

/** 选一位员工，给她起名字。选完放她的自我介绍。 */
export function StaffPicker({ model, change = false, onClose }: Props) {
  const store = useStaffStore(), current = useStaff(), title = useId(), still = useStill();
  const [id, setId] = useState(current?.id ?? DEFAULT_STAFF.id), [name, setName] = useState(current?.name ?? '');
  const [introducing, setIntroducing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (introducing) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null, modal = dialog.current;
    modal?.showModal();
    modal?.querySelector<HTMLElement>('input[type=radio]:checked')?.focus();
    // 焦点要等弹窗关了才放得回去，所以退场的副本在关之前留。
    return () => { if (modal) playExit(modal); modal?.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, [introducing]);
  if (introducing) return <StoryDialog scene="employee/intro" onClose={onClose} />;
  const choose = () => {
    const typed = cleanName(name);
    store.set({ id, name: typed === employeeFor({ id, name: '' }).name ? '' : typed });
    if (change) onClose(); else setIntroducing(true);
  };
  return <dialog ref={dialog} className="staff-dialog ui-dialog" aria-labelledby={title} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id={title}>{change ? '换人，或者改个名字' : '电话响了，有人来应聘'}</h2><button type="button" onClick={onClose}>{change ? '关闭' : '等会儿再选'}</button></header>
    <form id={`${title}-form`} className="staff-body" onSubmit={event => { event.preventDefault(); choose(); }}>
        <div className="staff-cards" role="radiogroup" aria-label="选一位员工">{allEmployees().map(employee => <label key={employee.id} className="staff-card" data-selected={employee.id === id}>
          <input type="radio" name="staff" value={employee.id!} checked={employee.id === id} aria-label={`${employee.name}，${employee.trait}`} onChange={() => setId(employee.id!)} />
          <span className="staff-figure"><EmployeePortrait employee={employee} state={employee.id === id ? 'talk' : 'idle'} still={still} /></span>
          <strong>{employee.name}</strong><small>{employee.trait}</small><span className="staff-ring">“{employee.ring}”</span>
        </label>)}</div>
        <label className="staff-name"><span>叫什么？</span><input value={name} maxLength={NAME_LIMIT} autoComplete="off" spellCheck={false} placeholder={employeeFor({ id, name: '' }).name} onChange={event => setName(event.target.value)} /></label>
        <p className="staff-note">名字只用在台词里，空着就用默认名字。不管选谁，回信的都是您接上的模型{model ? `：${model}` : ''}。</p>
    </form>
    <footer><button type="submit" form={`${title}-form`} className="primary">{change ? '就这样' : '就是她了'}</button></footer>
  </dialog>;
}

/** 接通以后停一下，让人看清“已连接”，再响铃。 */
const RING_MS = 800;
/** 第一关用：第一次接通模型，就有人打来应聘。先不选也行，`ring` 随时再接。`hire` 给演示的“帮我做这一步”用：直接选第一位，用默认名字，自我介绍照常放。 */
export function useArrival({ model, ready }: { model: string | null; ready: boolean }): { open: boolean; ring(): void; hire(): void; dialog: ReactNode } {
  const store = useStaffStore(), staff = useStaff(), [shown, setShown] = useState<'picker' | 'intro' | null>(null), [rung, setRung] = useState(false), open = shown !== null;
  const vacant = !staff, still = useStill();
  useEffect(() => vacant ? preloadStaff(still) : undefined, [vacant, still]);
  const due = !staff && !rung && !open && ready && model !== null;
  useEffect(() => {
    if (!due) return;
    const timer = setTimeout(() => { setRung(true); setShown('picker'); }, RING_MS);
    return () => clearTimeout(timer);
  }, [due]);
  const close = () => setShown(null);
  return { open, ring: () => setShown('picker'), hire: () => { store.set({ id: DEFAULT_STAFF.id, name: '' }); setShown('intro'); }, dialog: shown === 'picker' ? <StaffPicker model={model} onClose={close} /> : shown ? <StoryDialog scene="employee/intro" onClose={close} /> : null };
}
