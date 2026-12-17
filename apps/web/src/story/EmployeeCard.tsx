import { useEffect, useState } from 'react';
import { EmployeePortrait, useStill } from './EmployeePortrait';
import type { EmployeeState } from './employees';
import { LineTag } from './LineTag';
import { chatFor, reactionFor } from './lines';
import type { ReactionKey } from './lines';
import { StaffPicker } from './StaffPicker';
import { useEmployee } from './staff';

/** 闲聊说完，多久以后回到刚才的反应。 */
const CHAT_MS = 8000;

interface Props {
  /** 当前连接的模型名称。没连接传 null。她是谁和它没有关系，只用小字写出来。 */
  model: string | null;
  /** 现在该说的那句反应。只收登记过的键，不收文字。 */
  reaction?: ReactionKey | null;
  /** 没有反应时的样子，默认待机。 */
  state?: EmployeeState;
  /** 第一关用：还没选过员工时画剪影。别的关先由第一位顶上。 */
  vacant?: boolean;
  /** 放在右侧引导里用：宽度是固定的，窄窗口也不缩成头像。 */
  full?: boolean;
  /** 单独控制“减少动态效果”，预览页用；不传就跟着系统设置和页面的勾选。 */
  reduceMotion?: boolean;
}

/** 任务旁边的员工：人物，名字，正在用的模型，和一个气泡，一次一句。点她随机说一句闲聊。窄窗口只留头像。 */
export function EmployeeCard({ model, reaction = null, state = 'idle', vacant = false, full = false, reduceMotion }: Props) {
  const employee = useEmployee(vacant), still = useStill(reduceMotion);
  const key = !employee.id ? null : model ? reaction : 'staff/offline';
  // 闲聊只在同一位员工、同一句反应期间有效：来了新的反应，马上让位。
  const context = `${employee.id}|${key ?? ''}`;
  const [chat, setChat] = useState<{ text: string; context: string } | null>(null);
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    if (!chat) return;
    const timer = setTimeout(() => setChat(null), CHAT_MS);
    return () => clearTimeout(timer);
  }, [chat]);
  const chatting = chat?.context === context ? chat.text : null;
  const react = key && reactionFor(key, employee);
  const line = chatting ?? react?.text ?? null;
  const portrait = <EmployeePortrait key={employee.id} employee={employee} state={chatting ? 'talk' : react?.state ?? state} still={still} />;
  const talk = () => { const text = chatFor(employee, chat?.text ?? null); if (text) setChat({ text, context }); };
  return <div className="employee-card" data-employee={employee.id ?? 'nobody'} data-chatting={chatting !== null} data-full={full}>
    {employee.id
      ? <button type="button" className="employee-figure" aria-label={`和 ${employee.name} 聊一句`} title={`和 ${employee.name} 聊一句`} onClick={talk}>{portrait}</button>
      : <span className="employee-figure">{portrait}</span>}
    <div className="employee-side">
      <div className="employee-head">
        <p className="employee-name" title={employee.name}>{employee.id ? employee.name : '电话那头还没有人'}</p>
        {employee.id && <button type="button" className="employee-change" onClick={() => setChanging(true)}>换人 / 改名</button>}
      </div>
      <p className="employee-model">{employee.id ? model ? `正在用的模型：${model}` : '还没接上模型' : '接通电话线，就会有人打来应聘。'}</p>
      <div className="employee-says" role="status">{line && <p className="employee-bubble"><span>{line}</span> <LineTag /></p>}</div>
    </div>
    {changing && <StaffPicker change model={model} onClose={() => setChanging(false)} />}
  </div>;
}
