import { useEffect, useState } from 'react';
import { EmployeePortrait, useStill } from './EmployeePortrait';
import { employeeFor } from './employees';
import type { EmployeeState } from './employees';
import { chatFor, reactionFor } from './lines';
import type { ReactionKey } from './lines';

/** 闲聊说完，多久以后回到刚才的反应。 */
const CHAT_MS = 8000;

interface Props {
  /** 当前连接的模型名称。没连接传 null。 */
  model: string | null;
  /** 现在该说的那句反应。只收登记过的键，不收文字。 */
  reaction?: ReactionKey | null;
  /** 没有反应时的样子，默认待机。 */
  state?: EmployeeState;
  /** 单独控制“减少动态效果”，预览页用；不传就跟着系统设置和页面的勾选。 */
  reduceMotion?: boolean;
}

/** 任务卡上方的员工：约 96px 高，旁边一个气泡，一次一句。点她随机说一句闲聊。窄窗口只留头像。 */
export function EmployeeCard({ model, reaction = null, state = 'idle', reduceMotion }: Props) {
  const employee = employeeFor(model), still = useStill(reduceMotion);
  // 闲聊只在同一位员工、同一句反应期间有效：来了新的反应，马上让位。
  const context = `${employee.name}|${reaction ?? ''}`;
  const [chat, setChat] = useState<{ text: string; context: string } | null>(null);
  useEffect(() => {
    if (!chat) return;
    const timer = setTimeout(() => setChat(null), CHAT_MS);
    return () => clearTimeout(timer);
  }, [chat]);
  const chatting = chat?.context === context ? chat.text : null;
  // 还没连接模型时没有人在岗，也就没人说话。
  const react = reaction && employee.present ? reactionFor(reaction, employee) : null;
  const line = chatting ?? react?.text ?? null;
  const shown: EmployeeState = chatting ? 'talk' : react?.state ?? state;
  const portrait = <EmployeePortrait key={employee.name} employee={employee} state={shown} still={still} />;
  const talk = () => { const text = chatFor(employee, chat?.text ?? null); if (text) setChat({ text, context }); };
  return <div className="employee-card" data-employee={employee.id ?? 'other'} data-chatting={chatting !== null}>
    {employee.chats.length > 0
      ? <button type="button" className="employee-figure" aria-label={`和 ${employee.name} 聊一句`} title={`和 ${employee.name} 聊一句`} onClick={talk}>{portrait}</button>
      : <span className="employee-figure" title={employee.present ? employee.name : undefined}>{portrait}</span>}
    <div className="employee-side">
      <p className="employee-name" title={employee.name}>{employee.present ? employee.name : '员工还没到岗'}</p>
      <div className="employee-says" role="status">{line && <p className="employee-bubble"><span>{line}</span> <LineTag /></p>}</div>
    </div>
  </div>;
}

/** 台词都带这个标签，免得和模型的回复弄混。 */
export function LineTag() {
  return <small className="line-tag" title="台词是预先写好的，不是模型的回复">台词</small>;
}
