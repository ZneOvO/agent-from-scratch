// “现在”：下次运行会带上的内容，和一共多少。右边的“上下文”和引导里说的“这一份约占多少”都从这里来，两处的数才一样。
import { ModelRequestSchema } from '@agent-learning/contracts';
import type { SessionArchive } from '@agent-learning/contracts';
import { withoutReasoning } from '../../../context/context-usage';
import type { ContextCall } from '../../../context/ContextView';
import type { SessionContextStatus } from '../../../local-backend/context-status';

/** 系统提示和工具定义沿用最近一次调用的。 */
export function contentNow(archive: SessionArchive, status: Pick<SessionContextStatus, 'messages' | 'usedTokens'>): NonNullable<ReturnType<ContextCall['read']>> {
  const last = archive.evidence.filter(item => item.envelope.payload.kind === 'request').map(item => ModelRequestSchema.safeParse(item.content.request)).findLast(item => item.success)?.data;
  const messages = [...last?.messages.filter(message => message.role === 'system') ?? [], ...status.messages];
  // 上一次的真实用量量的就是现在这份上下文时才用它；刚压缩完就只能估。
  // 已用量存下来时就去掉了思考，这里只把消息里的思考去掉，不能再减一遍。
  const plain = withoutReasoning({ request: { messages, tools: last?.tools ?? [] }, usage: null, firstRequest: { messages } });
  return { ...plain, usage: status.usedTokens === null ? null : { inputTokens: status.usedTokens, outputTokens: null, totalTokens: null }, lastSent: last ?? null };
}
