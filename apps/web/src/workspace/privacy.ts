import { NonSensitiveJsonSchema } from '@agent-learning/contracts';

/** Session memory only. Never serialize this object or include credentials in errors. */
export class SecretGuard {
  private readonly values = new Set<string>();
  private readonly current = new Map<string, string>();
  remember(value: string): void { if (value) this.values.add(value); }
  setCurrent(id: string, value: string): void { if (value) this.current.set(id, value); else this.current.delete(id); }
  assertSafe(value: unknown): void {
    NonSensitiveJsonSchema.parse(value);
    const text = JSON.stringify(value);
    for (const secret of [...this.values, ...this.current.values()]) {
      if ([secret, encodeURIComponent(secret), JSON.stringify(secret).slice(1, -1)].some(form => text.includes(form))) {
        throw new Error('敏感内容不能保存到学习作品。请从配置文件渠道处理凭据。');
      }
    }
  }
  redact<T>(value: T): T {
    const visit = (item: unknown): unknown => {
      if (typeof item === 'string') {
        for (const secret of [...this.values, ...this.current.values()]) for (const form of [secret, encodeURIComponent(secret)]) item = (item as string).split(form).join('[凭据已隐藏]');
        return item;
      }
      if (Array.isArray(item)) return item.map(visit);
      if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, /^(?:secret|api[_-]?key|authorization|cookie|password|.*token)$/i.test(key) ? '[凭据已隐藏]' : visit(child)]));
      return item;
    };
    return visit(value) as T;
  }
}
