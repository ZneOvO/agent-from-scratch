// “重走这一关”：顶栏上的按钮，和点了以后先问一句的弹窗。怎么换回开头由页面外壳做（WorkspaceApp），这里只管问和说清楚。
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ApiFailure } from '../api/client';
import { sessionFeedback } from '../api/session-feedback';
import { CenterDialog } from '../ui/CenterDialog';
import { Icon } from '../ui/Icon';
import './restart-level.css';

export const RESTART_LEVEL = '重走这一关';
export interface RestartLevelOptions {
  /** 现在开着的这一关。还没打开、入场教学还没读完，是 null：没有可重走的。 */
  level: { readonly id: string; /** 例如“第 3 关 · 调用工具”。 */ readonly name: string; readonly passed: boolean; /** 前四关，在画布上搭。 */ readonly canvas: boolean; /** 另外还会清掉的几样。 */ readonly losses: readonly string[] } | null;
  /** 正在运行或者正在存，现在不能重走。 */
  locked: boolean;
  /** 演示里没有自己的模型连接，不用提。 */
  demo: boolean;
  /** 换回开头。没做成就抛错。 */
  restart(levelId: string): Promise<void>;
}
function why(error: unknown): string {
  if (error instanceof ApiFailure) return error.message;
  const { code, reason, next } = sessionFeedback(error);
  return code !== 'SESSION_OPERATION_FAILED' ? `${reason}${next}` : error instanceof Error && /[㐀-鿿]/.test(error.message) ? error.message : '没有换回开头，请再试一次。';
}
export function useRestartLevel({ level, locked, demo, restart }: RestartLevelOptions): { button: ReactNode; dialog: ReactNode } {
  const [asking, setAsking] = useState<string | null>(null), [working, setWorking] = useState(false), [trouble, setTrouble] = useState('');
  const close = () => { if (!working) { setAsking(null); setTrouble(''); } };
  const go = async (levelId: string) => {
    setWorking(true); setTrouble('');
    try { await restart(levelId); setAsking(null); } catch (error) { setTrouble(why(error)); } finally { setWorking(false); }
  };
  const losses = level && [...level.canvas ? ['画布上现在搭的方案', '做到第几个任务，看到的运行结果'] : ['这一关改过的接线和设置', '做到第几个任务', '这一关的全部会话和评测记录'], ...level.losses];
  const kept = level && [...level.passed ? ['“已通关”的标记，后面的关照样能进'] : [], ...level.passed && level.canvas ? ['上次通过的方案，在“运行结果”里能恢复'] : [], ...demo ? [] : ['模型连接和填好的 key']];
  return {
    button: level && <button type="button" className="restart-level" disabled={locked || working} title={locked ? '正在运行或保存，等它结束再点' : '回到这一关刚开始的样子，从第一个任务重新走'} onClick={() => setAsking(level.id)}><Icon name="toStart" size={14} />{RESTART_LEVEL}</button>,
    dialog: level && asking === level.id && <CenterDialog className="restart-dialog" icon="toStart" kicker={level.name} title={`${RESTART_LEVEL}？`} close={close}
      actions={<><button type="button" className="primary" disabled={working || locked} onClick={() => { void go(level.id); }}>{working ? '正在换回开头…' : '从头开始'}</button><button type="button" data-autofocus disabled={working} onClick={close}>先不了</button></>}>
      <p>这一关会回到刚进来时的样子，从第一个任务重新走。</p>
      <section data-kind="lost"><h3>会清掉，找不回来</h3><ul>{losses!.map(text => <li key={text}>{text}</li>)}</ul></section>
      {kept!.length > 0 && <section data-kind="kept"><h3>会留着</h3><ul>{kept!.map(text => <li key={text}>{text}</li>)}</ul></section>}
      {trouble && <p role="alert">{trouble}</p>}
    </CenterDialog>,
  };
}
