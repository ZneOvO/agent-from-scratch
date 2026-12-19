// 第十一关细案第七、十节：没人在旁边按拒绝的话、预演怎么显示、线断了怎么认。
import { describe, expect, it } from 'vitest';
import {
  EXTERNAL_FAULT_REASON, externalFault, helperExternalFault, helperFailureText, helperUnattendedMessage, PERMISSION_RECOVERABLE_ERRORS, PROJECT_TOOLS, runExternalFault,
  toolFailureDisposition, UNATTENDED_DENIED, UNATTENDED_PREVIEW_TEXT, unattendedDecisionText, unattendedDeniedMessage, unattendedEffect
} from '../src';
import type { Diagnostic, HelperRun } from '../src';

const request = { tool: PROJECT_TOOLS.editFile, kind: 'edit' as const, path: 'src/report.py' };
const problem = (code: string, message = '外部请求没有完成。', severity: Diagnostic['severity'] = 'error'): Diagnostic => ({ code, source: 'network', message, severity, path: [], retryable: true });
const helper = (status: HelperRun['status'], reason: string | null) => ({ helper: '修周报的', status, reason }) as HelperRun;

describe('没人在旁边，询问按拒绝', () => {
  it('给她和帮手的话照第九、十关的拒绝写，原因换成“没人在旁边，询问按拒绝处理”', () => {
    expect(unattendedDeniedMessage(request)).toBe('被权限拒绝：改 src/report.py 要先问站长，没人在旁边，询问按拒绝处理。');
    expect(helperUnattendedMessage('修周报的', request)).toBe('被权限拒绝：帮手「修周报的」要改 src/report.py，要先问站长，没人在旁边，询问按拒绝处理。');
  });
  it('UNATTENDED_DENIED 回给她，运行接着走', () => {
    expect(PERMISSION_RECOVERABLE_ERRORS).toContain(UNATTENDED_DENIED);
    expect(toolFailureDisposition({ ...problem(UNATTENDED_DENIED), source: 'solution' })).toBe('recoverable');
  });
  it('预演：询问显示成“拒绝 · 没人在旁边”，允许和拒绝照原样', () => {
    expect([unattendedEffect('allow'), unattendedEffect('ask'), unattendedEffect('deny')]).toEqual(['allow', 'deny', 'deny']);
    expect(UNATTENDED_PREVIEW_TEXT).toBe('拒绝 · 没人在旁边');
    expect(unattendedDecisionText('ask', '询问 · 档位‘自动编辑’下删文件先问')).toBe('拒绝 · 没人在旁边');
    expect(unattendedDecisionText('allow', '允许 · 档位‘自动编辑’下改文件不用问')).toBe('允许 · 档位‘自动编辑’下改文件不用问');
  });
});

describe('线断了', () => {
  it('连不上、5xx、429、电话没动静认得出；工具超时、密钥错不算', () => {
    expect(['NETWORK_INTERRUPTED', 'BODY_INTERRUPTED', 'MODEL_STREAM_INCOMPLETE', 'PROVIDER_HTTP_ERROR', 'PROVIDER_RATE_LIMIT', 'EXTERNAL_TIMEOUT'].map(code => externalFault(problem(code)))).toEqual([
      EXTERNAL_FAULT_REASON.unreachable, EXTERNAL_FAULT_REASON.unreachable, EXTERNAL_FAULT_REASON.unreachable, EXTERNAL_FAULT_REASON.server, EXTERNAL_FAULT_REASON.rateLimit, EXTERNAL_FAULT_REASON.stalled
    ]);
    expect(externalFault(problem('CALL_TIMEOUT', 'model call exceeded its configured timeout.'))).toBe(EXTERNAL_FAULT_REASON.stalled);
    expect(externalFault(problem('CALL_TIMEOUT', 'tool call exceeded its configured timeout.'))).toBeNull();
    expect(externalFault(problem('CREDENTIAL_INVALID'))).toBeNull();
    expect(externalFault(problem('DURATION_LIMIT'))).toBeNull();
  });
  it('帮手打电话时线断了才算；帮手超时、次数用完、工具出错不算', () => {
    expect(helperExternalFault(helper('failed', helperFailureText({ kind: 'error', tool: '模型调用', code: 'PROVIDER_RATE_LIMIT' })))).toBe(EXTERNAL_FAULT_REASON.rateLimit);
    expect(helperExternalFault(helper('failed', helperFailureText({ kind: 'error', tool: '模型调用', code: 'CALL_TIMEOUT' })))).toBe(EXTERNAL_FAULT_REASON.stalled);
    expect(helperExternalFault(helper('failed', helperFailureText({ kind: 'error', tool: PROJECT_TOOLS.runTests, code: 'CALL_TIMEOUT' })))).toBeNull();
    expect(helperExternalFault(helper('failed', helperFailureText({ kind: 'timeout' })))).toBeNull();
    expect(helperExternalFault(helper('failed', helperFailureText({ kind: 'ownCalls', limit: 6 })))).toBeNull();
    expect(helperExternalFault(helper('done', null))).toBeNull();
  });
  it('一次运行：她的电话断了运行停下；帮手的电话断了也算；做完了又没断线的是 null', () => {
    expect(runExternalFault({ status: 'interrupted', diagnostics: [problem('NETWORK_INTERRUPTED')] })).toBe(EXTERNAL_FAULT_REASON.unreachable);
    // 运行做完了，诊断里留着的不算（比如问过站长的记录、早先的警告）。
    expect(runExternalFault({ status: 'completed', diagnostics: [problem('NETWORK_INTERRUPTED', 'x', 'warning')] })).toBeNull();
    expect(runExternalFault({ status: 'failed', diagnostics: [problem('NETWORK_INTERRUPTED', 'x', 'warning'), problem('MODEL_OUTPUT_LENGTH')] })).toBeNull();
    expect(runExternalFault({ status: 'completed', diagnostics: [], helpers: [helper('failed', helperFailureText({ kind: 'error', tool: '模型调用', code: 'PROVIDER_HTTP_ERROR' }))] })).toBe('帮手「修周报的」：模型服务返回 5xx');
    expect(runExternalFault({ status: 'completed', diagnostics: [], helpers: [helper('failed', helperFailureText({ kind: 'timeout' }))] })).toBeNull();
  });
});
