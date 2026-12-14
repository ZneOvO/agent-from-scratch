import { defineConfig, mergeConfig } from 'vite';
import root from '../../../vite.config.ts';
// Preserve the page Host through the local proxy so the genuine same-origin guard stays enabled.
const web = new URL(process.env.TUTORIAL_WEB_ORIGIN ?? 'http://127.0.0.1:5184');
const fixtureProxy = { target: process.env.TUTORIAL_SERVICE_ORIGIN ?? 'http://127.0.0.1:3194', changeOrigin: false, headers: { host: web.host } };
export default mergeConfig(root, defineConfig({ server: { host: '127.0.0.1', port: Number(web.port), strictPort: true, proxy: { '/api': fixtureProxy, '/fixture-': fixtureProxy } } }));
