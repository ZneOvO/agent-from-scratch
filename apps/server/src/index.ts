import { existsSync } from 'node:fs';
import { flushCompileCache } from 'node:module';
import { join, resolve } from 'node:path';
import { createProductionApplication } from './production';
import { createLauncherControl, readDesktopBootstrap } from './launcher-control';
import { createPersistentRealCallBudget } from './real-call-budget';

const webRoot = resolve('dist/web');
const managed = process.argv.includes('--launcher');
if (managed && !existsSync(resolve(webRoot, 'index.html'))) throw new Error('The packaged web application is missing.');
const desktop = managed ? await readDesktopBootstrap() : undefined;
const port = managed ? 3210 : Number(process.env['PORT'] ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid local port.');
const origins = [`http://127.0.0.1:${port}`];
if (process.env['NODE_ENV'] === 'development') origins.push('http://127.0.0.1:5173');
const ledgerPath = process.env['AGENT_LEARNING_REAL_CALL_LEDGER'];
if (ledgerPath && !desktop?.context.test) throw new Error('Real-call audit requires an explicit isolated desktop profile.');
const budget = ledgerPath ? await createPersistentRealCallBudget(ledgerPath) : undefined;
const { app, serviceInstance } = await createProductionApplication({ origins, ...(budget ? { beforeDispatch: budget.beforeDispatch } : {}), ...(desktop ? { agentSessionUserDataDirectory: join(desktop.context.dataRoot, 'level05') } : {}), ...(existsSync(webRoot) ? { webRoot } : {}) });
if (budget) app.addHook('onClose', async () => { await budget.close(); });
const control = desktop ? createLauncherControl(app, desktop) : undefined;
if (!control?.stopping) {
  await app.listen({ host: '127.0.0.1', port });
  const url = `http://127.0.0.1:${port}`;
  console.log(`Agent Learning: ${url}`);
  control?.ready(url, serviceInstance);
  // The desktop launcher sets NODE_COMPILE_CACHE; persist startup code now so a later
  // forced stop still leaves the next launch a warm cache. No-op when caching is off.
  flushCompileCache();
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
  if (control) control.stop(); else void app.close();
});
