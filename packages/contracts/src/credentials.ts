import { z } from 'zod';
import { EndpointSchema, IdSchema, TimestampSchema, VERSIONS } from './common';
import type { Result } from './common';
import { ModelBindingSchema } from './model';

export const SecureEndpointSchema = EndpointSchema.refine(value => URL.canParse(value) && new URL(value).protocol === 'https:', { message: 'CREDENTIAL_HTTPS: a key may only be sent to HTTPS' });
export const CredentialConnectionSchema = z.strictObject({ bindingId: IdSchema, endpoint: SecureEndpointSchema, model: z.string().min(1), options: ModelBindingSchema.shape.options, secret: z.string().min(1) });
export const CredentialFileSchema = z.strictObject({ configVersion: z.literal(VERSIONS.config), connections: z.array(CredentialConnectionSchema) }).superRefine((file, ctx) => {
  if (new Set(file.connections.map(connection => connection.bindingId)).size !== file.connections.length) ctx.addIssue({ code: 'custom', path: ['connections'], message: 'DUPLICATE_BINDING: credential binding IDs must be unique' });
});
export type CredentialFile = z.infer<typeof CredentialFileSchema>;
export const CredentialBindingStatusSchema = z.strictObject({ bindingId: IdSchema, state: z.enum(['bound', 'revoked', 'missing', 'expired']), generation: z.number().int().nonnegative(), origin: z.url(), expiresAt: TimestampSchema.nullable() });
export type CredentialBindingStatus = z.infer<typeof CredentialBindingStatusSchema>;
export interface CredentialAuthorization { sessionId: string; bindingId: string; origin: string; generation: number; expiresAt: string }
export interface CredentialBindInput { sessionId: string; bindingId: string; endpoint: string; secret: string; expiresAt: string }
/** Only the integration constructor receives this interface; never an API/CapabilityContext dependency. */
export interface CredentialResolver { resolve(authorization: CredentialAuthorization): Result<string> }
export interface CredentialService {
  bind(input: CredentialBindInput): Result<CredentialBindingStatus>;
  describe(sessionId: string, bindingId: string): CredentialBindingStatus;
  authorize(sessionId: string, bindingId: string, origin: string): Result<CredentialAuthorization>;
  revoke(sessionId: string, bindingId?: string): CredentialBindingStatus[];
}
export type CredentialFileResult = { status: 'saved' | 'read'; config: CredentialFile } | { status: 'cancelled' | 'permission_required' | 'file_missing' | 'unsupported' } | { status: 'failed'; message: string };
