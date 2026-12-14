/** Formal host fixture server; uses the shipped service handshake and real runtime with fake gateway. */
import Fastify from 'fastify';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { CanvasGraphSchema } from '@agent-learning/contracts';
import { createLauncherControl, readDesktopBootstrap, registerDesktopBackend } from '../../../../../server/src/launcher-control';
import { runFixture } from './runner';
const channel = await readDesktopBootstrap();
if (!channel.context.test) throw new Error('Requires isolated desktop fixture profile');
const app = Fastify();
const instance = crypto.randomUUID();
registerDesktopBackend(app, { async active() { return { active: false }; }, async cancel() {}, async drain() {}, async restore() { throw new Error('Fixture has no credential operations'); } });
app.get('/api/v1/health', (_request, reply) => reply.header('X-Agent-Learning-Service-Instance', instance).send({ status: 'ok' }));
app.get('/', async (_request, reply) => reply.type('text/html').send(await readFile(resolve('dist/web/index.html'), 'utf8')));
app.get('/fixture.js', async (_request, reply) => reply.type('application/javascript').send(await readFile(resolve('dist/web/fixture.js'), 'utf8')));
app.post('/canvas-run', request => runFixture(CanvasGraphSchema.parse(request.body)));
const control = createLauncherControl(app, channel);
await app.listen({ host: '127.0.0.1', port: 3210 }); control.ready('http://127.0.0.1:3210', instance);
