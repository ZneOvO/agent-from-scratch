import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
const evidence = 'docs/work-products/v0.1-local-first-three/N08';
const child = spawn(process.execPath, ['dist/server/index.js'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: '3199', NODE_ENV: 'production' } });
let stdout = '', stderr = ''; child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
try {
  let health;
  for (let i = 0; i < 80; i++) { if (child.exitCode !== null) throw Error('Production server exited'); try { health = await globalThis.fetch('http://127.0.0.1:3199/api/v1/health'); break; } catch { await new Promise(resolve => setTimeout(resolve, 250)); } }
  if (!health?.ok) throw Error('No health response');
  const origin = 'http://127.0.0.1:3199'; const session = await globalThis.fetch(`${origin}/api/v1/sessions`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{"protocolVersion":"1.0.0"}' });
  const headers = { origin, cookie: session.headers.get('set-cookie').split(';')[0] };
  const course = await (await globalThis.fetch(`${origin}/api/v1/courses/1.0.0`, { headers })).json();
  const level = await (await globalThis.fetch(`${origin}/api/v1/levels/connect-model/1.0.0`, { headers })).json();
  if (JSON.stringify(course.course.levels.map(item => item.id)) !== JSON.stringify(['connect-model', 'compose-messages']) || level.level.evaluation.trials !== 1) throw Error('Published course mismatch');
  const browserFiles = readdirSync('dist/web/assets').filter(path => path.endsWith('.js'));
  const browserText = browserFiles.map(file => readFileSync(`dist/web/assets/${file}`, 'utf8')).join('\n');
  if (/n08-explicit-fake|__n08|createTestIntegrations|createTestEvaluationService|连接成功，收到真实完整非空回复。|reply\.message\.content|第四轮同一次真实回复通过。/.test(browserText)) throw Error('Private/test code in browser');
  const second = await (await globalThis.fetch(`${origin}/api/v1/levels/compose-messages/1.0.0`, { headers })).json();
  if (second.level.allowedPurposes.join(',') !== 'teaching,evaluation' || second.level.challenge.limits.maxOutputTokens !== 1024) throw Error('Second package mismatch');
  const guide = await globalThis.fetch(`${origin}/api/v1/teaching/compose-messages-guide/1.0.0`, { headers });
  if (!guide.ok) throw Error('Second teaching missing');
  const imageStatuses = await Promise.all(['request-flow.svg', 'account-route.svg'].map(async image => ({ image, status: (await globalThis.fetch(`${origin}/teaching/connect-model/${image}`)).status })));
  if (imageStatuses.some(item => item.status !== 200)) throw Error('Missing teaching image');
  writeFileSync(`${evidence}/production.json`, JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), checkedAt: new Date().toISOString(), health: health.status, session: session.status, course: course.course, browserFiles, privateAndTestCodeAbsent: true, secondLevel: second.level.id, secondGuide: guide.status, imageStatuses, externalModelCalls: 0 }, null, 2));
} finally { if (child.exitCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; } writeFileSync(`${evidence}/production.stdout.log`, stdout); writeFileSync(`${evidence}/production.stderr.log`, stderr); }
