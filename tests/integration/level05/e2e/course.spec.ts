// @ts-expect-error Shared headless/native reading helper uses genuine DOM events.
import { readTutorial } from '../../canvas-onboarding-gate/read-tutorial.mjs';
import type { CanvasLastPassedResponse } from '../../../../apps/server/src/canvas/protocol';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { CompletionSnapshotSchema, DraftSchema, SolutionSpecSchema, SessionInputSchema } from '@agent-learning/contracts';
import { sessionRoundReference, sessionRoundScope, sessionRoundInput } from '../../../../packages/levels/src';
import type { SessionRound } from '../../../../packages/levels/src';
import { REFERENCE_LABELS } from '../../../../apps/web/src/levels/session/round-copy';
// Use each current component form; no global credential binding remains.
async function bindModels(page: Page) {
  await tab(page, '接线');
  for (const entry of await page.locator('[data-configure-model]').all()) {
    await entry.click(); await page.getByRole('button', { name: '新连接', exact: true }).click();
    await page.getByLabel('API key', { exact: true }).fill('invalid-level05-fixture-only');
    await page.locator('[data-action=save-component-connection]').click();
    await expect(page.locator('.connection-phase')).toHaveText('已连接');
    await page.getByRole('button', { name: '回到接线', exact: true }).click();
  }
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('agent-learning.show-dev-info', '1'); } catch { /* storage blocked */ } });
  await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
});
const barrierEvidence: unknown[] = [];
const teachingEvidence: unknown[] = [];
async function applyTemplate(page: Page, kind: 'initial' | 'supplement' | 'followUp') {
  const names = { initial: '当前任务', supplement: '补充', followUp: '下一任务' }, input = page.getByRole('textbox', { name: kind === 'initial' ? '当前任务文本' : kind === 'supplement' ? '补充文本' : '后续任务文本', exact: true });
  const before = await (await page.request.get('/__level05/state')).json(), beforeDraft = JSON.stringify(await draft(page));
  await page.getByRole('button', { name: '使用示例文字：' + names[kind], exact: true }).click();
  let dialog = page.getByRole('dialog', { name: '示例文字' });
  const original = await dialog.getByRole('textbox', { name: '可编辑模板文本' }).inputValue();
  if (process.env.LEVEL07_TEACHING_EVIDENCE && teachingEvidence.length === 0) {
    await dialog.getByRole('textbox', { name: '可编辑模板文本' }).fill(original + '\n用户编辑的学习意图');
    await capture(page, 'template-edit-preview', [1920]);
    await dialog.getByRole('button', { name: '取消', exact: true }).click(); await expect(input).toHaveValue('');
    await page.getByRole('button', { name: '使用示例文字：' + names[kind], exact: true }).click();
    dialog = page.getByRole('dialog', { name: '示例文字' });
  }
  await dialog.getByRole('button', { name: '填入输入框', exact: true }).click(); await expect(input).toHaveValue(original);
  if (process.env.LEVEL07_TEACHING_EVIDENCE && teachingEvidence.length === 0) {
    await input.fill(original + '\n保留我已填写的文字'); const own = await input.inputValue();
    await page.getByRole('button', { name: '使用示例文字：' + names[kind], exact: true }).click();
    await expect(page.getByRole('button', { name: '填入输入框', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: '取消', exact: true }).click(); await expect(input).toHaveValue(own);
  }
  const after = await (await page.request.get('/__level05/state')).json();
  expect(after.calls).toBe(before.calls); expect(after.tools.length).toBe(before.tools.length); expect(JSON.stringify(await draft(page))).toBe(beforeDraft);
  teachingEvidence.push({ kind, text: await input.inputValue(), modelDelta: after.calls - before.calls, toolDelta: after.tools.length - before.tools.length, graphAndSystemUnchanged: true });
}

const out = process.env.LEVEL05_EVIDENCE_DIR ?? 'docs/work-products/level-05-session-control/n06/browser';
const diagnosticEvents: unknown[] = [];
test.beforeEach(async ({ page }) => {
  if (!process.env.LEVEL05_DIAGNOSE_DELIVERY) return;
  const record = (event: unknown) => { diagnosticEvents.push(event); console.log('DELIVERY_DIAGNOSTIC', JSON.stringify(event)); };
  page.on('console', message => { if (message.text().startsWith('DELIVERY_TRACE ')) record(JSON.parse(message.text().slice(15))); });
  page.on('request', request => { if (request.url().endsWith('/api/v1/submissions')) { const body = request.postDataJSON(); record({ event: 'request', at: Date.now(), commandId: body.commandId ?? null, submissionId: body.submissionId ?? null }); } });
  page.on('requestfailed', request => { if (request.url().endsWith('/api/v1/submissions')) record({ event: 'requestfailed', at: Date.now(), error: request.failure() }); });
  page.on('response', response => { if (response.url().endsWith('/api/v1/submissions')) record({ event: 'response', at: Date.now(), status: response.status(), bytes: response.headers()['content-length'] }); });
  await page.addInitScript(() => {
    const original = globalThis.fetch;
    globalThis.fetch = async function (...args) {
      const [input, init] = args, url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.endsWith('/api/v1/submissions')) return original.apply(this, args);
      const start = Date.now(), signal = init?.signal;
      const describe = (value: unknown) => value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : String(value);
      const record = (event: string, detail: object = {}) => console.log('DELIVERY_TRACE ' + JSON.stringify({ event, at: Date.now(), elapsedMs: Date.now() - start, ...detail }));
      signal?.addEventListener('abort', () => record('abort', { reason: describe(signal.reason) }), { once: true });
      record('fetch-start');
      try { const response = await original.apply(this, args); record('fetch-response', { status: response.status }); return response; }
      catch (error) { record('fetch-error', { error: describe(error), aborted: signal?.aborted, reason: describe(signal?.reason) }); throw error; }
    };
  });
});
test.afterEach(async ({ page }, info) => {
  if (!process.env.LEVEL05_DIAGNOSE_DELIVERY) return;
  await mkdir(out, { recursive: true });
  // Preserve the forensic state before interacting with a possibly modal UI.
  await writeFile(out + '/delivery-diagnostics.json', JSON.stringify(diagnosticEvents, null, 2));
  await writeFile(out + '/final-storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  if (info.status !== info.expectedStatus) {
    const dialog = page.getByRole('dialog', { name: '选择作品并评测' });
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: '关闭', exact: true }).click();
    for (const summary of await page.locator('details > summary').filter({ hasText: '查看技术详情' }).all()) {
      if (await summary.isVisible() && !(await summary.evaluate(element => element.parentElement?.hasAttribute('open')))) await summary.click();
    }
    await page.screenshot({ path: out + '/failure-technical.png', fullPage: true });
    await writeFile(out + '/failure-visible.txt', await page.locator('body').innerText());
  }
});
async function stored(page: Page, table: string) {
  return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace-v2'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
}
const draft = async (page: Page) => DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control'));
async function open(page: Page) {
  await page.goto('/'); await readTutorial(page, 'connect-model');
  await page.getByRole('button', { name:'打开目录', exact:true }).click();
  await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click();
  await readTutorial(page, 'session-control');
  await expect(page.getByRole('region', {name:'第五关工作区'})).toBeVisible();
  const source = await (await page.request.get('/__level05/seed')).json() as CanvasLastPassedResponse;
  expect((await draft(page)).solution.bindings).toEqual(source.execution!.solution.bindings);
  expect((await draft(page)).editorState.fieldValues.canvasV2).toBeTruthy();
  return source;
}
async function capture(page: Page, name: string, widths = [1440, 420, 390]) {
  await mkdir(out, {recursive:true});
  const sizes = process.env.N04_CUSTOMER_LAYOUT ? [{width:1440,height:900},{width:1366,height:768},{width:1008,height:661}] : widths.map(width => ({width,height:1000}));
  for (const viewport of sizes) { await page.setViewportSize(viewport); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({path:out+'/'+name+'-'+viewport.width+'.png'}); }
  await page.setViewportSize(process.env.N04_CUSTOMER_LAYOUT ? {width:1440,height:900} : {width:1440,height:1000});
}
const deliveryEvidence: unknown[] = [];
async function submitDelivery(page: Page, expected: string) {
  const dialog=page.getByRole('dialog',{name:'选择作品并评测'});
  const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/submissions'),{timeout:30000}), at=Date.now();
  const button=dialog.getByRole('button',{name:'开始评测'}); await button.focus(); await page.keyboard.press('Enter');
  const http=await response, headersMs=Date.now()-at, bytes=Number(http.headers()['content-length']);
  expect(http.status()).toBe(200); await http.finished(); const bodyMs=Date.now()-at;
  await expect.poll(()=>page.evaluate(()=>(globalThis as unknown as {delivery:{phase:string}}).delivery.phase)).toBe('parsed');
  const parsed=await page.evaluate(()=>(globalThis as unknown as {delivery:{elapsed:number;report:{status:string}}}).delivery);
  expect(parsed.report.status).toBe(expected); await expect(dialog).not.toBeVisible(); await expect(page.getByRole('button',{name:'选择作品并评测'})).toBeEnabled();
  const evidence={bytes,headersMs,bodyMs,parsedMs:parsed.elapsed,durableUiMs:Date.now()-at,report:parsed.report};
  console.log('actual delivery phases',JSON.stringify(evidence)); deliveryEvidence.push(evidence); await writeFile(out+'/capacity.json',JSON.stringify(deliveryEvidence,null,2));
}
async function tab(page: Page, name: string) { await page.getByRole('tab', { name, exact: true }).click(); }
async function create(page: Page, name: string, topic: string) {
  await page.getByRole('button', { name: '新建会话', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新建会话' });
  await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic);
  await dialog.getByRole('button', { name: '确定', exact: true }).click(); await expect(dialog).not.toBeVisible();
  await expect(page.locator('.session-main h3').first()).toHaveText(name);
}
async function wireRound(page: Page, round: SessionRound) {
  console.log('wire', round);
  await tab(page, '接线');
  const current = await draft(page), solved = sessionRoundReference(SolutionSpecSchema.parse(current.solution), round), scope = sessionRoundScope(solved, round);
  await tab(page, '课程'); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) await capture(page, 'round-'+round+'-ordinary', [1920]);
  const help = page.locator('.session-help'); if (!(await help.evaluate(element => (element as HTMLDetailsElement).open))) await help.locator('summary').first().click();
  const reference = help.locator('details'); if (!(await reference.evaluate(element => (element as HTMLDetailsElement).open))) await reference.locator('summary').click(); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) await capture(page, 'round-'+round+'-advanced', [1920]);
  expect(JSON.parse(await reference.locator('pre').innerText())).toEqual(solved); expect((await draft(page)).solution).toEqual(current.solution); await tab(page, '接线');
  const panel = page.locator('.session-kernel:visible').last();
  async function wire(from: string, to: string, reference = false) {
    const source = reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true });
    const target = panel.getByRole('button', { name: to, exact: true });
    try { await expect(source).toBeEnabled(); } catch(e) { await mkdir(out,{recursive:true}); await writeFile(out+'/wire-disabled-dom.html',await page.content()); await writeFile(out+'/wire-disabled-state.json',JSON.stringify({from,to,round,draft:await draft(page),url:page.url(),body:await page.locator('body').innerText(),state:await page.evaluate(()=>({x:scrollX,y:scrollY,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight}))},null,2)); throw e; } await source.focus(); await page.keyboard.press('Enter');
    await expect(source).toHaveAttribute('aria-pressed', 'true'); await expect(target).toBeEnabled();
    await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
    await expect(panel.getByRole('checkbox', { name: '更换已有连接' })).toBeEnabled();
  }
  for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
    const old = current.solution.agents[0]!.flow.nodes.find(n => n.id === node.id)?.inputs[port];
    if (JSON.stringify(old) === JSON.stringify(value)) continue;
    if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`);
    else { const ref = scope.references.find(r => JSON.stringify(r.ref) === JSON.stringify(value)); if (!ref) throw Error(JSON.stringify(value)); await wire(REFERENCE_LABELS[ref.id] ?? ref.label, `${node.id} input ${port}`, true); }
  }
  for (const edge of solved.agents[0]!.flow.edges) if (!current.solution.agents[0]!.flow.edges.some(e => e.from === edge.from && e.exit === edge.exit && e.to === edge.to)) {
    await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  }
  await expect.poll(async () => (await draft(page)).solution).toEqual(solved);
}
async function select(page: Page, name: string) { await tab(page, '会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
async function run(page: Page, topic: 'arithmetic' | 'conditionals', round: number, preset = false, invalid = false) {
  console.log('run', round, topic);
  console.log('browser compiler', await page.evaluate(async encoded => { try { const path = '/src/levels/session/presentation.ts'; const mod = await import(path); const result = mod.compileSessionDraft(JSON.parse(encoded)); return { ok: result.ok, diagnostics: result.diagnostics }; } catch (error) { return String(error); } }, JSON.stringify(await draft(page))));
  const before = await (await page.request.get('/__level05/state')).json();
  await page.request.post('/__level05/plan', { data: { topic, round, hold: round >= 4, invalid } });
  if (!(await page.getByRole('textbox', { name: '当前任务文本' }).inputValue())) await applyTemplate(page, 'initial'); if (round === 4 && !(await page.getByRole('textbox', { name: '补充文本', exact: true }).inputValue())) await applyTemplate(page, 'supplement'); if (round === 5 && !(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue())) await applyTemplate(page, 'followUp');
  const sentInitial = await page.getByRole('textbox', { name: '当前任务文本' }).inputValue();
  if (round >= 4) await page.getByRole('checkbox', { name: /自动帮我发送/ }).setChecked(preset);
  await page.getByRole('button', { name: '开始运行', exact: true }).click();
  await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBeGreaterThan(before.calls);
  console.log('request-index', JSON.stringify({ cumulativeCalls: before.calls, currentInstanceRequests: before.requests.length, round, topic }));
  const firstMessages = (await (await page.request.get('/__level05/state')).json()).requests[before.requests.length] as {role:string;content:string}[]; expect(firstMessages.at(-1)?.content).toBe(sentInitial); if (round === 4) expect(firstMessages.some(message => message.content === sessionRoundInput(4, topic).supplement)).toBe(false);
  if (round >= 4) {
    if (preset) await expect(page.locator('.session-pending').filter({ hasText: '自动发送' }).last()).toContainText('等着处理');
    else { const add=page.getByRole('button', { name: round === 4 ? '发送补充' : '加入下一任务', exact: true }); await expect(add).toBeEnabled(); await add.focus(); await page.keyboard.press('Enter'); }
    await page.request.post('/__level05/release', { maxRetries: 1 });
  }
  // The chain has multiple real consumption/save barriers. Each must advance
  // within the backend's 30s durable window; 30s is not a whole-chain budget.
  const progress = async () => page.evaluate(async () => { const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);}); const get=<T,>(name:string)=>new Promise<T[]>(resolve=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>resolve(r.result);}); const leases=await get<{ownerId:string;lease?:{runId:string}}>('workspaceLeases'), runs=await get<{runId:string;response:{state:{status:string;checkpoint?:{checkpointId:string};consumption?:{consumptionId:string}}}}>('sessionRuns'), heads=await get<{revision:number}>('sessionHeads');db.close();const lease=leases[0], state=runs.find(r=>r.runId===lease?.lease?.runId)?.response.state;return JSON.stringify({owner:lease?.ownerId,runId:lease?.lease?.runId,status:state?.status,checkpoint:state?.checkpoint?.checkpointId,consumption:state?.consumption?.consumptionId,revisions:heads.map(h=>h.revision)}); });
  while (await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible()) { const marker=await progress(), barrierStarted=Date.now(); await expect.poll(async()=>await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible() ? progress() : null,{timeout:30000}).not.toBe(marker); barrierEvidence.push({topic,round,invalid,elapsedMs:Date.now()-barrierStarted,before:JSON.parse(marker),after:JSON.parse(await progress())}); }
  await writeFile(out+'/barriers.json',JSON.stringify(barrierEvidence,null,2));
  const currentHeads=(await stored(page,'sessionHeads')) as {reports?:{status:string;createdAt:string}[]}[];
  expect(currentHeads.flatMap(h=>h.reports??[]).every(report=>report.status==='completed')).toBe(true);
  await expect(page.locator('.session-status')).toContainText('方案已保存');
  await expect(page.locator('.session-status')).toContainText(/空闲|运行完成|已停止|运行失败|运行中断/); console.log('saved run summary', JSON.stringify((await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: {runId:string;status:string;error:unknown;calls:{kind:string;status:string}[]}[] }).reports ?? []).map(report => ({runId:report.runId,status:report.status,error:report.error,calls:report.calls.map(call=>({kind:call.kind,status:call.status}))}))));
}
test('actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery', async ({ page }) => {
  test.setTimeout(Number(process.env.LEVEL05_TEST_TIMEOUT_MS ?? 660000)); // Includes three real 61-second rate-limit windows.
  await mkdir(out, { recursive: true });
  const initialCalls = (await (await page.request.get('/__level05/state')).json()).calls;
  const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.log('PAGE_ERROR',error.stack); });
  const source = await (await page.request.get('/__level05/seed')).json() as CanvasLastPassedResponse;
  if (process.env.LEVEL05_RESUME_SCENE) { await page.goto('/'); await page.getByRole('button', {name:'建立新会话',exact:true}).click(); await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible(); await expect(page.locator('.session-status')).toContainText(/空闲|运行完成|已停止|运行失败|运行中断/); await tab(page,'接线');  await bindModels(page); } else {
  await open(page);
  await tab(page, '接线'); 
  await bindModels(page);

  await tab(page, '会话'); await create(page, 'A 待改名', 'arithmetic'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '保存输入，先不运行', exact: true }).click();
  await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('A 算术学习'); await page.getByRole('dialog').getByRole('button',{name:'确定',exact:true}).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await create(page, 'B 条件分支学习', 'conditionals'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '保存输入，先不运行', exact: true }).click();
  expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls);
  for (const round of [2, 3, 4, 5] as const) {
    // The real server permits 240 reads/minute. Pace this accelerated multi-round
    // fixture at idle boundaries; retain the production limiter and recovery semantics.
    if (round > 2) await page.waitForTimeout(61000);
    await tab(page, '课程'); await page.getByRole('button', { name: `进入第 ${round} 轮`, exact: true }).click();
    const missing = structuredClone((await draft(page)).solution); await page.reload();
    await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
    await wireRound(page, round);
    // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
     await bindModels(page);
    for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
    if (round === 3) {
      const actual = await (await page.request.get('/__level05/state')).json();
      expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
    }
  }
  }
  if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  await page.evaluate(async diagnose => { const path='/src/api/session-client.ts'; const {HttpSessionApiClient}=await import(path); const original=HttpSessionApiClient.prototype.submitWorks; HttpSessionApiClient.prototype.submitWorks=async function(...args: unknown[]) { const start=Date.now(); (globalThis as unknown as { delivery: unknown }).delivery={phase:'requested',start}; try { const response=await original.apply(this,args); (globalThis as unknown as { delivery: unknown }).delivery={phase:'parsed',elapsed:Date.now()-start,report:response.report}; return response; } catch(error) { if (diagnose) console.log('DELIVERY_TRACE '+JSON.stringify({event:'submitWorks-error',at:Date.now(),elapsedMs:Date.now()-start,error:error instanceof Error ? {name:error.name,message:error.message,stack:error.stack} : String(error)})); throw error; } }; }, !!process.env.LEVEL05_DIAGNOSE_DELIVERY);
  await tab(page, '作品与评测'); await page.getByRole('button', { name: '选择作品并评测' }).click();
  const dialog = page.getByRole('dialog', { name: '选择作品并评测' }); await expect(dialog).toBeVisible();
  let before = (await (await page.request.get('/__level05/state')).json()).calls;
  await capture(page, 'delivery-confirmation'); await submitDelivery(page,'passed'); await expect(page.getByRole('heading',{name:'两份作品都通过了'})).toBeVisible();
  expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before);
  const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  expect(completion.evaluationSnapshot.sessionSubmission?.arithmetic.finalRunId).toBeTruthy();
  expect(completion.evaluationSnapshot.bindings).toEqual(source.execution!.solution.bindings);
  const completeBytes=Buffer.from(JSON.stringify(completion)), completeHash=createHash('sha256').update(completeBytes).digest('hex'); await writeFile(out+'/completion.json.gz',gzipSync(completeBytes));
  for (const invalid of [true, false]) {
    await select(page, 'A 算术学习'); await run(page, 'arithmetic', 5, false, invalid);
    await tab(page, '作品与评测'); if (invalid) await expect(page.getByRole('alert').filter({ hasText: /JSON/ }).first()).toBeVisible();
    await page.getByRole('button', { name: '选择作品并评测' }).click(); await submitDelivery(page,invalid ? 'not_passed' : 'passed');
    await expect(page.getByRole('heading', { name: invalid ? '还没通过' : '两份作品都通过了', exact: true })).toBeVisible();
    const finalRunId = await page.evaluate(async () => { const id=(globalThis as unknown as {delivery:{report:{submissionId:string}}}).delivery.report.submissionId; const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);}); const result=await new Promise<string>(resolve=>{const r=db.transaction('sessionSubmissions').objectStore('sessionSubmissions').get(id);r.onsuccess=()=>resolve(r.result.snapshot.conditionals.finalRunId);});db.close();return result;});
    expect(finalRunId).toBe(completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId);
  }
  await page.getByText('查看你通过的方案',{exact:true}).click(); await page.getByRole('button',{name:/^展开查看：/}).click(); await expect(page.getByRole('region',{name:/里面的接线$/})).toBeVisible(); await page.getByText('查看你通过的方案',{exact:true}).click();
  for (const [name, topic] of [['A 算术学习','arithmetic'],['B 条件分支学习','conditionals']]) {
    await select(page,name!); await tab(page,'作品与评测');
    if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术练习' : '条件分支练习',exact:true})).toBeVisible(); await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术最终自测卷' : '条件分支最终自测卷',exact:true})).toBeVisible(); await capture(page,'artifacts-'+topic,[1920]); }
    await page.evaluate(()=>{window.print=()=>undefined;});
    await page.getByRole('button',{name:'打印（题目和答案分开）'}).last().click();
    await expect(page.locator('.print-selected .answers')).toHaveAttribute('open','');
    const pdf=await page.pdf({path:out+'/paper-'+topic+'.pdf',format:'A4',printBackground:true});
    const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length; expect(pages).toBeGreaterThanOrEqual(2); expect(pages).toBeLessThanOrEqual(6);
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint'))); await expect(page.locator('.print-selected')).toHaveCount(0);
  }
  before = (await (await page.request.get('/__level05/state')).json()).calls;
  for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/delivery-${width}.png`, fullPage: true }); }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await tab(page, '接线'); await page.getByLabel('每次运行最多调用模型', { exact: true }).selectOption('7');
  await tab(page, '作品与评测'); await page.getByRole('button', { name: '选择作品并评测' }).click();
  const changed = page.getByRole('dialog', { name: '选择作品并评测' }), old = completion.evaluationSnapshot.sessionSubmission!;
  await changed.getByLabel(/^练习卷/).nth(0).selectOption(old.arithmetic.exerciseRunId!); await changed.getByLabel(/^自测卷/).nth(0).selectOption(old.arithmetic.finalRunId);
  await changed.getByLabel(/^练习卷/).nth(1).selectOption(old.conditionals.exerciseRunId!); await changed.getByLabel(/^自测卷/).nth(1).selectOption(old.conditionals.finalRunId);
  await changed.getByRole('button', { name: '开始评测' }).click(); await expect(page.getByRole('alert').filter({hasText:'方案改过了'})).toContainText('都要用现在的方案重做第 5 轮');
  expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before); await changed.getByRole('button', { name: '关闭', exact: true }).click();
  await tab(page, '会话'); await page.locator('.session-workspace').scrollIntoViewIfNeeded(); await capture(page,'session-long-history'); await page.getByText('查看每次发给模型的消息', { exact: true }).click(); const request = page.locator('.session-detail details').filter({ has: page.getByText(/^第 \d+ 次调用模型/) }).last(); await request.locator('summary').first().click(); if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(request.locator('.captured-request')).toBeVisible(); await capture(page,'captured-actual-messages',[1920]); } await request.getByRole('button', { name: '在“接线”里看这次用的方案' }).click(); await expect(page.getByRole('heading', { name: /^这次运行用的方案/ })).toBeVisible(); await expect(page.locator('.session-heading .workbench-stage')).toContainText('第 5 / 5 轮'); await capture(page,'actual-kernel-detail'); await page.getByRole('button', { name: '回到现在的方案' }).click(); await tab(page, '会话');
  await select(page,'B 条件分支学习'); await page.getByRole('button', { name: '删除会话', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '删除', exact: true }).click();
  const preservedHash=await page.evaluate(async id=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);});const value=await new Promise<unknown>(resolve=>{const r=db.transaction('completionSnapshots').objectStore('completionSnapshots').get(id);r.onsuccess=()=>resolve(r.result);});db.close();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');},completion.snapshotId); expect(preservedHash).toBe(completeHash);
  expect(errors).toEqual([]);
  if (process.env.LEVEL07_TEACHING_EVIDENCE) await writeFile(out+'/teaching-templates.json',JSON.stringify({ templates:teachingEvidence, actualRequests:(await (await page.request.get('/__level05/state')).json()).requests.map((messages: {role:string;content:string}[]) => messages.map(message => ({role:message.role,sha256:createHash('sha256').update(JSON.stringify(message)).digest('hex'),contentCodePoints:[...(message.content ?? '')].length}))), oldCompletionShaPreserved:preservedHash===completeHash, realCalls:0 },null,2));
  await writeFile(`${out}/observations.json`, JSON.stringify({ sourceMethodHash: source.completion!.method.methodHash, completion: {snapshotId:completion.snapshotId,evaluationId:completion.evaluationId,archive:'completion.json.gz',bytes:completeBytes.length,sha256:completeHash,arithmeticRun:completion.evaluationSnapshot.sessionSubmission!.arithmetic.finalRunId,conditionalsRun:completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId}, calls: before, errors, keyboardWiring: true, screenshotWidths: [1440, 420, 390], deletionPreservedCompletion: true }, null, 2));
});

