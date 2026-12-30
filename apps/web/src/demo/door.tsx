// 进出演示的门口：进去之前提醒 key 会没，出来之前问要不要带走，回来以后把带来的放好。
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ApiClient } from '@agent-learning/contracts';
import { endpointOrigin } from '../local-backend/endpoint-policy';
import { StaffName, createStaffStore } from '../story';
import type { StaffStore } from '../story';
import { useExit } from '../ui/motion';
import { DialogHeader } from '../ui/DialogHeader';
import type { PageBridge } from '../workspace/page-bridge';
import type { CanvasWorkspaceStore } from '../workspace/canvas-store';
import { carriedDraft, carryFate, dropCarry, readCarry, wantCarry } from './carry';
import type { CarriedLevel, CarryFate } from './carry';
import { DEMO_STORAGE } from './entry';
import type { DemoEntry } from './entry';

/** 进出演示和一次性说明共用的小窗。 */
export function Door({ title, close, onClose, children, actions }: { title: string; close: string; onClose(): void; children: ReactNode; actions: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null), leaving = useExit(dialog), id = useId();
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null, modal = dialog.current;
    modal?.showModal(); modal?.querySelector<HTMLElement>('footer .primary')?.focus();
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={leaving} className="demo-door ui-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose(); }}>
    <DialogHeader id={id} icon="folder" title={title} close={onClose} closeLabel={close} />
    <div className="demo-door-body">{children}</div>
    <footer>{actions}</footer>
  </dialog>;
}
const built = ({ graph }: CarriedLevel) => `${graph.nodes.length} 个组件、${graph.edges.length} 根线`;

export interface DoorOptions {
  demo: DemoEntry | undefined; api: ApiClient; bridge: PageBridge | undefined;
  /** 关卡 ID 对应的说法，例如“第 1 关 · 连接模型”。 */
  levelName(levelId: string): string;
  /** 换页面。只给测试换掉。 */
  leave?(href: string): void;
}
/** 点“看演示”和“退出演示”以后该问什么。 */
export function useDemoDoor({ demo, api, bridge, levelName, leave = href => { location.assign(href); } }: DoorOptions): { entry: DemoEntry | undefined; dialog: ReactNode } {
  const [asking, setAsking] = useState<{ href: string; carry: ReturnType<typeof readCarry> } | null>(null);
  if (!demo) return { entry: undefined, dialog: null };
  const go = (href: string) => {
    if (demo.active) { const carry = readCarry(); if (carry) setAsking({ href, carry }); else leave(href); return; }
    // 连着模型，又没有记住这家的连接：换了页面 key 就没了。
    void (async () => {
      const bound = (await api.getSession()).credentials.filter(item => item.state === 'bound'), saved = await bridge?.listConnections() ?? [];
      return bound.length > 0 && !bound.every(item => saved.some(connection => endpointOrigin(connection.endpoint) === endpointOrigin(item.origin)));
    })().catch(() => false).then(forgets => { if (forgets) setAsking({ href, carry: null }); else leave(href); });
  };
  const close = () => setAsking(null), entry = { ...demo, go };
  if (!asking) return { entry, dialog: null };
  if (!asking.carry) return { entry, dialog: <Door title="回来以后要重新填 key" close="先不去" onClose={close} actions={<button type="button" className="primary" onClick={() => leave(asking.href)}>去看演示</button>}>
    <p>你连着模型，但是没有勾“记住连接”。演示会换一个页面，回来以后要重新粘贴一次 API key。画布和进度都还在。</p>
  </Door> };
  const staff = createStaffStore(DEMO_STORAGE.staff).get(), answer = (wanted: boolean) => { wantCarry(wanted); leave(asking.href); };
  return { entry, dialog: <Door title="把演示里搭好的带走吗？" close="继续看演示" onClose={close} actions={<><button type="button" className="primary" onClick={() => answer(true)}>带走</button><button type="button" onClick={() => answer(false)}>不带，直接退出</button></>}>
    <ul>{Object.entries(asking.carry.levels).map(([id, level]) => <li key={id}><strong>{levelName(id)}</strong><span>{built(level)}</span></li>)}
      {staff && <li><strong>员工</strong><span><StaffName choice={staff} /></span></li>}</ul>
    <p>成绩和运行记录不带走。回去以后用自己的 key 连接模型，跟着引导接着做。通过最后一个任务就算通关。</p>
  </Door> };
}

