// 员工和剧情的预览页，只在开发时打开：/story-preview.html。正式构建里没有它。
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../style.css';
import './preview.css';
import { setReduceMotion } from '../../ui/motion';
import { ModelReply } from '../../components/ModelReply';
import { EmployeeCard, StaffPicker, StaffProvider, StoryDialog, createStaffStore, createStorySeen, useScene } from '../index';
import type { SceneKey } from '../index';
import { EmployeePortrait, useStill } from '../EmployeePortrait';
import { EMPLOYEE_STATES, allEmployees, employeeFor } from '../employees';
import type { EmployeeState } from '../employees';
import { REACTION_KEYS, SCENE_KEYS, reactionFor, sceneFor } from '../lines';
import type { ReactionKey } from '../lines';
import { useEmployee, useStaffStore } from '../staff';

const stateNames: Record<EmployeeState, string> = { idle: '待机', talk: '说话', work: '干活', full: '桌子满了', tidy: '整理', happy: '高兴', confused: '困惑' };
const seenKey = 'agent-learning-story-seen-preview';
const staffStore = createStaffStore('agent-learning-staff-preview');
function pickerRoute(): 'hire' | 'change' | null {
  return location.hash === '#staff' ? 'hire' : location.hash === '#change' ? 'change' : null;
}

function SceneButton({ scene, seen, reduceMotion }: { scene: SceneKey; seen: ReturnType<typeof createStorySeen>; reduceMotion: boolean }) {
  // 预览页里不自动弹，几段会叠在一起。
  const view = useScene(scene, { seen, ready: false }), employee = useEmployee(false);
  return <><button type="button" onClick={view.replay}>{sceneFor(scene, employee).title}</button>
    {view.open && <StoryDialog scene={scene} vacant={scene === 'level-01/opening'} reduceMotion={reduceMotion} onClose={view.close} />}</>;
}

function Preview() {
  const [model, setModel] = useState<string | null>('deepseek-flash');
  const [reaction, setReaction] = useState<ReactionKey | null>('level-06/start');
  const [picking, setPicking] = useState(pickerRoute);
  useEffect(() => {
    const sync = () => setPicking(pickerRoute());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const reduceMotion = useStill();
  const [{ seen, visit }, restart] = useState(() => ({ seen: createStorySeen(seenKey), visit: 0 }));
  const store = useStaffStore(), employee = useEmployee(false);
  return <main className="story-preview">
    <h1>员工和剧情预览</h1>
    <div className="preview-controls">
      <div role="group" aria-label="员工">{allEmployees().map(item => <button type="button" key={item.id} aria-pressed={employee.id === item.id} onClick={() => store.set({ id: item.id!, name: '' })}>{item.name}</button>)}</div>
      <button type="button" onClick={() => setPicking('hire')}>打来应聘</button>
      <label>模型名称 <input value={model ?? ''} placeholder="没连接" onChange={event => setModel(event.target.value || null)} /></label>
      <label><input type="checkbox" checked={reduceMotion} onChange={event => setReduceMotion(event.target.checked)} /> 减少动态效果</label>
    </div>
    {picking && <StaffPicker key={picking} model={model} change={picking === 'change'} onClose={() => setPicking(null)} />}

    <h2>在任务旁边</h2>
    <div className="preview-pair">
      <div className="preview-task">
        <EmployeeCard model={model} reaction={reaction} reduceMotion={reduceMotion} />
        <div className="preview-task-card"><strong>当前任务</strong><p>第 1 轮 · 看懂上下文</p></div>
      </div>
      <div className="preview-reply"><ModelReply label="模型的回复" text={'昨晚 22:05，**山脚线**最先断开。\n\n- 02:35 三条线路全部恢复'} /></div>
    </div>
    <div className="preview-reactions" role="group" aria-label="干活时的反应">
      <button type="button" aria-pressed={reaction === null} onClick={() => setReaction(null)}>没有反应</button>
      {REACTION_KEYS.map(key => <button type="button" key={key} aria-pressed={reaction === key} onClick={() => setReaction(key)}>{reactionFor(key, employee)?.text}</button>)}
    </div>

    <h2>剧情对话框</h2>
    <div className="preview-reactions">
      {SCENE_KEYS.map(scene => <SceneButton key={scene} scene={scene} seen={seen} reduceMotion={reduceMotion} />)}
    </div>

    <h2>进关时自动放一次</h2>
    <AutoScene key={visit} seen={seen} reduceMotion={reduceMotion} reset={() => { try { localStorage.removeItem(seenKey); } catch { /* 预览页，存不了就算了。 */ } restart({ seen: createStorySeen(seenKey), visit: visit + 1 }); }} />

    <h2>七个状态</h2>
    <div className="preview-states">
      {[...allEmployees(), employeeFor(null)].map(item => <div key={item.name} className="preview-row">
        <strong>{item.id ? item.name : '剪影'}</strong>
        {EMPLOYEE_STATES.map(state => <figure key={state}><EmployeePortrait employee={item} state={state} still={reduceMotion} /><figcaption>{stateNames[state]}</figcaption></figure>)}
      </div>)}
    </div>

    <h2>每人自己的台词</h2>
    <div className="preview-pair">
      {allEmployees().map(item => <div key={item.name} className="preview-lines"><h3>{item.name}</h3><h4>自我介绍</h4><ol>{sceneFor('employee/intro', item).steps.map(step => step.kind === 'say' && <li key={step.text}>{step.text}</li>)}</ol><h4>闲聊</h4><ol>{item.chats.map(text => <li key={text}>{text}</li>)}</ol></div>)}
    </div>
  </main>;
}

function AutoScene({ seen, reduceMotion, reset }: { seen: ReturnType<typeof createStorySeen>; reduceMotion: boolean; reset(): void }) {
  const [entered, enter] = useState(false), view = useScene('level-06/opening', { seen, ready: entered });
  return <div className="preview-reactions">
    <button type="button" onClick={() => enter(true)}>进入第六关</button>
    <button type="button" onClick={view.replay}>重看开场</button>
    <button type="button" onClick={reset}>清掉“看过”的记录</button>
    <span>{seen.has('level-06/opening') ? '记录：看过了，进关不再弹' : '记录：还没看过'}</span>
    {view.open && <StoryDialog scene="level-06/opening" reduceMotion={reduceMotion} onClose={view.close} />}
  </div>;
}

createRoot(document.getElementById('root')!).render(<StaffProvider store={staffStore}><Preview /></StaffProvider>);
