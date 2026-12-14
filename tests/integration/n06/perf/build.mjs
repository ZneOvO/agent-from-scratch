import { build } from 'esbuild';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
const [source, label] = process.argv.slice(2);
const out = resolve('test-results/n06-perf',label,'bundle'); mkdirSync(out,{recursive:true});
await build({ entryPoints: [resolve('tests/integration/n06/perf/entry.jsx')], outdir: out, bundle: true, format: 'esm', splitting: true, minify: true, sourcemap: true, define: { 'process.env.NODE_ENV': '"production"' }, alias: { '@source': resolve(source), '@agent-learning/contracts': resolve(source,'packages/contracts/src/index.ts'), 'react': resolve('node_modules/react'), 'react-dom/client': resolve('node_modules/react-dom/profiling.js') }, jsx: 'automatic', loader: { '.svg':'dataurl' } });
writeFileSync(resolve(out,'index.html'), '<!doctype html><meta charset="utf-8"><title>Isolated actual SessionWorkspace performance</title><link rel="stylesheet" href="entry.css"><div id="root"></div><script type="module" src="entry.js"></script>');
console.log(JSON.stringify({source:resolve(source),label,out,production:true,reactProfiling:true,entry:'Actual SessionWorkspace; test controller only supplies saved submission; all mutations blocked'}));
