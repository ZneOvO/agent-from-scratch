import { SecureEndpointSchema } from '@agent-learning/contracts';
import type { Draft } from '@agent-learning/contracts';
import { EMPTY_ENDPOINT, EMPTY_MODEL } from '../../../../packages/levels/src';

export interface CredentialFieldError { field: string; message: string; slot?: string }
/** Pure pre-bind checks, independent of whether a credential has been bound. */
export function credentialFieldErrors(endpoint: string, model: string, secret: string, bindingId: string): CredentialFieldError[] {
  const errors: CredentialFieldError[] = [];
  if (!endpoint.trim() || endpoint === EMPTY_ENDPOINT) errors.push({ field: '服务地址', slot: 'endpoint', message: '请填写服务地址。' });
  else if (!SecureEndpointSchema.safeParse(endpoint).success) errors.push({ field: '服务地址', slot: 'endpoint', message: '请填写 HTTPS 服务地址；不能包含账号、密码、查询参数、片段或非标准端口。' });
  if (!model.trim() || model === EMPTY_MODEL) errors.push({ field: '模型名称', slot: 'model-name', message: '请填写模型名称。' });
  if (!secret.trim()) errors.push({ field: `API key ${bindingId}`, message: '请填写 API key。' });
  return errors;
}
export function draftCredentialErrors(draft: Draft, bindingId: string, secret: string): CredentialFieldError[] {
  const binding = draft.solution.bindings.find(item => item.kind === 'model' && item.bindingId === bindingId);
  if (!binding || binding.kind !== 'model') return [];
  const pending = draft.editorState.fieldValues;
  return credentialFieldErrors(typeof pending.endpoint === 'string' ? pending.endpoint : binding.endpoint, typeof pending['model-name'] === 'string' ? pending['model-name'] : binding.model, secret, bindingId);
}
