/** Test-only server compiled into an extracted COPY by verify-package; never shipped. */
import Fastify from 'fastify';
import { readFile, appendFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createLauncherControl, readDesktopBootstrap, registerDesktopBackend } from '../../apps/server/src/launcher-control';
const channel = await readDesktopBootstrap();
if (!channel.context.test) throw new Error('Fixture requires isolated test profile');
const app = Fastify();
const instance = crypto.randomUUID();
const state = { active: false, cancelFails: false, drainFails: false, strictSelection: false, restored: 0, calls: 0, order: [] as string[] };
const selected = new Map<string, unknown>();
const canonical = (value: unknown): string => value !== null && typeof value === 'object' && !Array.isArray(value) ? '{' + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => JSON.stringify(key) + ':' + canonical(item)).join(',') + '}' : JSON.stringify(value);
const record = async (event: string) => { state.order.push(event); await appendFile(join(channel.context.dataRoot, 'fixture-order.jsonl'), JSON.stringify({ event }) + '\n'); };
registerDesktopBackend(app, {
  async active() { await record('active'); return { active: state.active }; },
  async cancel() { if (state.cancelFails) throw new Error('fixture'); await record('cancel'); state.active = false; },
  async drain() { if (state.drainFails) throw new Error('fixture'); await record('drain'); },
  async restore(input) {
    if (input.target.sessionId !== 'fixture-session' || input.target.workspaceId !== channel.context.workspaceId || input.secret !== 'dummy-native-fixture-secret') throw new Error('Invalid fixture binding');
    if (state.strictSelection && canonical({ target: input.target, connection: input.connection }) !== canonical(selected.get(input.target.bindingId))) throw new Error('Select exact metadata before restore');
    state.restored++; await record('restore');
    return { restored: true, binding: { bindingId: input.target.bindingId, state: 'bound', generation: state.restored, origin: new URL(input.connection.endpoint).origin, expiresAt: new Date(Date.now() + 60_000).toISOString() } };
  },
});
app.get('/api/v1/health', (_request, reply) => reply.header('X-Agent-Learning-Service-Instance', instance).send({ status: 'ok' }));
app.get('/', async (_request, reply) => reply.type('text/html').send(await readFile(resolve('dist/web/index.html'), 'utf8')));
app.get('/fixture.js', async (_request, reply) => reply.type('application/javascript').send(await readFile(resolve('dist/web/fixture.js'), 'utf8')));
app.get('/fixture-state', () => ({ ...state, receiptKeyPresent: channel.context.receiptKey.length > 32 }));
app.post<{ Body: Partial<typeof state> }>('/fixture-state', request => { for (const key of ['active', 'cancelFails', 'drainFails', 'strictSelection'] as const) if (typeof request.body[key] === 'boolean') state[key] = request.body[key]; return state; });
app.post<{ Body: { target: { bindingId: string }; connection: unknown } }>('/fixture-select', request => { selected.set(request.body.target.bindingId, request.body); return { selected: true }; });
app.post('/fixture-flush', async () => { await record('flush'); return { saved: true }; });
const control = createLauncherControl(app, channel);
await app.listen({ host: '127.0.0.1', port: 3210 }); control.ready('http://127.0.0.1:3210', instance);
