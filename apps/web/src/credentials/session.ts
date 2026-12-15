import type { CredentialBindingStatus } from '@agent-learning/contracts';

/** 每个模型连接现在的授权状态（有没有连上、第几代）。只有状态，没有 key。 */
export class CredentialSession {
  private readonly bindings = new Map<string, CredentialBindingStatus>();
  private readonly listeners = new Set<() => void>();
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  status(bindingId: string): CredentialBindingStatus | undefined { return this.bindings.get(bindingId); }
  /** 换成后端刚给的那一份，包括自动恢复的连接。 */
  synchronize(bindings: readonly CredentialBindingStatus[]): void {
    this.bindings.clear();
    for (const binding of bindings) this.bindings.set(binding.bindingId, binding);
    for (const listener of this.listeners) listener();
  }
}
