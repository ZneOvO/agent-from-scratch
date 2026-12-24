// 第九关的确认卡：运行停在“询问”时，在会话页的运行记录上方弹出。细案第七节“三种结果”、第八节“会话页”。
// 三个按钮“允许这一次”“拒绝”“以后都允许”。询问是规则要问的，卡上没有“以后都允许”，写一句去改那条规则。
import { PERMISSION_ANSWER_LABEL, permissionRuleText, ruleAskNote } from '@agent-learning/contracts';
import type { PermissionAnswer, PermissionQuestion } from '@agent-learning/contracts';
import './permissions-panel.css';

export interface PermissionCardProps {
  question: PermissionQuestion;
  /** 点了按钮。按完到运行接着走之间，按钮先锁住。 */
  onAnswer(answer: PermissionAnswer): void;
  busy?: boolean;
}
export function PermissionCard({ question, onAnswer, busy = false }: PermissionCardProps) {
  return <section className="permission-card" role="alertdialog" aria-label={question.helper ? `帮手「${question.helper}」在等您决定` : '她在等您决定'} aria-describedby={`permission-${question.toolCallId}`}>
    <p className="permission-card-question" id={`permission-${question.toolCallId}`}><strong>{question.text}</strong></p>
    {question.rule && <p className="permission-card-note">{question.helper && question.helperRule ? `这是帮手「${question.helper}」卡上的规则‘${permissionRuleText(question.rule)}’要问的，不想每次都问就去帮手页改这条规则。` : ruleAskNote(question.rule)}</p>}
    <div className="actions">
      <button type="button" className="primary" disabled={busy} onClick={() => onAnswer('once')}>{PERMISSION_ANSWER_LABEL.once}</button>
      <button type="button" disabled={busy} onClick={() => onAnswer('deny')}>{PERMISSION_ANSWER_LABEL.deny}</button>
      {question.alwaysRule && <button type="button" disabled={busy} onClick={() => onAnswer('always')}>{PERMISSION_ANSWER_LABEL.always}</button>}
    </div>
    {question.alwaysRule && <p className="permission-card-note">{question.helper ? <>点“{PERMISSION_ANSWER_LABEL.always}”会给帮手「{question.helper}」的卡加一条规则：{permissionRuleText(question.alwaysRule)}。这次运行接下来就照它办，运行结束后写进这张帮手卡，帮手页里能看到；她的权限策略不变。</> : <>点“{PERMISSION_ANSWER_LABEL.always}”会加一条规则：{permissionRuleText(question.alwaysRule)}。这次运行接下来就照它办，权限页里也能看到。</>}</p>}
    {question.helper && <p className="permission-card-note">别的帮手接着干；她要等这一批都交回，所以也在等。</p>}
    <p className="permission-card-note">等您的时间不算进运行时长。现在点“停止”，这一条不会执行。</p>
  </section>;
}
