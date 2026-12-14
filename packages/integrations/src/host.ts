import type { CredentialAuthorization, ModelAdapter, Result, ToolAdapter } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import { createEvidenceRepository, type EvidenceReader } from './evidence';
import { createChatAdapter } from './model';
import { createWebpageAdapter } from './webpage';
import type { PublicTransport } from './network';
import { diagnostic } from './errors';

export interface IntegrationHost { readonly origin: 'real' | 'test'; readonly evidence: EvidenceReader;
  forRun(sessionId: string, authorizations: readonly CredentialAuthorization[]): { model: ModelAdapter; tools: ToolAdapter; authorize(bindingId: string, kind: 'model' | 'tool'): Result<null> };
}
export function createHost(origin: 'real' | 'test', credentials: TransportCredentials, transport: PublicTransport): IntegrationHost {
  const repository = createEvidenceRepository(origin);
  return { origin, evidence: repository.reader, forRun(sessionId, inputs) {
    const authorizations = structuredClone(inputs);
    const model = createChatAdapter({ origin, transport, credentials, authorizations, writer: repository.writer });
    const tools = createWebpageAdapter({ origin, transport, credentials, writer: repository.writer });
    return {
      model: { ...model, async callModel(binding, request, context) { if (context.sessionId !== sessionId) throw new Error('Session identity mismatch.'); return model.callModel(binding, request, context); } },
      tools: { ...tools, async invokeTool(binding, request, context) { if (context.sessionId !== sessionId) throw new Error('Session identity mismatch.'); return tools.invokeTool(binding, request, context); } },
      authorize(bindingId, kind) {
        if (kind === 'tool') return { ok: true, value: null }; // Public fixed executor; session life is checked by G01/N03.
        const authorization = authorizations.find(item => item.sessionId === sessionId && item.bindingId === bindingId);
        return authorization ? credentials.validate(authorization) : { ok: false, diagnostics: [diagnostic('CREDENTIAL_NOT_FIXED', 'configuration', '本次运行没有该凭据的固定授权。', ['secret'])] };
      }
    };
  } };
}
