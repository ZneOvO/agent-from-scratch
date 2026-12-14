import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
const evidence = 'docs/work-products/level-04-build-loop/g01/production'; mkdirSync(evidence, { recursive: true });
const child = spawn(process.execPath, ['dist/server/index.js'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: '3199', NODE_ENV: 'production' } });
let stdout = '', stderr = ''; child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
try {
  let health;
  for (let i = 0; i < 80; i++) { if (child.exitCode !== null) throw Error('Production server exited'); try { health = await globalThis.fetch('http://127.0.0.1:3199/api/v1/health'); break; } catch { await new Promise(resolve => setTimeout(resolve, 250)); } }
  if (!health?.ok) throw Error('No health response');
  const origin = 'http://127.0.0.1:3199'; const session = await globalThis.fetch(`${origin}/api/v1/sessions`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{"protocolVersion":"1.0.0"}' });
  const headers = { origin, cookie: session.headers.get('set-cookie').split(';')[0] };
  const course = (await (await globalThis.fetch(`${origin}/api/v1/courses/1.1.0`, { headers })).json()).course;
  if (course.levels.map(ref => ref.id).join(',') !== 'connect-model,compose-messages,call-tools,build-loop') throw Error('Published course mismatch');
  const level = (await (await globalThis.fetch(`${origin}/api/v1/levels/call-tools/1.0.0`, { headers })).json()).level;
  if (level.evaluation.trials !== 1 || level.challenge.limits.maxToolCalls !== 1) throw Error('Invalid third-level profile');
  const fourth = (await (await globalThis.fetch(`${origin}/api/v1/levels/build-loop/1.0.0`, { headers })).json()).level;
  if (fourth.challenge.limits.maxContextCodePoints !== 197632 || fourth.challenge.limits.maxModelCalls !== 6 || fourth.challenge.limits.maxToolCalls !== 4) throw Error('Invalid fourth-level public limits');
  const publicStatuses = [];
  for (const ref of course.levels) publicStatuses.push({ id: ref.id, status: (await globalThis.fetch(`${origin}/api/v1/levels/${ref.id}/${ref.version}`, { headers })).status });
  if (publicStatuses.some(s => s.status !== 200)) throw Error('Public level unavailable');
  const unpublishedStatus = (await globalThis.fetch(`${origin}/api/v1/levels/loop-agent/1.0.0`, { headers })).status;
  if (unpublishedStatus !== 404) throw Error('Unpublished runtime entry');
  const browserFiles = readdirSync('dist/web/assets').filter(path => path.endsWith('.js')); const browserText = browserFiles.map(file => readFileSync(`dist/web/assets/${file}`, 'utf8')).join('\n');
  const serverText = readFileSync('dist/server/index.js', 'utf8');
  if (/level04-only-deterministic|__level04|__n07|__n08|n09-explicit-fake|__n09|createTestIntegrations|createTestEvaluationService|TOOL_SOURCE_PASSED|TOOL_EVIDENCE_MISSING/.test(browserText)) throw Error('Private/test code in browser');
  if (/level04-only-deterministic|__level04|__n07|__n08|n09-explicit-fake|__n09|A changing tutorial title/.test(serverText)) throw Error('Test code in production server');
  const teaching = await globalThis.fetch(`${origin}/api/v1/teaching/call-tools-guide/1.0.0`, { headers });
  if (!teaching.ok) throw Error('Third teaching unavailable');
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let starts = 0;
  try {
    const context = await browser.newContext(); const page = await context.newPage();
    await page.route('**/api/v1/{runs,evaluations}', async route => { if (route.request().method() === 'POST') { starts++; await route.abort(); } else await route.continue(); });
    await page.goto(origin); await page.getByRole('button', { name: '建立新会话' }).click();
    await page.getByRole('button', { name: /^LLM Call/ }).click(); await page.getByRole('tab', { name: '配置', exact: true }).click();
    await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('');
    await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com');
    await page.getByLabel('模型名称', { exact: true }).fill('deepseek-v4-flash');
    await page.getByLabel('API key model').fill('PRODUCTION-SMOKE-NOT-A-REAL-KEY'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
    await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true');
    if (starts) throw Error('Binding triggered a run');
    await page.screenshot({ path: `${evidence}/default-binding.png`, mask: [page.getByLabel('API key model')] });
  } finally { await browser.close(); }
  const files = ['dist/server/index.js', 'dist/web/index.html', ...readdirSync('dist/web/assets').map(f => `dist/web/assets/${f}`)];
  writeFileSync(`${evidence}/build-hashes.json`, JSON.stringify(files.map(path => ({ path, bytes: readFileSync(path).length, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') })), null, 2));
  writeFileSync(`${evidence}/four-level-scope.json`, JSON.stringify({ publicStatuses, fourth, defaultBindingStarts: starts, realModelCalls: 0 }, null, 2));
  writeFileSync(`${evidence}/production.json`, JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), checkedAt: new Date().toISOString(), health: health.status, session: session.status, course, browserFiles, privateAndTestCodeAbsent: true, unpublishedStatus, teachingStatus: teaching.status, externalModelCalls: 0, externalWebpageCalls: 0 }, null, 2));
} finally { if (child.exitCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; } writeFileSync(`${evidence}/production.stdout.log`, stdout); writeFileSync(`${evidence}/production.stderr.log`, stderr); }
