import { createHash, randomUUID } from 'node:crypto';
import { DisplayEventSchema, JsonValueSchema, NonSensitiveJsonSchema, PLATFORM_DEFAULTS, VERSIONS } from '@agent-learning/contracts';
import type { ContentRef, DisplayEvent, EventGap, JsonValue, RunEventInput } from '@agent-learning/contracts';

export interface DisplayEventInput {
  type: string;
  payload: JsonValue;
  schemaVersion?: string;
  agentId?: string;
  agentSpecId?: string;
  parentAgentId?: string;
  nodeId?: string;
  activationId?: string;
  parentEventId?: string;
}

export interface EventJournalOptions {
  maxBytes?: number;
  largeContentBytes?: number;
  now?: () => number;
}

/** One run's bounded display window. Full redacted content lives in separate run-owned refs. */
export class EventJournal {
  private readonly entries: { event: DisplayEvent; bytes: number }[] = [];
  private readonly contents = new Map<string, { ref: ContentRef; value: JsonValue }>();
  private byteLength = 0;
  private sequence = 0;
  private readonly maxBytes: number;
  private readonly largeContentBytes: number;
  private readonly now: () => number;

  constructor(readonly runId: string, private readonly redact: (value: JsonValue) => JsonValue, options: EventJournalOptions = {}) {
    this.maxBytes = options.maxBytes ?? PLATFORM_DEFAULTS.eventBufferBytes;
    this.largeContentBytes = options.largeContentBytes ?? 64 * 1024;
    this.now = options.now ?? Date.now;
    if (this.maxBytes <= 0 || this.largeContentBytes <= 0) throw new RangeError('Event buffer sizes must be positive');
  }

  get lastSeq(): number { return this.sequence; }
  get retainedBytes(): number { return this.byteLength; }

  sanitize(value: unknown): JsonValue {
    try {
      const json = JsonValueSchema.parse(JSON.parse(JSON.stringify(value)));
      const parsed = NonSensitiveJsonSchema.safeParse(this.redact(json));
      if (parsed.success) return structuredClone(parsed.data);
    } catch { /* Fail closed before writing a value to the journal or report. */ }
    return '[redacted: invalid or unavailable redactor output]';
  }

  append(input: RunEventInput | DisplayEventInput): DisplayEvent {
    const fullPayload = this.sanitize(input.payload);
    const serialized = JSON.stringify(fullPayload);
    const bytes = Buffer.byteLength(serialized, 'utf8');
    let payload = fullPayload;
    if (bytes > this.largeContentBytes) {
      const digest = createHash('sha256').update(serialized).digest('hex');
      const contentId = `content-${digest}`;
      const ref: ContentRef = { contentId, digest, mediaType: 'application/json', byteLength: bytes };
      this.contents.set(contentId, { ref, value: fullPayload });
      payload = { contentRef: { ...ref }, summary: 'Large event payload is available through its run-owned content reference.' };
    }
    const event = DisplayEventSchema.parse({
      ...input, payload, schemaVersion: 'schemaVersion' in input ? input.schemaVersion ?? VERSIONS.event : VERSIONS.event,
      eventId: `event-${randomUUID()}`, runId: this.runId, seq: ++this.sequence, timestamp: new Date(this.now()).toISOString()
    });
    const size = Buffer.byteLength(JSON.stringify(event), 'utf8');
    this.entries.push({ event, bytes: size });
    this.byteLength += size;
    while (this.byteLength > this.maxBytes && this.entries.length) this.byteLength -= this.entries.shift()!.bytes;
    return structuredClone(event);
  }

  read(afterSeq: number): { events: DisplayEvent[]; nextSeq: number; gap: EventGap | null } {
    if (!Number.isSafeInteger(afterSeq) || afterSeq < 0) throw new RangeError('afterSeq must be a nonnegative safe integer');
    const firstSeq = this.entries[0]?.event.seq ?? this.sequence + 1;
    const gap: EventGap | null = afterSeq + 1 < firstSeq ? {
      fromSeq: afterSeq + 1, toSeq: firstSeq - 1, reason: 'retention',
      summary: `Events ${afterSeq + 1}–${firstSeq - 1} left the display window; no external calls were replayed.`
    } : null;
    return {
      events: this.entries.filter(entry => entry.event.seq > afterSeq).map(entry => structuredClone(entry.event)),
      nextSeq: Math.max(afterSeq, this.sequence), gap
    };
  }

  getContent(contentId: string): { ref: ContentRef; value: JsonValue } | undefined {
    const content = this.contents.get(contentId);
    return content ? structuredClone(content) : undefined;
  }
}
