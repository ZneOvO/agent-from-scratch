/* global Buffer */
import { readFileSync, existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { save, evidence, production, storage, conversation, sha256, testedCommit } from './common.mjs';

// Manager-authorized single corrected batch after the first batch's valid goal
// failure. Earlier five requests retain CNY 0.384192 reservation; this separate
// batch reserves at most CNY 0.370944. Never delete/reuse either journal.
// Manual-only actual provider path. No Playwright test runner, trace, HAR or video.
// The journal is written BEFORE forwarding each local launch request. Rerunning a
// used journal is refused, including when a provider request failed or was stopped.
const args = process.argv.slice(2), credentialPath = args[args.indexOf('--credentials') + 1], cap = Number(args[args.indexOf('--max-cny') + 1]);
if (!args.includes('--credentials') || !isAbsolute(credentialPath ?? '') || !args.includes('--max-cny') || !(cap > 0 && cap <= 0.370944)) throw Error('Explicit absolute credential path and authorized --max-cny <= 0.370944 required');
const secret = readFileSync(credentialPath, 'utf8').trim(); if (!/^sk-[A-Za-z0-9_-]+$/.test(secret)) throw Error('Dedicated raw-key input is not valid');
const endpoint = 'https://api.deepseek.com', model = 'deepseek-flash';
const system = '你是耐心的学习计划助手。简明回答，控制在180字以内。';
const jsonInstruction = 'goal 字段的值必须精确为字符串 Python。只输出纯 JSON，不要代码围栏或解释。字段为 goal（字符串）、sessionsPerWeek（数字）、minutesPerSession（数字）、activities（恰好三个非空字符串）。保留历史中的目标、每次时长与每周次数。';
const prompts = ['我想学习 Python，帮我制定入门计划。', '每次只能学习 30 分钟。', '改成每周三次，目标和每次时长保持不变。', '请按规定格式输出最新计划。'];
const purpose = '读取公开静态网页的标题、正文与来源信息。', urlDescription = '从用户任务中取出的完整公开网页 URL。';
const stages = [
  { name: 'connect-model', levelId: 'connect-model', bytesCeiling: 8000, output: 512, expectedMessages: 1 },
  ...prompts.map((prompt, index) => ({ name: `compose-round-${index + 1}`, levelId: 'compose-messages', bytesCeiling: 20000, output: 1024, expectedMessages: 2 + 2 * index, currentInput: prompt, system: index === 3 ? system + '\n' + jsonInstruction : system })),
  { name: 'call-tools', levelId: 'call-tools', bytesCeiling: 8000, output: 512, expectedMessages: 2 }
].map(stage => ({ ...stage, maximumInputTokens: stage.bytesCeiling + 2048, maximumCny: ((stage.bytesCeiling + 2048) * 2 + stage.output * 8) / 1000000 }));
const maximumCny = stages.reduce((sum, item) => sum + item.maximumCny, 0);
if (maximumCny > cap) throw Error('Fixed path reservations exceed authorization');
const budget = { allocationCny: cap, taskConservativeAlreadyReservedCny: 0.584192, nodePriorReservedCny: 0.384192, taskUpperAfterThisBatchCny: 0.584192 + maximumCny, nodeUpperAfterThisBatchCny: 0.384192 + maximumCny, currency: 'CNY', pricingSource: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing', pricingChecked: '2026-09-24', inputCacheMissPerMillion: 2, outputPerMillion: 8, inputBound: 'Actual JSON messages and tools UTF-8 bytes + 2048 formatting allowance; per-stage ceiling checked before launch. History is actual earlier output, never invented or trimmed; if too large the path stops before sending.', stages, conservativePathMaximumCny: maximumCny, maximumModelRequests: 6, maximumWebpageCalls: 1, retryCount: 0, providerBillingHardCap: false };
if (args.includes('--preflight')) { save('corrected-real-preflight.json', { checkedAt: new Date().toISOString(), credentialAvailable: true, credentialFormat: 'raw-key', endpoint, model, thinking: 'disabled', budget, handwritten: { system, jsonInstruction, prompts, purpose, urlDescription }, paidRequests: 0 }); console.log(JSON.stringify({ testedCommit, maximumCny, stages: stages.map(({ name, maximumCny }) => ({ name, maximumCny })), paidRequests: 0 })); process.exit(0); }
if (existsSync(resolve(evidence, 'corrected-real-journal.json'))) throw Error('Existing paid journal: review the prior allocation, do not retry automatically');
const service = await production(); let browser, page; const journal = [], launches = [], errors = [], observations = [], reports = [];
let allowLaunch = false, routeFailure, totalReserved = 0;
const privateValues = [secret];
async function collectReports() {
  if (!page) return;
  reports.length = 0;
  for (const launch of await Promise.all(launches)) {
    const handle = launch.body.handle; if (!handle) { reports.push({ launchRejected: launch.body }); continue; }
    const evaluation = handle.evaluationId ? await (await page.request.get(`${service.origin}/api/v1/evaluations/${handle.evaluationId}`, { headers: { origin: service.origin } })).json() : undefined;
    const runId = handle.runId ?? evaluation?.report?.slots[0]?.attempts[0]?.runId;
    if (!runId) { reports.push({ evaluation, runNotStarted: true }); continue; }
    const run = await (await page.request.get(`${service.origin}/api/v1/runs/${runId}`, { headers: { origin: service.origin } })).json(), requests = [], results = [];
    for (const call of run.report.calls) {
      if (call.origin !== 'real') throw Error('Non-real production evidence');
      for (const [ref, bucket] of [[call.requestRef, requests], [call.resultRef, results]]) {
        if (!ref) continue;
        const value = await (await page.request.get(`${service.origin}/api/v1/content/${ref.contentId}?runId=${runId}`, { headers: { origin: service.origin } })).json(), bytes = Buffer.from(JSON.stringify(value.content));
        if (value.runId !== runId || value.contentRef.digest !== ref.digest || value.contentRef.mediaType !== ref.mediaType || sha256(bytes) !== ref.digest || bytes.length !== ref.byteLength) throw Error('Actual content reference mismatch'); bucket.push(value);
      }
    }
    reports.push({ evaluation, run, requests, results });
  }
  save('corrected-real-reports.json', { reports, observations, journal, capturedAt: new Date().toISOString() }, privateValues);
}
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' }); page = await context.newPage(); page.setDefaultTimeout(15000);
  page.on('pageerror', error => { if (error.message.includes(secret)) errors.push('SECRET_IN_ERROR'); else errors.push(error.message); });
  await page.route('**/api/v1/{runs,evaluations}', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    try {
      const body = route.request().postDataJSON(), stage = stages[journal.length];
      if (!allowLaunch || !stage || body.levelId !== stage.levelId) throw Error('Unexpected execution; refused before sending');
      allowLaunch = false;
      const bindings = body.solution.bindings.filter(item => item.kind === 'model');
      if (bindings.length !== 1 || bindings[0].endpoint !== endpoint || bindings[0].model !== model) throw Error('Unauthorized connection');
      const calls = body.solution.agents.flatMap(agent => agent.flow.nodes).filter(node => node.kind === 'llm.call');
      if (calls.length !== 1 || calls[0].config.maxOutputTokens !== stage.output) throw Error('Unexpected model declaration/output bound');
      const declaration = calls[0].config.tools, messages = body.input.messages;
      const bytes = Buffer.byteLength(JSON.stringify({ messages, tools: declaration }));
      if (bytes > stage.bytesCeiling || messages.length !== stage.expectedMessages || (stage.currentInput && (messages.at(-1).content !== stage.currentInput || messages[0].content !== stage.system))) throw Error('Frozen request or byte ceiling mismatch');
      if (stage.levelId === 'call-tools' && (declaration.length !== 1 || declaration[0].function.name !== 'read_webpage')) throw Error('Unexpected tool');
      const upperCny = ((bytes + 2048) * 2 + stage.output * 8) / 1000000;
      totalReserved += stage.maximumCny; if (totalReserved > cap) throw Error('Cumulative allocation exceeded');
      journal.push({ stage: stage.name, at: new Date().toISOString(), requestId: body.requestId, bytes, maximumInputTokens: bytes + 2048, maximumOutputTokens: stage.output, actualInputUpperCny: upperCny, reservedCny: stage.maximumCny, cumulativeReservedCny: totalReserved, forwarded: true, frozenRequest: body });
      save('corrected-real-journal.json', { budget, journal }, privateValues);
      await route.continue();
    } catch (error) { routeFailure = error.message; await route.abort('blockedbyclient'); }
  });
  page.on('response', response => { const request = response.request(); const url = new URL(response.url()); if (request.method() === 'POST' && /^\/api\/v1\/(runs|evaluations)$/.test(url.pathname)) launches.push(response.json().then(body => ({ path: url.pathname, body }))); });
  const screenshot = async name => { await page.screenshot({ path: resolve(evidence, name), mask: [page.getByLabel('API key model')] }); };
  const run = async label => { allowLaunch = true; await page.getByRole('button', { name: label, exact: true }).click(); if (routeFailure) throw Error(routeFailure); };
  await page.goto(service.origin); await page.getByRole('button', { name: '建立新会话', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '课程导航' }).getByRole('button')).toHaveCount(3);
  await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue(''); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: '还没有，了解如何获取', exact: true }).click(); await expect(page.locator('.teaching')).toContainText('DeepSeek'); await screenshot('corrected-chrome-teaching.png'); await page.getByRole('button', { name: '返回关卡继续配置', exact: true }).click();
  await page.getByLabel('服务地址', { exact: true }).fill(endpoint); await page.getByLabel('模型名称', { exact: true }).fill(model); await page.getByLabel('API key model').fill(secret); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
  if (journal.length !== 0) throw Error('Configuration or teaching triggered execution');
  if (args.includes('--dry-ui')) { save('corrected-dry-ui.json', { paidRequests: 0, browser: browser.version(), handwrittenConfigAndTeaching: true }, privateValues); throw Error('FREE_UI_FINISHED'); }
  await run('运行并评测'); await expect(page.getByRole('button', { name: '进入下一关：组织消息', exact: true })).toBeVisible({ timeout: 75000 }); await screenshot('corrected-chrome-first-completed.png');
  observations.push({ stage: 'first-completed', state: await storage(page) }); await collectReports();
  await page.getByRole('button', { name: '进入下一关：组织消息', exact: true }).click(); await page.getByRole('button', { name: '直接进入配置', exact: true }).click();
  await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue(endpoint); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue(model); await expect(page.getByLabel('系统提示词', { exact: true })).toHaveValue('');
  await page.getByLabel('系统提示词', { exact: true }).fill(system);
  for (const round of [1, 2, 3]) {
    await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue(prompts[round - 1]); await run(`运行第 ${round} 轮`);
    const add = page.getByRole('button', { name: '将回复加入历史', exact: true }); await expect(add).toBeEnabled({ timeout: 75000 });
    await expect.poll(async () => (await storage(page)).completionSnapshots.length).toBe(1); await add.click(); await expect(add).toBeDisabled();
    await expect.poll(async () => conversation(await storage(page), 'compose-messages').history.length).toBe(round * 2);
    observations.push({ stage: `round-${round}`, state: await storage(page) }); await collectReports(); await page.getByRole('button', { name: `进入第 ${round + 1} 轮`, exact: true }).click();
  }
  await page.getByLabel('系统提示词', { exact: true }).fill(system + '\n' + jsonInstruction); await page.getByRole('button', { name: '检查方案与代码', exact: true }).click(); await expect(page.getByLabel('API 编译结果')).toContainText('查看与当前配置对应的 TypeScript'); await screenshot('corrected-chrome-fourth-preview.png');
  await run('运行第 4 轮并评测'); await expect(page.getByRole('button', { name: '进入下一关：调用工具', exact: true })).toBeVisible({ timeout: 75000 }); await expect(page.getByLabel('自动拼装会话历史')).toBeChecked(); await expect(page.getByLabel('学习计划卡片')).toContainText('Python'); await page.getByLabel('学习计划卡片').screenshot({ path: resolve(evidence, 'corrected-chrome-json-plan.png') });
  const second = await storage(page); if (conversation(second, 'compose-messages').history.length !== 6 || second.completionSnapshots.length !== 2) throw Error('Fourth round was added retroactively or completion missing'); observations.push({ stage: 'second-completed', state: second }); await collectReports();
  await page.getByRole('button', { name: '进入下一关：调用工具', exact: true }).click(); await page.getByRole('button', { name: '直接进入配置', exact: true }).click();
  await expect.poll(async () => conversation(await storage(page), 'call-tools').history.length).toBe(0);
  await page.getByLabel('工具用途', { exact: true }).fill(purpose); await page.getByLabel('url 参数类型').selectOption('string'); await page.getByLabel('url 必填').check(); await page.getByLabel('url 参数说明', { exact: true }).fill(urlDescription);
  await page.getByLabel('给模型的工具定义').screenshot({ path: resolve(evidence, 'corrected-chrome-tool-declaration.png') });
  await run('运行一次并读取网页'); await expect(page.getByRole('button', { name: '查看 v0.1 完成页', exact: true })).toBeVisible({ timeout: 105000 });
  await expect(page.getByLabel('真实网页读取')).toContainText('An Informal Introduction to Python'); await expect(page.getByLabel('模型实际提出的请求')).toContainText('read_webpage');
  await page.getByLabel('模型实际提出的请求').screenshot({ path: resolve(evidence, 'corrected-chrome-tool-request.png') }); await page.getByLabel('真实网页读取').locator('pre.code').first().screenshot({ path: resolve(evidence, 'corrected-chrome-real-code.png') });
  observations.push({ stage: 'third-completed', state: await storage(page) }); await collectReports(); await page.getByRole('button', { name: '查看 v0.1 完成页', exact: true }).click(); await screenshot('corrected-chrome-version-end.png');
  await page.reload(); await page.getByRole('button', { name: /03.*调用工具/ }).click(); await expect(page.getByLabel('工具用途', { exact: true })).toHaveValue(purpose); await expect(page.getByLabel('模型实际提出的请求')).toContainText('read_webpage');
  await expect.poll(async () => (await storage(page)).completionSnapshots.length).toBe(3);
  const finalState = await storage(page); if (JSON.stringify(finalState).includes(secret)) throw Error('Secret found in persistent workspace'); if (journal.length !== 6) throw Error('Unexpected model count');
  await collectReports();
  const allCalls = reports.flatMap(item => item.run.report.calls); if (allCalls.filter(call => call.kind === 'model').length !== 6 || allCalls.filter(call => call.kind === 'tool').length !== 1) throw Error('Formal call record counts differ');
  const usage = reports.map(item => item.run.report.usage), usageBasedUpperCny = usage.every(item => Number.isFinite(item?.inputTokens) && Number.isFinite(item?.outputTokens)) ? usage.reduce((sum, item) => sum + (item.inputTokens * 2 + item.outputTokens * 8) / 1000000, 0) : null;
  save('corrected-real-path.json', { status: 'passed', browser: browser.version(), node: process.version, origin: service.origin, budget, journal, reports, observations, finalState, errors, usageBasedUpperCny, modelCalls: 6, webpageCalls: 1, capture: { trace: false, har: false, video: false, nativePermissionsProven: false }, privacy: { workspaceSecretAbsent: true, evidenceSecretAbsent: true } }, privateValues);
  if (errors.length) throw Error('Browser page errors'); console.log('Actual Chrome three-level path passed: six Flash calls and one webpage, no retries.');
} catch (error) { if (error.message !== 'FREE_UI_FINISHED') { await collectReports().catch(() => undefined); save('corrected-real-path-failure.json', { error: privateValues.some(value => error.message.includes(value)) ? 'Redacted error' : error.message, routeFailure, journal, completedStageObservations: observations, reports, launchResponses: await Promise.allSettled(launches), errors }, privateValues); process.exitCode = 1; console.error('Real path stopped; inspect redacted evidence, do not retry automatically'); } }
finally { await browser?.close(); save(args.includes('--dry-ui') ? 'corrected-dry-cleanup.json' : 'corrected-real-cleanup.json', { browserClosed: true, ...(await service.close()) }, privateValues); }

