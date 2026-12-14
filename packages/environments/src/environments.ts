import { FixedInputSchema, WebpageResultSchema } from '@agent-learning/contracts';
import type { CasePlan, CleanupResult, EnvironmentContext, EnvironmentRegistry, PreparedEnvironment, RunReport, TaskEnvironment } from '@agent-learning/contracts';
import { collectCallEvidence } from './evidence';
import { canonical, diagnostic, EnvironmentFault, frozenCopy, id } from './support';

/** Only input is exposed to the program. Scenario configuration stays in this private lease. */
class InputEnvironment implements TaskEnvironment {
  readonly version = '1.0.0';
  private readonly leases = new Map<string, { attemptId: string; scenario: CasePlan }>();
  constructor(readonly id: string, private readonly webpages: boolean, private readonly requests = false) {}
  async prepare(scenario: CasePlan, context: EnvironmentContext): Promise<PreparedEnvironment> {
    context.signal.throwIfAborted();
    const environmentId = id();
    context.registerCleanup(() => { this.leases.delete(environmentId); });
    this.leases.set(environmentId, { attemptId: context.attemptId, scenario: frozenCopy(scenario) });
    return { environmentId, input: FixedInputSchema.parse(scenario.input) };
  }
  async collectEvidence(environment: PreparedEnvironment, report: RunReport, context: EnvironmentContext) {
    const lease = this.leases.get(environment.environmentId);
    if (!lease || lease.attemptId !== context.attemptId || canonical(lease.scenario.input) !== canonical(environment.input)) throw new EnvironmentFault(diagnostic('ENVIRONMENT_LEASE', 'Environment lease or fixed input does not match this attempt.'));
    const evidence = collectCallEvidence(environment.environmentId, report, context.evidenceSource, this.requests);
    const callRequests = evidence.observations.callRequests;
    evidence.observations = { ...(this.requests ? { callRequests: callRequests! } : {}), caseId: lease.scenario.caseId, seed: lease.scenario.seed };
    if (this.webpages) evidence.observations.webpages = evidence.toolResults.flatMap(result => {
      if (result.status !== 'success') return [];
      const page = WebpageResultSchema.safeParse(result.value);
      return page.success ? [{ requestedUrl: page.data.requestedUrl, finalUrl: page.data.finalUrl, fetchedAt: page.data.fetchedAt, contentDigest: page.data.contentDigest, callId: page.data.callId }] : [];
    });
    return evidence;
  }
  async dispose(environment: PreparedEnvironment | undefined): Promise<CleanupResult> {
    if (environment) this.leases.delete(environment.environmentId);
    return { disposed: true, diagnostics: [] };
  }
}

export const createModelInputEnvironment = (): TaskEnvironment => new InputEnvironment('model-input', false);
export const createReadonlyWebpageEnvironment = (): TaskEnvironment => new InputEnvironment('readonly-webpage', true);
export const createBuildLoopEnvironment = (): TaskEnvironment => new InputEnvironment('build-loop-input', true, true);
export function createEnvironmentRegistry(environments: TaskEnvironment[] = [createModelInputEnvironment(), createReadonlyWebpageEnvironment()]): EnvironmentRegistry {
  const entries = new Map<string, TaskEnvironment>();
  for (const environment of environments) {
    const key = `${environment.id}@${environment.version}`;
    if (entries.has(key)) throw new Error(`Duplicate environment registration: ${key}`);
    entries.set(key, environment);
  }
  return { get: (id, version) => entries.get(`${id}@${version}`) };
}
