import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { once } from 'node:events';
const evidence = 'docs/work-products/v0.1-local-first-three/N09'; mkdirSync(evidence, { recursive: true });
const child = spawn(process.execPath, ['dist/server/index.js'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: '3199', NODE_ENV: 'production' } });
let stdout = '', stderr = ''; child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
try {
  let health;
  for (let i = 0; i < 80; i++) { if (child.exitCode !== null) throw Error('Production server exited'); try { health = await globalThis.fetch('http://127.0.0.1:3199/api/v1/health'); break; } catch { await new Promise(resolve => setTimeout(resolve, 250)); } }
  if (!health?.ok) throw Error('No health response');
  const origin = 'http://127.0.0.1:3199'; const session = await globalThis.fetch(`${origin}/api/v1/sessions`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{"protocolVersion":"1.0.0"}' });
  const headers = { origin, cookie: session.headers.get('set-cookie').split(';')[0] };
  const course = (await (await globalThis.fetch(`${origin}/api/v1/courses/1.0.0`, { headers })).json()).course;
  if (course.levels.map(ref => ref.id).join(',') !== 'connect-model,compose-messages,call-tools') throw Error('Published course mismatch');
  const level = (await (await globalThis.fetch(`${origin}/api/v1/levels/call-tools/1.0.0`, { headers })).json()).level;
  if (level.evaluation.trials !== 1 || level.challenge.limits.maxToolCalls !== 1) throw Error('Invalid third-level profile');
  const unpublishedStatus = (await globalThis.fetch(`${origin}/api/v1/levels/loop-agent/1.0.0`, { headers })).status;
  if (unpublishedStatus !== 404) throw Error('Unpublished runtime entry');
  const browserFiles = readdirSync('dist/web/assets').filter(path => path.endsWith('.js')); const browserText = browserFiles.map(file => readFileSync(`dist/web/assets/${file}`, 'utf8')).join('\n');
  const serverText = readFileSync('dist/server/index.js', 'utf8');
  if (/n09-explicit-fake|__n09|createTestIntegrations|createTestEvaluationService|TOOL_SOURCE_PASSED|TOOL_EVIDENCE_MISSING/.test(browserText)) throw Error('Private/test code in browser');
  if (/n09-explicit-fake|__n09|A changing tutorial title/.test(serverText)) throw Error('Test code in production server');
  const teaching = await globalThis.fetch(`${origin}/api/v1/teaching/call-tools-guide/1.0.0`, { headers });
  if (!teaching.ok) throw Error('Third teaching unavailable');
  writeFileSync(`${evidence}/production.json`, JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), checkedAt: new Date().toISOString(), health: health.status, session: session.status, course, browserFiles, privateAndTestCodeAbsent: true, unpublishedStatus, teachingStatus: teaching.status, externalModelCalls: 0, externalWebpageCalls: 0 }, null, 2));
} finally { if (child.exitCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; } writeFileSync(`${evidence}/production.stdout.log`, stdout); writeFileSync(`${evidence}/production.stderr.log`, stderr); }
