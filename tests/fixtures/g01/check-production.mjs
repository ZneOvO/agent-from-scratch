import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { once } from 'node:events';

const evidence = resolve('docs/work-products/v0.1-local-first-three/G01');
const child = spawn(process.execPath, ['dist/server/index.js'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: '3191', NODE_ENV: 'production' } });
let stdout = '', stderr = ''; child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
try {
  let health;
  for (let index = 0; index < 80; index++) {
    if (child.exitCode !== null) throw new Error('Built application exited before readiness.');
    try { health = await globalThis.fetch('http://127.0.0.1:3191/api/v1/health'); break; } catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
  if (!health?.ok) throw new Error('Built application did not become ready.');
  const index = await globalThis.fetch('http://127.0.0.1:3191/');
  const session = await globalThis.fetch('http://127.0.0.1:3191/api/v1/sessions', { method: 'POST', headers: { origin: 'http://127.0.0.1:3191', 'content-type': 'application/json' }, body: JSON.stringify({ protocolVersion: '1.0.0' }) });
  if (!session.ok) throw new Error('Built session route failed.');
  const cookie = session.headers.get('set-cookie').split(';')[0];
  const courseResponse = await globalThis.fetch('http://127.0.0.1:3191/api/v1/courses/1.0.0', { headers: { origin: 'http://127.0.0.1:3191', cookie } });
  const course = await courseResponse.json();
  const files = ['dist/web', 'dist/server'].flatMap(dir => readdirSync(dir, { recursive: true }).map(name => `${dir}/${name}`)).filter(name => /\.(?:html|css|js|map)$/.test(name));
  const matches = files.filter(file => /g01-mechanism|test-only-model|createTestIntegrations|createTestEvaluationService|explicit-fixture-key/.test(readFileSync(file, 'utf8')));
  if (matches.length || !index.ok || !courseResponse.ok) throw new Error('Production output verification failed.');
  writeFileSync(resolve(evidence, 'production-start.json'), JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), node: process.version, startCommand: 'node dist/server/index.js', host: '127.0.0.1', port: 3191, healthStatus: health.status, health: await health.json(), indexStatus: index.status, sessionStatus: session.status, courseStatus: courseResponse.status, course, productionFiles: files, forbiddenFixtureMatches: matches, testedAt: new Date().toISOString() }, null, 2));
} finally {
  // Retain only this child handle; no process enumeration, desktop window or generic kill command.
  if (child.exitCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; }
  writeFileSync(resolve(evidence, 'start.stdout.log'), stdout); writeFileSync(resolve(evidence, 'start.stderr.log'), stderr);
}
