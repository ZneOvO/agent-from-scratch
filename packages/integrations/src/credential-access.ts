import type { CredentialAuthorization, CredentialResolver, Result } from '@agent-learning/contracts';
import type { Redactor } from './redaction';

/** Constructor-only transport capability. Never place this in a route or node context. */
export interface TransportCredentials extends CredentialResolver {
  validate(authorization: CredentialAuthorization): Result<null>;
  acquire(authorization: CredentialAuthorization): Result<{ secret: string; signal: AbortSignal }>;
  redactor(sessionId: string): Redactor;
}
