import type { EvidenceSource, ModelAdapter, ToolAdapter } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import { createHost, type IntegrationHost } from './host';
import { createPublicTransport, type BeforeDispatch } from './network';

export interface RealSessionSources { sessionId: string; model: ModelAdapter; tools: ToolAdapter; evidenceSource: EvidenceSource }
type SourceKind = 'model' | 'tools' | 'evidenceSource';
interface RegisteredSource {
  host: object; sessionId: string; kind: SourceKind; prototype: object | null;
  descriptors: Map<PropertyKey, PropertyDescriptor>;
  underlying?: RealSessionSources;
}

// Module-private authority: the test factory and callers cannot register objects.
const realSources = new WeakMap<object, RegisteredSource>();
function registerSource(host: object, sessionId: string, kind: SourceKind, source: object): void {
  realSources.set(source, { host, sessionId, kind, prototype: Object.getPrototypeOf(source),
    descriptors: new Map(Reflect.ownKeys(source).map(key => [key, Object.getOwnPropertyDescriptor(source, key)!])) });
}
function authenticSource(source: object, sessionId: string, kind: SourceKind): RegisteredSource | undefined {
  const registration = realSources.get(source);
  // Reject proxy/copy/forged identities before any reflective read of their properties.
  if (!registration || registration.sessionId !== sessionId || registration.kind !== kind) return undefined;
  if (registration.underlying && !verifyRealSessionSources(registration.underlying)) return undefined;
  if (Object.getPrototypeOf(source) !== registration.prototype || Reflect.ownKeys(source).length !== registration.descriptors.size) return undefined;
  for (const [key, expected] of registration.descriptors) {
    const current = Object.getOwnPropertyDescriptor(source, key);
    if (!current || current.value !== expected.value || current.get !== expected.get || current.set !== expected.set || current.writable !== expected.writable || current.enumerable !== expected.enumerable || current.configurable !== expected.configurable) return undefined;
  }
  return registration;
}

/** Pure process-local identity check. It never trusts serialized origin or invokes an adapter. */
export function verifyRealSessionSources(input: RealSessionSources): boolean {
  try {
    const model = authenticSource(input.model, input.sessionId, 'model');
    const tools = authenticSource(input.tools, input.sessionId, 'tools');
    const evidence = authenticSource(input.evidenceSource, input.sessionId, 'evidenceSource');
    return !!model && !!tools && !!evidence && model.host === tools.host && model.host === evidence.host;
  } catch { return false; }
}

/** Server lifecycle tracking preserves raw factory authority and cannot substitute a call result.
 * The callback only brackets the original adapter's promise (including its finally cleanup).
 */
export function trackIntegrationSessionSources(input: RealSessionSources, begin: () => void, end: () => void): RealSessionSources {
  const genuine = verifyRealSessionSources(input);
  if (input.model.origin === 'real' && !genuine) throw new Error('Only registered real sources can be tracked as real.');
  const underlying = Object.freeze({ ...input }), rawModel = input.model, rawTools = input.tools;
  const guard = () => { if (genuine && !verifyRealSessionSources(underlying)) throw new Error('Tracked source authority changed.'); };
  const model: ModelAdapter = Object.freeze({ origin: rawModel.origin, describeBinding: (binding: Parameters<ModelAdapter['describeBinding']>[0]) => rawModel.describeBinding(binding),
    async callModel(...args: Parameters<ModelAdapter['callModel']>) { guard(); begin(); try { return await rawModel.callModel(...args); } finally { end(); } } });
  const tools: ToolAdapter = Object.freeze({ origin: rawTools.origin,
    async invokeTool(...args: Parameters<ToolAdapter['invokeTool']>) { guard(); begin(); try { return await rawTools.invokeTool(...args); } finally { end(); } } });
  if (genuine) {
    const source = realSources.get(input.model)!;
    registerSource(source.host, input.sessionId, 'model', model); registerSource(source.host, input.sessionId, 'tools', tools);
    realSources.get(model)!.underlying = underlying; realSources.get(tools)!.underlying = underlying;
  }
  return { ...input, model, tools };
}

/** Production factory accepts no injected network, origin override or deterministic model. */
export function createRealIntegrations(credentials: TransportCredentials, options: { beforeDispatch?: BeforeDispatch } = {}): IntegrationHost {
  const identity = {};
  const internal = createHost('real', credentials, createPublicTransport(options));
  return {
    origin: 'real',
    evidence: { ...internal.evidence, forSession(sessionId) {
      const source = internal.evidence.forSession(sessionId);
      registerSource(identity, sessionId, 'evidenceSource', source);
      return source;
    } },
    forRun(sessionId, authorizations) {
      const adapters = internal.forRun(sessionId, authorizations);
      registerSource(identity, sessionId, 'model', adapters.model);
      registerSource(identity, sessionId, 'tools', adapters.tools);
      return adapters;
    }
  };
}
export { describeChatBinding, DEEPSEEK_SAMPLE, serializeChatRequestBody } from './model';
export { READ_WEBPAGE_DECLARATION, READ_WEBPAGE_VERSION } from './webpage';
export { IntegrationFault } from './errors';
export type { IntegrationHost } from './host';
export type { TransportCredentials } from './credential-access';
export type { EvidenceReader } from './evidence';
export type { BeforeDispatch, DispatchReservation, DispatchResult, DispatchObserver } from './network';
