import { WorkspaceIcon } from './WorkspaceLayout';
export function CompletionReward({ fresh, identity, finalLevel, rewards, onContinue, onNext, onLog, onNavigation, onAnimationEnd, nextTitle }: {
  nextTitle?: string; fresh: boolean; identity?: string; finalLevel: boolean; rewards: string[]; onContinue: () => void; onNext?: () => void; onLog: () => void; onNavigation: () => void; onAnimationEnd: () => void;
}) {
  return <section className={`completion completion-reward${fresh ? ' celebrate' : ''}`} aria-label="通关奖励" data-completion={identity ?? 'saved-history'} data-fresh={fresh} onAnimationEnd={onAnimationEnd}>
    <span className="reward-mark"><WorkspaceIcon name="check" /></span><h3>{finalLevel ? '当前课程已完成！' : fresh ? '本关通关！' : '已通关 · 成绩已保存'}</h3>
    <p>你完成了本关挑战。被测方案与进度已保存。</p><p>已解锁组件：<strong>{rewards.join('、')}</strong></p>
    <div className="actions">{onNext && <button className="primary" onClick={onNext}>进入下一关：{nextTitle}</button>}<button onClick={onContinue}>继续尝试</button>{finalLevel && <><button onClick={onLog}>查看运行记录</button><button onClick={onNavigation}>返回课程目录</button></>}</div>
  </section>;
}
