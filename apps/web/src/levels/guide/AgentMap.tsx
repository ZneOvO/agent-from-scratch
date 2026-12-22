import './agent-map.css';

/** Agent 是什么（清单第 6 条）。文字照抄 docs/plans/browser-only/guide-popups-spec.md 第六节，要改先改那里。 */
const PARTS = [['接上模型', '听得懂话，会回答'], ['递对消息', '知道自己是谁，记得前面聊过什么'], ['会用工具', '能去查资料'], ['自己转圈', '看完一份，知道还要再查哪份，办完才停']] as const;
const BUILT = [
  '第一块搭好了：她听得懂话，会回答。离 Agent 还差三块。',
  '第二块搭好了：她知道自己是谁，也接得上前面的话。还差两块。',
  '第三块搭好了：她会提出要查什么，程序替她去取。还差最后一块。',
  '四块都齐了。看完一份，自己决定还要不要再查，办完才停：这就是 Agent。',
] as const;

/** 四格图，一关一格。lit 是亮到第几格。 */
function AgentMap({ lit }: { lit: number }) {
  return <ol className="agent-map">{PARTS.map(([title, text], index) => <li key={title} data-lit={index < lit}><small>第 {index + 1} 关</small><strong>{title}</strong><span>{text}</span></li>)}</ol>;
}
/** 第一关开场信之后的那一页。 */
export function AgentPage() {
  return <div className="agent-page">
    <p>您平时用的聊天 AI，问一句答一句。Agent 是能把一件事办完的 AI：自己去查资料，看完再想下一步，办好了才回您。</p>
    <p>前四关就是把它一块一块搭出来。这一关搭第一块。</p>
    <AgentMap lit={1} />
  </div>;
}
/** 前四关通关时放在完成弹窗里：搭好几块亮几块。level 从 1 数。 */
export function AgentProgress({ level }: { level: number }) {
  return BUILT[level - 1] ? <section className="agent-progress"><h3>离 Agent 还有多远</h3><p>{BUILT[level - 1]}</p><AgentMap lit={level} /></section> : null;
}
