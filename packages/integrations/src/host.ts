import { DELEGATE_TOOL, isMemoryTool, isProjectTool, READ_SKILL_TOOL } from '@agent-learning/contracts';
import type { CredentialAuthorization, HelperWorkspaces, MemoryAccess, ModelAdapter, ProjectAccess, Result, SkillSnapshot, ToolAdapter } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import { createDelegateAdapter } from './delegate';
import { createEvidenceRepository, type EvidenceReader } from './evidence';
import { createMemoryAdapter } from './memory';
import { createChatAdapter } from './model';
import { createProjectAdapter } from './project';
import { createSkillAdapter } from './skill';
import { createWebpageAdapter, type WebpageSource } from './webpage';
import { createWorkingCopies } from './working-copies';
import type { PublicTransport } from './transport';
import { diagnostic } from './errors';

/**
 * 一次运行另外带着的东西。skills：这次运行开始时存下的可用列表，read_skill 读的就是它。
 * memory：remember、revise、forget 改的记忆，带着这次运行站长的那条消息。
 * project：五个项目工具看、改的派件程序（第九关起），跑测试交给沙箱。不写表示这一关没有。
 */
export interface RunResources { skills?: SkillSnapshot; memory?: MemoryAccess; project?: ProjectAccess }
export interface IntegrationHost { readonly origin: 'real' | 'test'; readonly evidence: EvidenceReader;
  /** workspaces：这一趟有项目时才有，改程序的帮手在里面开工作副本（第十关）。 */
  forRun(sessionId: string, authorizations: readonly CredentialAuthorization[], resources?: RunResources): { model: ModelAdapter; tools: ToolAdapter; authorize(bindingId: string, kind: 'model' | 'tool'): Result<null>; workspaces?: HelperWorkspaces };
}
/** transport 发模型请求；webpages 决定 read_webpage 的正文从哪来（课程网页库或联网抓取）。 */
export function createHost(origin: 'real' | 'test', credentials: TransportCredentials, transport: PublicTransport, webpages: WebpageSource): IntegrationHost {
  const repository = createEvidenceRepository(origin);
  return { origin, evidence: repository.reader, forRun(sessionId, inputs, resources) {
    const authorizations = structuredClone(inputs);
    const model = createChatAdapter({ origin, transport, credentials, authorizations, writer: repository.writer });
    const webpage = createWebpageAdapter({ origin, webpages, credentials, writer: repository.writer });
    const skill = createSkillAdapter({ origin, skills: resources?.skills ?? null, credentials, writer: repository.writer });
    const memory = createMemoryAdapter({ origin, memory: resources?.memory ?? null, credentials, writer: repository.writer });
    const copies = resources?.project ? createWorkingCopies(resources.project) : undefined;
    const project = createProjectAdapter({ origin, project: resources?.project ?? null, ...(copies ? { copies } : {}), credentials, writer: repository.writer });
    const delegate = createDelegateAdapter({ origin, credentials, writer: repository.writer });
    // 按固定绑定里的工具名分给对应的适配器。delegate 只记调用、交回运行引擎给的帮手结果。别的名称照旧交给 read_webpage 的适配器，由它报“未注册”。
    const route = (tool: string): ToolAdapter => tool === READ_SKILL_TOOL ? skill : isMemoryTool(tool) ? memory : isProjectTool(tool) ? project : tool === DELEGATE_TOOL ? delegate : webpage;
    const tools: ToolAdapter = { origin, invokeTool: (binding, request, context) => route(binding.tool).invokeTool(binding, request, context) };
    return {
      ...(copies ? { workspaces: { open: copies.open, merge: copies.merge, discard: copies.discard } } : {}),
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
