import { resolve, join } from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage, createSessionControlPackage } from '../../../packages/levels/server';
import { fixtureDispatcher, FIXTURE_RECEIPT_KEY, FIXTURE_WORKSPACE } from '../../fixtures/canvas';
import type { FixtureBehavior } from '../../fixtures/canvas';
import { createLauncherControl, readDesktopBootstrap } from '../../../apps/server/src/launcher-control';
const native = process.env.CANVAS_UI_NATIVE === '1' ? await readDesktopBootstrap() : undefined;
const port = native ? 3210 : Number(process.env.CANVAS_UI_PORT ?? 3196);
const directory = native ? join(native.context.dataRoot, 'canvas-ui-fixture') : process.env.CANVAS_UI_DATA ?? await mkdtemp(join(tmpdir(), 'canvas-ui-'));
const behavior: FixtureBehavior = {};
let release: (() => void) | undefined;
const vault = createCredentialVault(), wire = fixtureDispatcher(behavior);
let aborted = 0;
const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => {
  const abort = () => { aborted++; release?.(); };
  request.signal.addEventListener('abort', abort, { once: true });
  try { return await wire.dispatch(request); } finally { request.signal.removeEventListener('abort', abort); }
} });
const registration = createCourseRegistration({ packages: [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage(), createSessionControlPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test', requiredEvidenceOrigin: 'test' } })) });
const { app, serviceInstance } = await createApplicationCore({ origins: [process.env.CANVAS_UI_ORIGIN ?? `http://127.0.0.1:${port}`], webRoot: resolve('dist/web'), registration, vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, canvasStorage: { directory, workspaceId: native?.context.workspaceId ?? FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY }, agentSessionUserDataDirectory: join(directory, 'level05') });
app.get('/fixture-counts', () => ({ ...wire.counts(), aborted, external: { model: 0, webpage: 0, dns: 0 } }));
// Isolated fixture only: actual serialized adapter bodies, without credential headers.
app.get('/fixture-requests', () => wire.requests);
app.post('/fixture-hold', () => { behavior.hold = new Promise<void>(resolve => { release = resolve; }); return { held: true }; });
app.post('/fixture-release', () => { release?.(); delete behavior.hold; return { released: true }; });
const control = native ? createLauncherControl(app, native) : undefined;
await app.listen({ host: '127.0.0.1', port }); control?.ready(`http://127.0.0.1:${port}`, serviceInstance);
