import { DiagnosticSchema, type Diagnostic, type ErrorSource } from '@agent-learning/contracts';
import { jsonData, type Redactor } from './redaction';

export function diagnostic(code: string, source: ErrorSource, message: string, path: (string | number)[] = [], retryable = false): Diagnostic {
  return { code, source, message, path, retryable, severity: 'error' };
}

/** Never retains a third-party Error, body, request headers, URL or cause. */
export class IntegrationFault extends Error {
  constructor(readonly diagnostic: Diagnostic) { super(diagnostic.message); this.name = 'IntegrationFault'; }
}
export function fault(code: string, source: ErrorSource, message: string, path: (string | number)[] = [], retryable = false): IntegrationFault {
  return new IntegrationFault(diagnostic(code, source, message, path, retryable));
}
/** Only the application-owned AbortSignal is a trusted structured-reason channel. */
function abortDiagnostic(reason: unknown): Diagnostic | undefined {
  try {
    if (reason === null || typeof reason !== 'object') return undefined;
    const wrapped = Object.getOwnPropertyDescriptor(reason, 'diagnostic');
    const candidate: unknown = wrapped ? ('value' in wrapped ? wrapped.value : undefined) : reason;
    if (candidate === null || typeof candidate !== 'object') return undefined;
    const descriptors = Object.getOwnPropertyDescriptors(candidate);
    // Schema parsing must not evaluate injected accessors while inspecting an abort reason.
    if (Reflect.ownKeys(descriptors).some(key => typeof key !== 'string' || !('value' in descriptors[key]!))) return undefined;
    const value: Record<string, unknown> = Object.fromEntries(Object.entries(descriptors).map(([key, descriptor]) => [key, descriptor.value]));
    if (Array.isArray(value.path)) {
      const path = value.path;
      const entries = Object.getOwnPropertyDescriptors(path);
      if (Reflect.ownKeys(entries).some(key => !('value' in Object.getOwnPropertyDescriptor(path, key)!))) return undefined;
      value.path = Array.from({ length: path.length }, (_, index) => Object.getOwnPropertyDescriptor(path, String(index))?.value);
    }
    const parsed = DiagnosticSchema.safeParse(value);
    return parsed.success ? parsed.data : undefined;
  } catch { return undefined; }
}

function sanitizeFailure(value: Diagnostic, redactor?: Pick<Redactor, 'redact'>): Diagnostic {
  if (!redactor) return value;
  try { return DiagnosticSchema.parse(redactor.redact(jsonData(value))); }
  catch { return diagnostic('DIAGNOSTIC_REDACTION_FAILED', 'platform', '错误信息无法安全展示。'); }
}

export function safeFailure(error: unknown, signal?: AbortSignal, redactor?: Pick<Redactor, 'redact'>): Diagnostic {
  if (signal?.aborted) {
    return sanitizeFailure(abortDiagnostic(signal.reason) ?? diagnostic('CANCELLED', 'cancellation', '请求已停止；已发送的用量可能仍计费。'), redactor);
  }
  if (error instanceof IntegrationFault) return sanitizeFailure(error.diagnostic, redactor);
  return diagnostic('NETWORK_INTERRUPTED', 'network', '网络请求未完成，请检查连接后手动重试。', [], true);
}

export function providerFailure(status: number, knownCode?: string): Diagnostic {
  let value: Diagnostic;
  if (status === 401) value = diagnostic('CREDENTIAL_INVALID', 'provider', '服务拒绝了密钥，请检查 API key。', ['secret']);
  else if (status === 402 || knownCode === 'insufficient_quota' || knownCode === 'insufficient_balance') value = diagnostic('BALANCE_INSUFFICIENT', 'provider', '服务报告余额或额度不足，请查看服务商账单。', ['secret']);
  else if (knownCode === 'model_not_found' || knownCode === 'invalid_model') value = diagnostic('MODEL_NOT_FOUND', 'provider', '服务报告型号不存在或不可用。', ['model']);
  else if (status === 403) value = diagnostic('PROVIDER_FORBIDDEN', 'provider', '服务拒绝此账号或目标的访问。', ['secret']);
  else if (status === 404) value = diagnostic('PROVIDER_NOT_FOUND', 'provider', '服务地址或资源不存在，请核对地址与型号。', ['endpoint']);
  else if (status === 429) value = diagnostic('PROVIDER_RATE_LIMIT', 'provider', '服务报告请求频率或额度限制，请稍后手动重试。', [], true);
  else if (status >= 500) value = diagnostic('PROVIDER_HTTP_ERROR', 'provider', '服务返回 HTTP 错误，本次请求未完成。', [], true);
  else value = diagnostic('PROVIDER_REQUEST_REJECTED', 'provider', '服务拒绝了这次请求。常见原因：型号不支持现在的思考模式或思考强度，或者不支持工具。到连接的“模型参数”里换一个设置，再照服务商的文档核对型号。', []);
  return { ...value, providerStatus: status };
}
