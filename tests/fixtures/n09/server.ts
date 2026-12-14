import { resolve } from 'node:path';
import { toolsTestApplication } from './application';
const h = await toolsTestApplication('http://127.0.0.1:3199', resolve('dist/web'));
h.app.get('/__n09/state', () => ({ requests: h.requests, webpages: h.webpages, closed: h.closed }));
h.app.post<{ Body: { mode: string } }>('/__n09/mode', request => { h.setMode(request.body.mode); return { ok: true }; });
await h.app.listen({ host: '127.0.0.1', port: 3199 });
const close = async () => { await h.app.close(); process.exit(0); };
process.on('SIGTERM', () => { void close(); }); process.on('SIGINT', () => { void close(); });
