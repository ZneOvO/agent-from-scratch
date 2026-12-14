import { JsonValueSchema, type JsonValue } from '@agent-learning/contracts';

/** DTO optional properties become absent JSON fields; reserved keys still fail validation. */
export function jsonData(value: unknown): JsonValue { return JsonValueSchema.parse(JSON.parse(JSON.stringify(value))); }

export interface StreamRedactor { push(chunk: string): string; finish(): string }
export interface Redactor { redact(value: JsonValue): JsonValue; text(value: string): string; stream(): StreamRedactor }
const sensitiveField = /^(?:api[_-]?key|secret|password|authorization|access[_-]?token|refresh[_-]?token|session[_-]?token|credential[_-]?ref|cookie|set-cookie)$/i;

/** Session-scoped secrets include old generations until session cleanup. */
export function createRedactor(secrets: () => readonly string[]): Redactor {
  function patterns(): string[] { return [...new Set(secrets().flatMap(secret => [secret, encodeURIComponent(secret), JSON.stringify(secret).slice(1, -1)]))].filter(Boolean).sort((a, b) => b.length - a.length); }
  function text(value: string): string {
    for (const secret of patterns()) value = value.split(secret).join('[REDACTED]');
    return value.replace(/\bBearer\s+[^\s"'<>]+/gi, 'Bearer [REDACTED]').replace(/\bsk-[A-Za-z0-9_-]{8,}/g, '[REDACTED]');
  }
  function redact(value: JsonValue): JsonValue {
    if (typeof value === 'string') return text(value);
    if (Array.isArray(value)) return value.map(redact);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([key]) => !sensitiveField.test(key) && key !== '__proto__').map(([key, child]) => [text(key), redact(child)]));
    return value;
  }
  return { text, redact, stream() {
    let pending = '';
    // Hold a possible secret prefix across provider chunks; never emit then erase.
    return { push(chunk) {
      pending += chunk;
      const values = patterns();
      let boundary = pending.length;
      for (const secret of values) {
        for (let length = Math.min(secret.length - 1, pending.length); length > 0; length--) {
          if (pending.endsWith(secret.slice(0, length))) { boundary = Math.min(boundary, pending.length - length); break; }
        }
      }
      // A complete secret may start before the chosen boundary. Redact it whole.
      for (const secret of values) for (let at = pending.indexOf(secret); at >= 0; at = pending.indexOf(secret, at + 1)) if (at < boundary && at + secret.length > boundary) boundary = at;
      const ready = pending.slice(0, boundary); pending = pending.slice(boundary); return text(ready);
    }, finish() { const ready = text(pending); pending = ''; return ready; } };
  } };
}