interface Arrival { levelId: string; carried: CarriedLevel; fate: CarryFate }
export interface CarryInOptions {
  /** 只在学习页面里用。演示里不收东西。 */
  active: boolean;
  store: CanvasWorkspaceStore; staff: StaffStore;
  levelName(levelId: string): string;
  passed(levelId: string): Promise<boolean>;
  /** 草稿换过了，画布要重新读一遍。 */
  changed(): void;
}
/** 回到学习页面：空着的关直接放进去，已经搭了东西的先问，通关了的不动。 */
export function useCarryIn(options: CarryInOptions): { receive(workspaceId: string, asked?: boolean): Promise<void>; dialog: ReactNode; notice: ReactNode } {
  const [asking, setAsking] = useState<{ workspaceId: string; arrivals: Arrival[] } | null>(null), [swap, setSwap] = useState<readonly string[]>([]), [notice, setNotice] = useState('');
  const place = async (workspaceId: string, arrivals: readonly Arrival[]) => {
    if (!arrivals.length) return;
    for (const { levelId, carried } of arrivals) await options.store.save(workspaceId, levelId, carriedDraft(carried, levelId, await options.store.load(workspaceId, levelId)));
    const hired = createStaffStore(DEMO_STORAGE.staff).get(); if (hired && !options.staff.get()) options.staff.set(hired);
    dropCarry(arrivals.map(item => item.levelId)); options.changed();
    setNotice('演示里搭好的已经放进来了。用自己的 key 连接模型，跟着右边的引导接着做。');
  };
  /** `asked` 表示是从课程目录里点的；不然只收退出时说了“带走”的。 */
  const receive = async (workspaceId: string, asked = false) => {
    const record = options.active ? readCarry() : null; if (!record || !asked && !record.wanted) return;
    wantCarry(false);
    const arrivals = await Promise.all(Object.entries(record.levels).map(async ([levelId, carried]): Promise<Arrival> => ({ levelId, carried, fate: carryFate(await options.passed(levelId), await options.store.load(workspaceId, levelId)) })));
    dropCarry(arrivals.filter(item => item.fate === 'keep').map(item => item.levelId));
    await place(workspaceId, arrivals.filter(item => item.fate === 'place'));
    const ask = arrivals.filter(item => item.fate === 'ask');
    setSwap([]); setAsking(ask.length ? { workspaceId, arrivals: ask } : null);
    if (arrivals.every(item => item.fate === 'keep')) setNotice('你自己这边已经通关了，演示里搭的没有放进来。');
  };
  const close = () => setAsking(null);
  return {
    receive,
    notice: notice && <p className="app-notice" role="status"><span className="app-notice-text">{notice}</span><button type="button" onClick={() => setNotice('')}>知道了</button></p>,
    dialog: asking && <Door title="演示里搭的，要换进来吗？" close="关闭" onClose={close} actions={<button type="button" className="primary" onClick={() => { const chosen = asking.arrivals.filter(item => swap.includes(item.levelId)); close(); void place(asking.workspaceId, chosen).catch(() => setNotice('没有放进来：浏览器没有保存成功。你原来的方案没有变，可以从课程目录里再试一次。')); }}>{swap.length ? '换进来' : '留着现在的'}</button>}>
      <p>这里已经有你自己搭的方案，所以默认留着。换了也能换回来：在“运行结果”里点“换回带走以前的方案”。</p>
      <ul>{asking.arrivals.map(({ levelId, carried }) => <li key={levelId}><strong>{options.levelName(levelId)}</strong><span>演示里的：{built(carried)}</span><label><input type="checkbox" checked={swap.includes(levelId)} onChange={event => setSwap(event.target.checked ? [...swap, levelId] : swap.filter(id => id !== levelId))} />换成演示里的</label></li>)}</ul>
    </Door>,
  };
}
