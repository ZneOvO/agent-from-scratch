import { resolve } from 'node:path';
import { courseTestApplication } from './application';
const { app, requests } = await courseTestApplication('http://127.0.0.1:3197', resolve('dist/web'));
app.get('/__n07/state', () => ({ requests, requestCount: requests.length }));
await app.listen({ host: '127.0.0.1', port: 3197 });
const close = async () => { await app.close(); process.exit(0); };
process.on('SIGTERM', () => { void close(); }); process.on('SIGINT', () => { void close(); });
