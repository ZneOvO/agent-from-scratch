// delegate 工具的适配器（第十关起用）。派活由运行引擎处理：它按帮手卡起帮手，帮手办完，再把交回的结果交给这里。
// 这里只记一次调用、把结果原样交回，这样她那次派活和别的工具一样有调用记录，会话保存和证据核对能对上。
// 没有运行引擎交来的结果就不是派活的正常路子，回一条错误。细案见 docs/plans/browser-only/level-10-spec.md 第六节。
import { DELEGATE_TOOL, DELEGATE_TOOL_VERSION, ToolBindingSchema, ToolInvocationSchema, type ToolAdapter, type ToolResult } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import { createCall } from './call';
import { fault, safeFailure } from './errors';

export function createDelegateAdapter(dependencies: { origin: 'real' | 'test'; credentials: Pick<TransportCredentials, 'redactor'>; writer: EvidenceWriter }): ToolAdapter {
  return { origin: dependencies.origin, async invokeTool(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'tool', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    try {
      if (!ToolBindingSchema.safeParse(binding).success || !ToolInvocationSchema.safeParse(request).success || binding.bindingId !== request.bindingId) throw fault('TOOL_BINDING_INVALID', 'solution', '工具请求与固定绑定不一致。', ['binding']);
      if (binding.tool !== DELEGATE_TOOL || binding.version !== DELEGATE_TOOL_VERSION || request.request.function.name !== binding.tool) throw fault('TOOL_UNSUPPORTED', 'unsupported_capability', '工具名称或版本未注册。', ['request', 'function', 'name']);
      if (context.delegation === undefined) throw fault('DELEGATE_NOT_ROUTED', 'configuration', '派活要由第十关的 Tool Use 交给帮手，不能单独调用。', ['binding']);
      // 帮手已经办完了，这里没有网络请求，只把结果原样交回。证据里存的那一份由 call 脱敏。
      call.sent();
      const result: ToolResult = { status: 'success', tool_call_id: request.request.id, callId: call.callId, value: structuredClone(context.delegation) };
      call.finish(result, 'success'); return result;
    } catch (error) {
      const failure = safeFailure(error, context.signal, redactor);
      const result: ToolResult = { status: 'error', tool_call_id: request.request.id, callId: call.callId, error: { ...failure, callId: call.callId } };
      call.finish(result, null, failure); return result;
    }
  } };
}
