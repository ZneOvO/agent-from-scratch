import { WORKSPACE_ID_HEADER, WorkspaceIdentityHeaderSchema } from '@agent-learning/contracts';
/** Registered once from the stable IndexedDB identity; shared with legacy run/evaluation routes. */
export class WorkspaceHttpIdentity {
  private workspaceId: string | null = null;
  ready: Promise<void> = Promise.resolve();
  register(identity: Promise<string>): void { this.ready = identity.then(workspaceId => this.set(workspaceId)); void this.ready.catch(() => undefined); }
  set(workspaceId: string): void { this.workspaceId = WorkspaceIdentityHeaderSchema.parse(workspaceId); }
  headers(): Record<string, string> { return this.workspaceId ? { [WORKSPACE_ID_HEADER]: this.workspaceId } : {}; }
}
export const workspaceHttpIdentity = new WorkspaceHttpIdentity();
