import { SessionApiFailure } from './session-client';

export interface SessionFeedback { code: string; reason: string; next: string; action: 'organize' | 'query' | 'recover' | 'rebind' | 'retrySave' | null; technical: string }
export function sessionFeedback(value: unknown): SessionFeedback {
  const raw = value instanceof Error ? value.message : typeof value === 'string' ? value : '操作未完成';
  const code = value instanceof SessionApiFailure ? value.detail.code : raw.match(/(?:SESSION|CREDENTIAL|BINDING)_[A-Z_]+/)?.[0] ?? 'SESSION_OPERATION_FAILED';
  const technical = value instanceof SessionApiFailure ? JSON.stringify({ code, status: value.status, commandId: value.detail.commandId, diagnostics: value.detail.diagnostics }, null, 2) : raw;
  const result = (reason: string, next: string, action: SessionFeedback['action']): SessionFeedback => ({ code, reason, next, action, technical });
  if (/credential.*generation|generation.*changed|CREDENTIAL|BINDING_GENERATION/i.test(raw)) return result('模型连接换过了，原来的运行不能接着用。', '到“接线”重新连接模型，再到“已发送的输入”里选一条继续。文字和对话都还在。', 'rebind');
  if (code === 'SESSION_QUEUE_FULL') return result('等着处理的输入太多了，这条没发出去。', '到“已发送的输入”撤回不需要的，再重新发送。', 'organize');
  if (code === 'SESSION_SCOPE') return result('找不到这个会话或这条输入，可能已经删掉了。', '先刷新会话状态。你写的文字还在。', 'recover');
  if (code === 'SESSION_INPUT_UNCONFIRMED' || code === 'SESSION_COMMAND_CONFLICT') return result('还不确定上一条输入有没有发出去。', '先查一下结果，确认之前不要删除或重复发送。', 'query');
  if (code === 'SESSION_INPUT_CONSUMED' || code === 'SESSION_REVISION_CONFLICT') return result('这条输入已经被读取或改过了，这次修改没用上。', '看一下它现在的状态。你改的文字还留着，可以复制后重新发一条。', 'organize');
  if (code === 'SESSION_RUN_ENDED') return result('这次运行已经结束了，操作没能用上。', '刷新会话状态。保存好之后，可以在“已发送的输入”里选一条继续运行。', 'recover');
  if (['SESSION_SAVE_FAILED', 'SESSION_SAVE_TIMEOUT', 'SESSION_SAVE_ACK'].includes(code)) return result('运行结果还没保存好，已暂停。', '请先别关页面，只重试保存，不会重新运行。', 'retrySave');
  if (code === 'SESSION_NOT_SAVED') return result('作品还没保存好，暂时不能评测。', '先完成并保存练习卷和自测卷。', 'organize');
  if (code === 'SESSION_EVIDENCE_INVALID') return result('这份作品的运行记录对不上，不能拿去评测。', '重新运行一次，让模型重新读教程。', 'organize');
  if (code === 'SESSION_OTHER_TAB') return result('另一个标签页正在运行第五关的任务，这个页面现在不能操作。', '到那个标签页继续。等它运行结束，或者把它关掉以后，这个页面会自动跟上。', null);
  if (/SESSION_(REQUEST_TIMEOUT|CONNECTION|LEASE|HTTP)|network|fetch|lost|timeout|连接/i.test(raw)) return result('连接断了，不确定刚才的操作有没有完成。', '先刷新会话状态，不要重复开始运行或重复发送。', 'recover');
  if (code === 'SESSION_WORKSPACE_ACTIVE') return result('还有运行没结束，或者结果正在保存，现在不能这样做。', '等它完成，或者点“停止”，再刷新会话状态。', 'recover');
  return result(/[㐀-鿿]/.test(raw) ? raw.replace(/(?:SESSION|CREDENTIAL|BINDING)_[A-Z_]+[：: ]*/g, '') : '操作没完成。你的输入和对话都还在。', '刷新会话状态再试一次，不会自动重复发送。', 'recover');
}
