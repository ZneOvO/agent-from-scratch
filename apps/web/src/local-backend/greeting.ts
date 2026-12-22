// 第一关任务 1：用刚接好的连接，真的打一次招呼（level-01-redesign-spec.md 第四节）。
// 只发一条很短的消息，不经过画布：不存运行记录，不进聊天记录，也不参加核对。
import { INITIAL_LEVEL_LIMITS } from '@agent-learning/contracts';
import type { CredentialAuthorization, Diagnostic, LimitSpec } from '@agent-learning/contracts';
import type { IntegrationHost } from '../../../../packages/integrations/src';
import { IntegrationFault } from '../../../../packages/integrations/src';
import { GREETING } from '../credentials/greeting';
import type { GreetingResult } from '../credentials/greeting';
import type { LocalConnection } from './connection-schema';

/** 一句招呼用不了几个字；多留一些给会先想一想的模型。一分钟没有动静就不等了，页面这时是锁着的。 */
const LIMITS: LimitSpec = { ...INITIAL_LEVEL_LIMITS['connect-model'], maxOutputTokens: 4096, modelTimeoutMs: 60_000 };
/** 回复要存进草稿、摘在引导里，太长就只留前面这么多字。 */
const REPLY_LIMIT = 200;
const problem = (code: string, message: string): Diagnostic => ({ code, message, source: 'provider', severity: 'error', path: [], retryable: true });
const shortened = (text: string) => { const characters = [...text]; return characters.length > REPLY_LIMIT ? `${characters.slice(0, REPLY_LIMIT).join('')}…` : text; };

export async function greet({ host, sessionId, authorization, connection, signal }: { host: IntegrationHost; sessionId: string; authorization: CredentialAuthorization; connection: LocalConnection; signal: AbortSignal }): Promise<GreetingResult> {
  const { bindingId } = authorization, id = `greeting-${crypto.randomUUID()}`;
  try {
    const { message } = await host.forRun(sessionId, [authorization]).model.callModel(
      { bindingId, kind: 'model', endpoint: connection.endpoint, model: connection.model, options: connection.options },
      { bindingId, messages: [{ role: 'user', content: GREETING }], maxOutputTokens: LIMITS.maxOutputTokens, tools: [], requiredCapabilities: [] },
      { sessionId, runId: id, agentId: id, activationId: id, signal, limits: LIMITS, emitDelta() {}, recordCall() {} },
    );
    const reply = (message.content ?? '').trim();
    return reply ? { ok: true, reply: shortened(reply), model: connection.model } : { ok: false, diagnostics: [problem('GREETING_EMPTY', '接通了，可是模型一个字都没有回。')] };
  } catch (error) {
    // 服务商的原话已经在适配器里去掉了 key。别的意外只说没打通，不把内部的错误文字带出来。
    return { ok: false, diagnostics: [error instanceof IntegrationFault ? error.diagnostic : problem('GREETING_FAILED', '这次没有打通，请再试一次。')] };
  }
}
