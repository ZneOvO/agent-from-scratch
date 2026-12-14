/** Native-only test server: real application handlers/private restore; no external transport. */
import { resolve, join } from 'node:path';
import { createApplicationCore } from '../../../server/src/application';
import { createCredentialVault } from '../../../server/credentials';
import { createLauncherControl, readDesktopBootstrap } from '../../../server/src/launcher-control';
import { createTestIntegrations } from '../../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../../packages/evaluation/testing';
import { createCourseRegistration } from '../../../../packages/levels/server';
const channel = await readDesktopBootstrap();
if (!channel.context.test) throw new Error('Isolated test desktop required');
const vault = createCredentialVault(); let external = 0;
const host = createTestIntegrations(vault.transport, { dns: async () => { external++; throw new Error('External DNS forbidden'); }, dispatch: async () => { external++; throw new Error('External requests forbidden'); } });
const { app, serviceInstance } = await createApplicationCore({ origins: ['http://127.0.0.1:3210'], webRoot: resolve('dist/web'), registration: createCourseRegistration(), vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, agentSessionUserDataDirectory: join(channel.context.dataRoot, 'fixture-level05') });
app.get('/fixture-counts', () => ({ external }));
const control = createLauncherControl(app, channel);
await app.listen({ host: '127.0.0.1', port: 3210 }); control.ready('http://127.0.0.1:3210', serviceInstance);
