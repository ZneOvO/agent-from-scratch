import { resolve } from 'node:path';
import { testApplication } from './application';

const port = 3187;
const { app, requests } = await testApplication({ origin: `http://127.0.0.1:${port}`, webRoot: resolve('dist/web') });
// Deliberately outside the production entry graph; records wire bodies without headers or credentials.
app.get('/__g01/state', () => ({ requestCount: requests.length, requests }));
await app.listen({ host: '127.0.0.1', port });
console.log(`G01 isolated fixture: http://127.0.0.1:${port}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void app.close(); });
