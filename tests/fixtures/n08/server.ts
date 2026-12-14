import { resolve } from 'node:path';
import { composeTestApplication } from './application';
const { app, requests } = await composeTestApplication('http://127.0.0.1:3198', resolve('dist/web'));
app.get('/__n08/state', () => ({ requests, requestCount: requests.length }));
await app.listen({ host: '127.0.0.1', port: 3198 });
const close = async () => { await app.close(); process.exit(0); };
process.on('SIGTERM', () => { void close(); }); process.on('SIGINT', () => { void close(); });