test('actual browser recovery, global lease, stopped queue and write-only save retry', async ({ page, context }) => {
  test.setTimeout(Number(process.env.LEVEL05_RECOVERY_TIMEOUT_MS ?? 180000));
  await open(page);
  // Fixed precondition for fault tests only. The preceding test constructs this
  // graph through all five visible rounds; no Run, evidence or grade is seeded.
  const prepared = await draft(page); prepared.solution = sessionRoundReference(SolutionSpecSchema.parse(prepared.solution), 5); prepared.editorState.fieldValues.sessionRound = 5;
  await page.evaluate(async encoded => { const value = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace-v2'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(value); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(prepared)); await page.reload();
  async function bind() {
    await tab(page, '接线'); 
    await bindModels(page);
     await tab(page, '会话');
  }
  await bind(); await create(page, '故障 A', 'arithmetic'); await create(page, '查看 B', 'conditionals'); await select(page, '故障 A'); await applyTemplate(page, 'initial');
  await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  const count = (await (await page.request.get('/__level05/state')).json()).calls;
  await page.getByRole('button', { name: '开始运行', exact: true }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 1);
  await page.getByRole('textbox', { name: '后续任务文本' }).fill('刷新后必须暂停的后续任务'); await page.getByRole('button', { name: '加入下一任务', exact: true }).click();
  const first = await stored(page, 'sessionRuns');
  await select(page, '查看 B'); await expect(page.locator('.session-status')).toContainText('故障 A'); await expect(page.getByRole('button', { name: '开始运行', exact: true })).toBeDisabled();
  const taskCard = page.getByRole('complementary',{name:'当前任务卡'});
  const switchingInputs = await stored(page,'sessionInputs'), switchingRuns = (await stored(page,'sessionRuns')).map(value => { const item=value as {runId:string;request:unknown}; return {runId:item.runId,request:item.request}; });
  for (const entry of ['课程','接线','作品与评测','会话']) { await tab(page,entry); await expect(taskCard).toContainText('正在查看：查看 B'); await expect(taskCard).toContainText('正在运行：故障 A'); await expect(taskCard.locator('[data-input-source=consumed]')).toHaveCount(0); }
  expect(await stored(page,'sessionInputs')).toEqual(switchingInputs);
  expect((await stored(page,'sessionRuns')).map(value => { const item=value as {runId:string;request:unknown}; return {runId:item.runId,request:item.request}; })).toEqual(switchingRuns);
  await capture(page,'active-a-viewing-b');
  // The teaching entry is a menu in the top bar; its items stay reachable while a task is active.
  await page.locator('.tutorial-entry > summary').click(); await page.getByRole('button',{name:'更多教学',exact:true}).click(); await expect(page.locator('.tutorial-player')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('button',{name:'更多教学',exact:true})).toBeFocused(); await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'停止当前工作区任务',exact:true})).toBeVisible(); expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count+1);
  expect((await stored(page,'sessionRuns')).map(value=>(value as {runId:string}).runId)).toEqual(first.map(value=>(value as {runId:string}).runId));
  await tab(page, '接线'); await page.locator('[data-configure-model]').first().click(); await page.getByText('单次回复上限和请求能力', { exact:true }).click(); await expect(page.getByLabel('单次回复上限', {exact:true})).toBeDisabled(); await expect(page.getByRole('button', {name:'应用', exact:true})).toBeDisabled(); await page.getByRole('button', {name:'回到接线', exact:true}).click();
  await page.getByRole('button', { name: '打开目录', exact: true }).click(); await page.locator('#course-navigation button').filter({ hasText: '连接模型' }).click(); await expect(page.locator('.legacy-session-lock')).toHaveAttribute('disabled', ''); await expect(page.locator('.legacy-session-lock [data-add="input.current"]')).toBeDisabled(); await expect(page.getByRole('button',{name:'运行',exact:true})).toBeDisabled();
  await page.getByRole('button', { name: '查看活动会话' }).click(); await expect(page.getByRole('region', {name:'第五关工作区'})).toBeVisible();
  // Simulate an existing workspace upgrading to this intro revision: remove only reading records.
  await page.evaluate(() => new Promise<void>(resolve => { const r=indexedDB.open('agent-learning-tutorial-progress-v1');r.onsuccess=()=>{const db=r.result,tx=db.transaction('progress','readwrite');tx.objectStore('progress').clear();tx.oncomplete=()=>{db.close();resolve();};};}));
  await page.reload();
  await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-required','true'); await expect(page.locator('.tutorial-player')).not.toBeVisible();

  await expect(page.locator('.session-status')).toContainText('连接代次 2'); await tab(page, '会话'); await expect(page.locator('.session-main h3').first()).toHaveText('查看 B'); await expect(page.getByRole('button',{name:'新建会话',exact:true})).toBeDisabled();
  expect((await stored(page, 'sessionRuns')).map(value => (value as { runId: string }).runId)).toEqual(first.map(value => (value as { runId: string }).runId));
  await page.request.post('/__level05/release', { maxRetries: 1 }); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 }); await readTutorial(page,'session-control'); await select(page, '故障 A');
  const queued = page.locator('.session-pending').filter({ hasText: '刷新后必须暂停的后续任务' }); await expect(queued).toContainText('已暂停，要你手动继续');
  expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 2);
  await queued.getByRole('button', { name: '编辑此输入' }).click(); await queued.getByRole('textbox', { name: '编辑待处理输入' }).fill('修改后仍不自动派发'); await queued.getByRole('button', { name: '保存输入修改' }).click();
  await page.locator('.session-pending').filter({ hasText: '修改后仍不自动派发' }).getByRole('button', { name: '撤回', exact: true }).click();
  await bind();
  // Fail exactly the durable group transaction. The real coordinator sees the
  // rejection; the browser must expose unsaved state and never repeat dispatch.
  await page.evaluate(async () => { const path = '/src/workspace/session-store.ts'; const { IndexedSessionStore } = await import(path); const original = IndexedSessionStore.prototype.persistBundle; IndexedSessionStore.prototype.persistBundle = async function (...args: unknown[]) { IndexedSessionStore.prototype.persistBundle = original; void args; throw new DOMException('explicit browser quota fault', 'QuotaExceededError'); }; });
  await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  await page.getByRole('textbox', { name: '当前任务文本' }).fill('验证只重写保存'); await page.getByRole('button', { name: '开始运行', exact: true }).click();
  await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  await page.getByRole('textbox', { name: '后续任务文本' }).fill('保存后手动继续'); await page.getByRole('button', { name: '加入下一任务', exact: true }).click(); await page.request.post('/__level05/release', { maxRetries: 1 });
  await expect(page.getByRole('button', { name: '重试保存结果' })).toBeVisible(); await expect(page.locator('.session-status')).toContainText('没保存'); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'save-failure');
  const workspaceId = (await stored(page, 'workspaceIdentity'))[0] as { workspaceId: string }; await expect.poll(() => page.evaluate(async id => (await (await fetch('/api/v1/workspaces/' + encodeURIComponent(id) + '/session-run')).json()).active, workspaceId.workspaceId)).toBeNull();
  await page.getByRole('button', { name: '重试保存结果' }).click(); await expect(page.getByRole('button', { name: '重试保存结果' })).not.toBeVisible();
  expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  const manual = page.locator('.session-pending').filter({ hasText: '保存后手动继续' }); await expect(manual).toContainText('已暂停，要你手动继续');
  await manual.getByRole('button', { name: '查看并继续运行' }).click(); const confirm = page.getByRole('dialog', { name: '继续运行' }); await expect(confirm).toContainText('保存后手动继续'); await capture(page,'manual-continue-confirmation');
  await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 3, hold: true } });
  await confirm.getByRole('button', { name: '开始运行', exact: true }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); await expect(confirm).not.toBeVisible(); await expect(page.getByRole('textbox',{name:'编辑待处理输入'})).toHaveCount(0); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'running-queue');
  await page.getByRole('textbox', { name: '后续任务文本' }).fill('停止后不能接续'); await page.getByRole('button', { name: '加入下一任务', exact: true }).click();
  let acceptedStopInputId = '';
  await expect.poll(async () => {
    const input = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.text === '停止后不能接续');
    acceptedStopInputId = input?.inputId ?? '';
    return input ? { state: input.state, accepted: input.acceptedAt !== null, effective: input.effectiveCallId } : null;
  }).toEqual({ state: 'pending', accepted: true, effective: null });
  await page.locator('.session-pending').filter({ hasText: '停止后不能接续' }).scrollIntoViewIfNeeded(); await capture(page, 'accepted-queue');
  const other = await context.newPage(); await other.goto('/'); await expect(other.locator('.session-status')).toContainText('正在运行'); await expect(other.getByRole('button', { name: '检查方案', exact: true })).toBeDisabled(); await other.close();
  await page.getByRole('button', { name: '恢复连接与已保存会话' }).click(); await page.getByRole('button', { name: '停止当前工作区任务' }).click();
  await expect(page.getByRole('button', { name: '开始运行', exact: true })).toBeDisabled(); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'stopping'); await page.request.post('/__level05/release', { maxRetries: 1 }); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  await expect(page.locator('.session-pending').filter({ hasText: '停止后不能接续' })).toContainText('已暂停，要你手动继续');
  const pausedStopInput = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.inputId === acceptedStopInputId)!;
  expect(pausedStopInput.state).toBe('paused'); expect(pausedStopInput.effectiveCallId).toBeNull();
  expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); expect((await stored(page, 'completionSnapshots')).filter(value => (value as { levelId: string }).levelId === 'session-control')).toEqual([]);
  for (const endpoint of ['/restart', '/restart-with-new-test-signer']) {
    await page.request.post('/__level05' + endpoint); await page.reload(); const establish=page.getByRole('button', { name: '建立新会话', exact: true }); if(await establish.isVisible()) await establish.click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await tab(page, '会话'); await select(page, '故障 A'); await expect(page.locator('.session-status')).toContainText(/空闲|运行完成|已停止|运行失败|运行中断/); if (endpoint.endsWith('signer')) await expect(page.getByRole('alert').filter({ hasText: '资料来源查不到了' })).toBeVisible();
    expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4);
  }
  await mkdir(out, { recursive: true }); await writeFile(`${out}/recovery.json`, JSON.stringify({ initialCalls: count, finalCalls: count + 4, sameRunReconnect: true, activeAToBOptionalTeaching:true, returnFromReadOnlyL1:true, unreadUpgradeDefersUntilIdle:true, queuePaused: true, explicitManualContinue: true, twoTabsLocked: true, writeRetryDispatches: 0, stopDispatches: 0, acceptedStopInputId, acceptedStopInputPaused: true }));
});
