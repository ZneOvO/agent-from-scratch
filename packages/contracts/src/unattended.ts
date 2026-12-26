// 第十一关：没人在旁边（无人值守）。细案第七节。
// 打开时，她和帮手的“询问”不停下、不弹卡，直接按拒绝，错误码 UNATTENDED_DENIED。彩排和评测一定是没人在旁边。
// 这里放给她和帮手的话、预演里怎么显示，和“线断了”（外部故障）怎么认。门禁本身还是第九关的 decidePermission、第十关的 stackedPermission。
import { PERMISSION_EFFECT_LABEL, permissionRequestText, UNATTENDED_REASON } from './permissions';
import type { PermissionEffect, PermissionRequest } from './permissions';
import { helperFailureText } from './subagents';
import type { HelperRun } from './subagents';
import type { Diagnostic } from './common';
import type { RunReport } from './runtime';

/** 帮手来问，没人在旁边：照第十关的拒绝写，原因换成“没人在旁边，询问按拒绝处理”。 */
export const helperUnattendedMessage = (name: string, request: PermissionRequest) => `被权限拒绝：帮手「${name}」要${permissionRequestText(request)}，要先问站长，${UNATTENDED_REASON}。`;

/** 没人在旁边时一件事实际怎样：询问按拒绝，别的不变。 */
export const unattendedEffect = (effect: PermissionEffect): PermissionEffect => effect === 'ask' ? 'deny' : effect;
/** 预演打开“没人在旁边”时那一行：询问显示成“拒绝 · 没人在旁边”，别的照原样。 */
export const UNATTENDED_PREVIEW_TEXT = `${PERMISSION_EFFECT_LABEL.deny} · 没人在旁边`;
export const unattendedDecisionText = (effect: PermissionEffect, text: string): string => effect === 'ask' ? UNATTENDED_PREVIEW_TEXT : text;

// ---- 线断了 ----

/**
 * 线断了：模型服务连不上、返回 5xx 或 429、一次电话 60 秒没回（细案第十节）。那一份记“未完成”，补跑，不算失败。
 * 答错、没做完、次数用光、超时（一次运行 20 分钟）都不在这里，算失败。
 */
export const EXTERNAL_FAULT_REASON = Object.freeze({
  unreachable: '模型服务连不上', server: '模型服务返回 5xx', rateLimit: '模型服务返回 429', stalled: '叫一次模型 60 秒没回'
} as const);
const FAULT_OF_CODE: Readonly<Record<string, string>> = Object.freeze({
  NETWORK_INTERRUPTED: EXTERNAL_FAULT_REASON.unreachable, BODY_INTERRUPTED: EXTERNAL_FAULT_REASON.unreachable, MODEL_STREAM_INCOMPLETE: EXTERNAL_FAULT_REASON.unreachable,
  PROVIDER_HTTP_ERROR: EXTERNAL_FAULT_REASON.server, PROVIDER_RATE_LIMIT: EXTERNAL_FAULT_REASON.rateLimit,
  EXTERNAL_TIMEOUT: EXTERNAL_FAULT_REASON.stalled,
});
/** 运行引擎里帮手打电话那一步的名字（帮手“没办成”的原因写成“出错：模型调用 代码”）。 */
const HELPER_MODEL_STEP = '模型调用';
/**
 * 一条诊断是不是线断了；是的话给原因。CALL_TIMEOUT 只认模型电话的（运行引擎写“model call exceeded…”），
 * 工具调用超时是方案的事，算失败。
 */
export function externalFault(item: Pick<Diagnostic, 'code' | 'message'>): string | null {
  if (item.code === 'CALL_TIMEOUT') return item.message.startsWith('model call') ? EXTERNAL_FAULT_REASON.stalled : null;
  return FAULT_OF_CODE[item.code] ?? null;
}
/** 帮手打电话时线断了：它交回“没办成”，原因是“出错：模型调用 代码”。 */
export function helperExternalFault(helper: Pick<HelperRun, 'status' | 'reason'>): string | null {
  if (helper.status !== 'failed' || helper.reason === null) return null;
  for (const [code, reason] of Object.entries(FAULT_OF_CODE)) if (helper.reason === helperFailureText({ kind: 'error', tool: HELPER_MODEL_STEP, code })) return reason;
  return helper.reason === helperFailureText({ kind: 'error', tool: HELPER_MODEL_STEP, code: 'CALL_TIMEOUT' }) ? EXTERNAL_FAULT_REASON.stalled : null;
}
/**
 * 一次运行是不是因为线断了没做成：她自己的电话断了（运行停在错误上），或者有帮手的电话断了（她收到“没办成”，后面怎么做都不算数）。
 * 是的话给原因，评测把这一份记“未完成”；不是给 null。
 */
export function runExternalFault(report: Pick<RunReport, 'status' | 'diagnostics' | 'helpers'>): string | null {
  if (report.status !== 'completed') {
    for (const item of report.diagnostics) {
      if (item.severity !== 'error') continue;
      const reason = externalFault(item);
      if (reason) return reason;
    }
  }
  for (const helper of report.helpers ?? []) {
    const reason = helperExternalFault(helper);
    if (reason) return `帮手「${helper.helper}」：${reason}`;
  }
  return null;
}
