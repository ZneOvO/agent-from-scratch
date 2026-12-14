import { createServer } from 'vite';
process.env.CANVAS_UI_PORT = '5305';
process.env.CANVAS_UI_ORIGIN = 'http://127.0.0.1:5294';
await import('../canvas-workbench/server');
const vite = await createServer({ server: { host: '127.0.0.1', port: 5294, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:5305', headers: { host: '127.0.0.1:5294' } }, '/fixture-': { target: 'http://127.0.0.1:5305', headers: { host: '127.0.0.1:5294' } } } } });
await vite.listen();
console.log('n04 headless fixture: http://127.0.0.1:5294');
