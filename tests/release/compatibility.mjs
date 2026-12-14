/* global window, localStorage, sessionStorage */
import { chromium, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { production, storage, save, evidence, buildManifest } from './common.mjs';

const fake = 'R01-N06-FAKE-CREDENTIAL-NOT-REAL', service = await production(), observations = [];
const browsers = [];
try {
  const browserMatrix = [['Edge', chromium, { channel: 'msedge' }]];
  for (const [name, engine, launchOptions] of browserMatrix) {
    const browser = await engine.launch({ ...launchOptions, headless: true }); browsers.push(browser);
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' }); const page = await context.newPage(); page.setDefaultTimeout(15000);
    const errors = [], executions = [], credentialBindings = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/v1/{runs,evaluations}', async route => { if (route.request().method() === 'POST') { executions.push(route.request().url()); await route.abort('blockedbyclient'); } else await route.continue(); });
    page.on('response', response => { if (response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/credentials') credentialBindings.push(response.status()); });
    await page.goto(service.origin); await page.getByRole('button', { name: '建立新会话', exact: true }).click();
    const nav = page.getByRole('navigation', { name: '课程导航' }); await expect(nav.getByRole('button')).toHaveCount(3); await expect(nav.getByRole('button').nth(1)).toBeDisabled(); await expect(nav.getByRole('button').nth(2)).toBeDisabled();
    await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com'); await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash'); await page.getByLabel('当前输入', { exact: true }).fill(`R01 ${name} 本地草稿恢复，未运行。`);
    await page.getByLabel('API key model').fill(fake); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '查看教学', exact: true }).click(); await expect(page.locator('.teaching')).toContainText('DeepSeek'); await page.getByRole('button', { name: '返回关卡继续配置', exact: true }).click();
    await expect.poll(async () => JSON.stringify(await storage(page)).includes(`R01 ${name} 本地草稿恢复`)).toBe(true); await page.reload();
    await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue(`R01 ${name} 本地草稿恢复，未运行。`); await expect(page.getByLabel('API key model')).toHaveValue('');
    const supported = await page.evaluate(() => Boolean(window.showOpenFilePicker && window.showSaveFilePicker));
    const persisted = await storage(page), extraStorage = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
    if (JSON.stringify({ persisted, extraStorage, errors }).includes(fake)) throw Error('Secret leaked to durable workspace or error');
    await page.screenshot({ path: resolve(evidence, `${name.toLowerCase()}-local.png`), mask: [page.getByLabel('API key model')] });
    const course = (await (await page.request.get(`${service.origin}/api/v1/courses/1.0.0`, { headers: { origin: service.origin } })).json()).course;
    const unpublishedStatus = (await page.request.get(`${service.origin}/api/v1/levels/loop-agent/1.0.0`, { headers: { origin: service.origin } })).status();
    const futureText = JSON.stringify(course.futureRoute);
    if (unpublishedStatus !== 404 || course.levels.map(item => item.id).join(',') !== 'connect-model,compose-messages,call-tools' || !['尚未开放', '第四关', 'Skill', '上下文', 'MCP', '综合挑战'].every(term => futureText.includes(term))) throw Error('Published scope mismatch');
    observations.push({ name, version: browser.version(), supportedFsa: supported, draftRestored: true, reloadKeyEmpty: true, teachingReturnRetained: true, nativeOperationsProven: false, credentialBindings, blockedExecutionRequests: executions, errors, course, unpublishedStatus, privacy: { workspaceAndWebStorageSecretAbsent: true } });
    save('compatibility-progress.json', { observations, paidRequests: 0 });
    if (errors.length || executions.length) throw Error('Browser error or unexpected execution'); await browser.close();
  }
  const files = readdirSync('dist/web/assets').filter(item => item.endsWith('.js')), web = files.map(item => readFileSync(`dist/web/assets/${item}`, 'utf8')).join('\n'), server = readFileSync('dist/server/index.js', 'utf8');
  const webForbidden = ['createTestIntegrations', 'createTestEvaluationService', 'TOOL_SOURCE_PASSED', 'TOOL_EVIDENCE_MISSING', '__g01', '__n07', '__n08', '__n09', 'n09-explicit-fake'];
  const serverForbidden = ['n09-explicit-fake', '__n09', '__n08', '__n07', '__g01', 'A changing tutorial title'];
  if (webForbidden.some(term => web.includes(term)) || serverForbidden.some(term => server.includes(term))) throw Error('Private judge/test source in release bundle');
  save('compatibility.json', { status: 'covered_checks_passed', node: process.version, observations, excludedByUser: ['Firefox compatibility/testing'], boundary: { browserFiles: files, webForbidden, serverForbidden, forbiddenAbsent: true }, paidRequests: 0 }); save('build-manifest.json', buildManifest());
  console.log('Actual Edge local checks passed, zero model requests. Firefox is excluded by the user.');
} finally { for (const browser of browsers) await browser.close(); save('compatibility-cleanup.json', await service.close()); }
