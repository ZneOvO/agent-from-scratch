import { verifyRealSessionSources } from '../../../packages/integrations/src';
import { createNodeRealIntegrations } from '../../../packages/integrations/node';
import { createEvaluationService } from '../../../packages/evaluation/src';
import { createCredentialVault } from '../credentials';
import { createApplicationCore } from './application';
import type { ApplicationRegistration } from './registration';
import { createCourseRegistration, createSessionSubmissionService } from '../../../packages/levels/server';
import type { SessionSubmissionService } from './agent-sessions/submission';
import type { RuntimeDependencies } from '@agent-learning/contracts';
import type { BeforeDispatch } from '../../../packages/integrations/src';

/** The release entry has no transport, model-origin or test-service override. */
export function createProductionApplication(options: { origins: string[]; webRoot?: string; registration?: ApplicationRegistration; agentSessionUserDataDirectory?: string; submissionService?: SessionSubmissionService; sessionModelContextValidator?: RuntimeDependencies['validateModelContext']; beforeDispatch?: BeforeDispatch }) {
  const vault = createCredentialVault();
  return createApplicationCore({ ...options, registration: options.registration ?? createCourseRegistration(), submissionService: options.submissionService ?? createSessionSubmissionService(), vault,
    host: createNodeRealIntegrations(vault.transport, options.beforeDispatch ? { beforeDispatch: options.beforeDispatch } : {}), mode: 'production',
    evaluationFactory: dependencies => createEvaluationService({ ...dependencies, verifyRealSessionSources }),
  });
}
