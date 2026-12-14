import type { ArchivedEvidence, ArchivedEvidenceEnvelope, AuthenticatedEvidenceEnvelope, JsonObject, SessionArchive, SessionArchiveConfiguration, SessionConfigurationSnapshot } from '@agent-learning/contracts';
import { stableJson } from '../../capabilities/src/schema';

/** An evidence item with every signed field present: what tags and content digests are computed over. */
export interface FullEvidence { envelope: AuthenticatedEvidenceEnvelope; content: JsonObject }
type Configurations = ReadonlyMap<string, SessionConfigurationSnapshot>;

/** A compact item leaves out the signed copies of its configuration (see ArchivedEvidenceSchema). */
export const isCompactEvidence = (item: { envelope: { payload: { program?: unknown } } }) => item.envelope.payload.program === undefined;

export function archiveConfigurations(archive: { configurations?: SessionArchiveConfiguration[] | undefined }): Map<string, SessionConfigurationSnapshot> {
  return new Map((archive.configurations ?? []).map(entry => [entry.configurationFingerprint, entry.configuration]));
}

/** Puts the configuration back exactly as it was signed. The result shares the configuration object. */
export function expandEvidence(item: ArchivedEvidence, configurations: Configurations): FullEvidence {
  if (!isCompactEvidence(item)) return item as FullEvidence;
  const payload = item.envelope.payload, configuration = configurations.get(payload.configurationFingerprint);
  if (!configuration) throw new Error('SESSION_EVIDENCE_INVALID');
  return { envelope: { ...item.envelope, payload: { ...payload, program: configuration.program, bindings: configuration.solution.bindings, limits: configuration.limits } }, content: { ...item.content, configuration: configuration as unknown as JsonObject } };
}

/** Every item in full form, for code that reads signed content (submission, single-item reads). */
export function expandArchiveEvidence(archive: SessionArchive): FullEvidence[] {
  const configurations = archiveConfigurations(archive);
  return archive.evidence.map(item => expandEvidence(item, configurations));
}

/** The configuration an item was signed with, whichever form it is stored in. */
export function evidenceConfiguration(archive: { configurations?: SessionArchiveConfiguration[] | undefined }, item: ArchivedEvidence): unknown {
  return isCompactEvidence(item) ? archiveConfigurations(archive).get(item.envelope.payload.configurationFingerprint) : item.content.configuration;
}

/** Equality of two stored forms of one envelope. The tag covers program, bindings and limits, so comparing
 * everything else plus the tag is enough, and it does not depend on which form either side is in. */
export function sameEvidenceEnvelope(a: ArchivedEvidenceEnvelope, b: ArchivedEvidenceEnvelope): boolean {
  const strip = ({ payload: { program: _program, bindings: _bindings, limits: _limits, ...payload }, ...rest }: ArchivedEvidenceEnvelope) => ({ ...rest, payload });
  return stableJson(strip(a)) === stableJson(strip(b));
}

/** Collects configurations while items are compacted. Seeded entries keep their position, new ones follow. */
export class ConfigurationRegistry {
  private readonly entries = new Map<string, { configuration: SessionConfigurationSnapshot }>();
  // Expanded items share their configuration objects, so canonical text is computed once per object.
  private readonly texts = new WeakMap<object, string>();
  constructor(seed: readonly SessionArchiveConfiguration[] = []) { for (const entry of seed) this.seed(entry.configurationFingerprint, entry.configuration); }
  has(fingerprint: string) { return this.entries.has(fingerprint); }
  get(fingerprint: string) { return this.entries.get(fingerprint)?.configuration; }
  /** Fixes the configuration a fingerprint stands for (e.g. one already stored). Items that differ stay full. */
  seed(fingerprint: string, configuration: SessionConfigurationSnapshot) { if (!this.entries.has(fingerprint)) this.entries.set(fingerprint, { configuration }); }
  /** The compact form of a full item, or the item unchanged when its copies are not one consistent configuration. */
  compact(item: ArchivedEvidence): ArchivedEvidence {
    if (isCompactEvidence(item)) return item;
    const { program, bindings, limits, ...payload } = item.envelope.payload, { configuration, ...content } = item.content;
    if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) return item;
    const candidate = configuration as unknown as SessionConfigurationSnapshot, fingerprint = payload.configurationFingerprint;
    const existing = this.entries.get(fingerprint), target = existing?.configuration ?? candidate;
    if (target !== candidate && this.text(target) !== this.text(candidate)) return item;
    if (this.text(program) !== this.text(target.program) || this.text(bindings) !== this.text(target.solution?.bindings) || this.text(limits) !== this.text(target.limits)) return item;
    if (!existing) this.entries.set(fingerprint, { configuration: candidate });
    return { envelope: { ...item.envelope, payload }, content };
  }
  private text(value: unknown) {
    if (!value || typeof value !== 'object') return stableJson(value);
    let text = this.texts.get(value);
    if (text === undefined) { text = stableJson(value); this.texts.set(value, text); }
    return text;
  }
  /** Entries in order, limited to the fingerprints compact items name. */
  configurations(evidence: readonly ArchivedEvidence[]): SessionArchiveConfiguration[] {
    const used = new Set(evidence.filter(isCompactEvidence).map(item => item.envelope.payload.configurationFingerprint));
    return [...this.entries].filter(([fingerprint]) => used.has(fingerprint)).map(([configurationFingerprint, entry]) => ({ configurationFingerprint, configuration: entry.configuration }));
  }
}

/** The archive with every compactable item compacted and each configuration listed once. Lossless. */
export function compactSessionArchive<T extends SessionArchive>(archive: T): T {
  const registry = new ConfigurationRegistry(archive.configurations), evidence = archive.evidence.map(item => registry.compact(item));
  const { configurations: _configurations, ...rest } = archive, configurations = registry.configurations(evidence);
  return { ...rest, evidence, ...(configurations.length ? { configurations } : {}) } as T;
}

/** Appends items in place (the server keeps one live archive object per session). */
export function appendArchiveEvidence(archive: SessionArchive, items: readonly ArchivedEvidence[]): void {
  const registry = new ConfigurationRegistry(archive.configurations);
  archive.evidence.push(...items.map(item => registry.compact(item)));
  const configurations = registry.configurations(archive.evidence);
  if (configurations.length) archive.configurations = configurations; else delete archive.configurations;
}
