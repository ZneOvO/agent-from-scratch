import { vi } from 'vitest';
import type { ConnectionTarget, CredentialBindingStatus, SessionResponse } from '@agent-learning/contracts';
import { fixtureSessionResponse } from '../../../packages/contracts/fixtures';
import { SavedConnectionSchema } from '../src/local-backend/connection-schema';
import { ConnectionSelections } from '../src/local-backend/connection-selections';
import { CanvasConnectionController, CanvasConnectionRegistry, canvasConnectionApi, officialConnection } from '../src/credentials/connection-controller';
import type { GreetingResult } from '../src/credentials/greeting';
import type { PageBridge, SavedConnection, CredentialReference, ImportResult } from '../src/workspace/page-bridge';
export const dummy = ['dummy', 'n02', 'never-real'].join('-');
export const workspaceId = 'd8060310-baa0-452d-bb5d-93878a18d011';
export function connectionFixture(initial = officialConnection(), saved: SavedConnection[] = []) {
  const calls: string[] = [];
  /** 打招呼时服务商怎么答。测试改它就换一种结果；默认打得通。 */
  const phone: { answer: GreetingResult } = { answer: { ok: true, reply: '听得到，您请说。', model: 'fixture-model' } };
  const session: SessionResponse = { ...fixtureSessionResponse, credentials: [] };
  const bindings = new Map<string, CredentialBindingStatus>();
  const savedItems = new Map(saved.map(item => [item.id, structuredClone(item)]));
  const secrets = new Map<string, string>(), savedSecrets = new Map(saved.map(item => [item.id, `${dummy}-${item.id}`]));
  const pending = new Map<string, { connection: SavedConnection; target: ConnectionTarget }>(), references = new Map<string, CredentialReference>();
  function revoke(id: string) { const previous = bindings.get(id); if (previous) bindings.set(id, { ...previous, state: 'revoked', generation: previous.generation + 1 }); secrets.delete(id); session.credentials = [...bindings.values()]; }
  const missing = (id: string): CredentialBindingStatus => ({ bindingId: id, generation: 0, state: 'missing', origin: 'https://unbound.invalid', expiresAt: null });
  const selections = new ConnectionSelections({
    revoke: (_session, id) => revoke(id), describe: (_session, id) => bindings.get(id) ?? missing(id),
    copy: (_session, from, to) => { const source = bindings.get(from), secret = secrets.get(from); if (source?.state !== 'bound' || !secret) return null; const binding = { ...source, bindingId: to, generation: (bindings.get(to)?.generation ?? 0) + 1 }; bindings.set(to, binding); secrets.set(to, secret); session.credentials = [...bindings.values()]; return binding; },
  });
  function bind(target: ConnectionTarget, connection: SavedConnection, secret: string) {
    selections.require(target, SavedConnectionSchema.parse(connection));
    const binding: CredentialBindingStatus = { bindingId: target.bindingId, state: 'bound', generation: (bindings.get(target.bindingId)?.generation ?? 0) + 1, origin: new URL(connection.endpoint).origin, expiresAt: null };
    bindings.set(target.bindingId, binding); secrets.set(target.bindingId, secret); session.credentials = [...bindings.values()]; selections.bound(target, binding); return binding;
  }
  const transport = vi.fn<typeof fetch>(async (url, init) => {
    const path = String(url); calls.push(path); const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    try {
      if (path.endsWith('/workspace')) return Response.json({ workspaceId });
      if (path.endsWith('/connection-scope')) return Response.json(selections.activate(body));
      if (path.endsWith('/connection')) return Response.json({ selected: true, binding: selections.select(body.target, body.connection) });
      if (path.endsWith('/connection-bind')) return Response.json({ binding: bind(body.target, body.connection, body.secret) });
      if (path.endsWith('/connection-status')) return Response.json({ binding: selections.status(body, bindings.get(body.bindingId) ?? { bindingId: body.bindingId, generation: 0, state: 'missing', origin: 'https://unbound.invalid', expiresAt: null }) });
      if (path.endsWith('/connection-greet')) { if (selections.status(body, bindings.get(body.bindingId) ?? missing(body.bindingId))?.state !== 'bound') throw new Error('Not connected'); return Response.json(phone.answer); }
      if (path.endsWith('/connection-unbind')) { selections.unbind(body); return Response.json({ unbound: true }); }
      throw new Error('External traffic forbidden');
    } catch { return Response.json({ error: { code: 'CONNECTION_SCOPE' } }, { status: 403 }); }
  });
  const api = {
    getSession: vi.fn(async () => structuredClone(session)),
  };
  const imported = { id: 'imported', provider: 'custom', endpoint: 'https://third-party.example/v1', model: 'explicit-third-model', options: { temperature: 0.2 } };
  const bridge: PageBridge = {
    getTutorialVisibility: () => true, subscribeTutorialVisibility: () => () => {},
    workspaceId: vi.fn(async () => workspaceId),
    listConnections: vi.fn(async () => [...savedItems.values()]),
    saveConnection: vi.fn(async (connection, secret) => { calls.push('save'); if (savedItems.has(connection.id)) throw new Error('Overwrite forbidden'); savedItems.set(connection.id, structuredClone(connection)); savedSecrets.set(connection.id, secret); }),
    restoreConnection: vi.fn(async (connection, target) => { calls.push('restore'); if (JSON.stringify(savedItems.get(connection.id)) !== JSON.stringify(connection)) throw new Error('Mismatch'); return { restored: true as const, binding: bind(target, connection, savedSecrets.get(connection.id)!) }; }),
    removeConnection: vi.fn(async id => { calls.push('remove'); savedItems.delete(id); savedSecrets.delete(id); }),
    importConnection: vi.fn(async (target): Promise<ImportResult> => { const token = crypto.randomUUID(); pending.set(token, { connection: imported, target }); return { importToken: token, connection: imported, bindingId: 'old-binding', format: 'credential-v1' }; }),
    confirmImport: vi.fn(async (token, connection, target) => { calls.push('confirm'); const item = pending.get(token); pending.delete(token); if (!item || JSON.stringify(item.target) !== JSON.stringify(target)) throw new Error('Invalid reference'); const binding = bind(target, connection, dummy); const credential = { token: crypto.randomUUID(), connection, target }; references.set(credential.token, credential); return { restored: true as const, binding, credential }; }),
    cancelImport: vi.fn(async token => { pending.delete(token); }),
    rememberImportedConnection: vi.fn(async (reference, connection = reference.connection) => { if (!references.has(reference.token)) throw new Error('Expired reference'); savedItems.set(connection.id, connection); savedSecrets.set(connection.id, dummy); }),
    releaseImportedConnection: vi.fn(async token => { references.delete(token); }),
    exportConnection: vi.fn(async source => { if (typeof source === 'object' && 'token' in source && !references.has(source.token)) throw new Error('Expired reference'); return { exported: true as const }; }),
    registerFlush: () => () => undefined, dispose: () => undefined,
  };
  const canvas = canvasConnectionApi(transport);
  const controller = new CanvasConnectionController(api, canvas, bridge, 'model', initial);
  const registry = new CanvasConnectionRegistry(api, canvas, bridge);
  return { phone, controller, registry, canvas, api, bridge, transport, calls, session, imported, savedItems, savedSecrets, bindings, secrets, pending, references, selections };
}
