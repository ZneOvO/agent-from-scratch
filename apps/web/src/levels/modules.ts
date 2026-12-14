import type { Draft } from '@agent-learning/contracts';
import { EMPTY_ENDPOINT, EMPTY_MODEL } from '../../../../packages/levels/src';
import type { CredentialSession } from '../credentials/files';
import { draftCredentialErrors } from '../credentials/validation';

export function connectionProblem(draft: Draft, credentials: CredentialSession): { message: string; field: string } | undefined {
  const candidate = draft.solution.bindings.find(item => item.kind === 'model');
  if (candidate) { const problem = draftCredentialErrors(draft, candidate.bindingId, credentials.get(candidate.bindingId))[0]; if (problem) return problem; }
  for (const [slot, field] of [['endpoint', '服务地址'], ['model-name', '模型名称']] as const) if (Object.hasOwn(draft.editorState.fieldValues, slot)) return { field, message: '请先修正尚未完成的连接字段；本次未发送请求。' };
  const binding = draft.solution.bindings.find(item => item.kind === 'model');
  if (!binding || binding.kind !== 'model' || !binding.endpoint.trim() || binding.endpoint === EMPTY_ENDPOINT) return { field: '服务地址', message: '请亲手填写服务地址。绑定不会探测模型。' };
  let origin: string;
  try { const url = new URL(binding.endpoint); if (url.protocol !== 'https:' || url.username || url.password || url.search) throw new Error(); origin = url.origin; }
  catch { return { field: '服务地址', message: '请填写不含账号、密钥或查询参数的 HTTPS 服务地址。' }; }
  if (!binding.model.trim() || binding.model === EMPTY_MODEL) return { field: '模型名称', message: '请亲手填写模型名称。' };
  const status = credentials.status(binding.bindingId);
  if (!credentials.get(binding.bindingId) || status?.state !== 'bound' || status.origin !== origin || (status.expiresAt && Date.parse(status.expiresAt) <= Date.now())) return { field: `API key ${binding.bindingId}`, message: '请填写 API key 并点击“绑定当前会话”。绑定不会探测模型。' };
  return undefined;
}
