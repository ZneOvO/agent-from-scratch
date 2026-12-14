import { defineConfig, mergeConfig } from 'vite';
import root from '../../../../../vite.config.ts';
export default mergeConfig(root, defineConfig({ server: { host: '127.0.0.1', port: 5192, strictPort: true } }));
