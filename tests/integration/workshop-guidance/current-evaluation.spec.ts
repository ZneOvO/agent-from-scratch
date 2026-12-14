import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import type { CanvasEvaluationResponse } from '../../../apps/server/src/canvas/protocol';
// @ts-expect-error Browser / native shared actions use plain JavaScript.
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
// @ts-expect-error Shared visible component editor.
import { canvasModelConnection } from '../canvas-workbench/component-connection.mjs';

test('current evaluation follows the selected Run and advances once on confirmation', async ({page}) => {
  const out = process.env.N04_EVIDENCE!;
  await mkdir(out,{recursive:true});
  const events: unknown[] = [];
  const requests = { run:0, evaluate:0 };
  page.on('request',request => {
    if (request.method() === 'POST' && request.url().endsWith('/api/v1/runs')) requests.run++;
    if (request.url().endsWith('/evaluate')) requests.evaluate++;
  });
  await page.route('**/*',route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const select = page.getByLabel('选择任务');
  const dialog = page.locator('[data-feedback-dialog][open]');
  const evaluate = button('评测本次结果');
  const counts = async () => (await page.request.get('/fixture-counts')).json();
  const record = async (step:string) => {
    events.push({step,requests:{...requests},counts:await counts(),key:await page.locator('[data-task-key]').getAttribute('data-task-key'),
      selected:await select.inputValue(),run:await dialog.getAttribute('data-run-id',{timeout:200}).catch(()=>null),
      action:await dialog.getAttribute('data-evaluate-action',{timeout:200}).catch(()=>null),progress:await page.locator('.workbench-progress strong').innerText()});
  };
  const run = async () => {
    const started = page.waitForResponse(r => r.url().endsWith('/api/v1/runs') && r.request().method()==='POST');
    await button('运行').click(); const response = await started;
    expect(response.ok(),await response.text()).toBe(true);
    await expect(evaluate).toBeEnabled(); await expect(dialog).toHaveCount(0);
    return (await response.json()).handle.runId as string;
  };
  const assess = async (runId:string) => {
    const before = await counts();
    const response = page.waitForResponse(r => r.url().endsWith('/'+runId+'/evaluate'));
    await evaluate.click(); const result = await (await response).json() as CanvasEvaluationResponse;
    await expect(dialog).toHaveAttribute('data-run-id',runId);
    await expect(dialog).toContainText(result.judgment.summary);
    expect(await counts()).toEqual(before);
    return result;
  };

  await page.goto('/'); await readTutorial(page,'connect-model');
  const add = async (kind:string) => {
    await page.locator(`[data-add="${kind}"]`).click(); await button('适配画布').click();
    return (await page.locator(`[data-node-id^="${kind.replaceAll('.','-')}-"]`).last().getAttribute('data-node-id'))!;
  };
  const input = await add('input.current'), model = await add('llm.call'), output = await add('output');
  for(const [from,to] of [[input,model],[model,output]]) {
    await button(`${from} 输出 text`).press('Enter'); await button(`${to} 输入 text`).press('Enter');
  }
  await canvasModelConnection(page,model);
  const teaching = await run();
  await assess(teaching); await expect(dialog.getByRole('heading')).toHaveText('本轮教学通过');
  await record('teaching'); await page.screenshot({path:out+'/teaching.png'});
  await button('教学完成 · 开始公开验收题').click(); await select.selectOption('connect-steps');

  // Start with the second case. Hold its genuine response while the user reads the task.
  const second = await run(), pattern = '**/runs/'+second+'/evaluate';
  let release!:()=>void, fetched!:()=>void;
  const held = new Promise<void>(resolve => {release=resolve;});
  const arrived = new Promise<void>(resolve => {fetched=resolve;});
  await page.route(pattern,async route => {
    const response = await route.fetch({headers:{...route.request().headers(),origin:new URL(page.url()).origin}});
    fetched(); await held; await route.fulfill({response});
  });
  const before = await counts(), evals = requests.evaluate;
  await evaluate.dblclick(); await arrived;
  await button('查看任务').click(); release();
  await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 1/2');
  await expect(dialog).toHaveCount(0); await expect(page.locator('dialog[open]')).toHaveCount(1);
  await button('返回画布').click(); await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('下一题：解释 Agent');
  expect(requests.evaluate).toBe(evals+1); expect(await counts()).toEqual(before);
  await record('out-of-order and deferred until reader closed');
  await page.screenshot({path:out+'/middle-wrap.png'});
  await dialog.press('Escape'); await expect(evaluate).toBeFocused(); await expect(select).toHaveValue('connect-steps');
  await page.unroute(pattern);
  const previous = await assess(second); await record('repeat of same Run');
  const beforeConfirm = {...requests};
  await button('确认，进入下一题').dblclick();
  await expect(select).toHaveValue('connect-explain');
  expect(requests).toEqual(beforeConfirm); await expect(dialog).toHaveCount(0); await expect(evaluate).toBeDisabled();
  await record('one explicit confirmation and no run');

  const first = await run(), firstPattern = '**/runs/'+first+'/evaluate';
  // Deliver a genuine prior response for a different case to the later action.
  await page.route(firstPattern,route => route.fulfill({json:previous}));
  await evaluate.click(); await expect(page.locator('.workbench-status')).toContainText('评测或证据与当前运行不符');
  await expect(dialog).toHaveCount(0); await expect(select).toHaveValue('connect-explain');
  await record('foreign result rejected'); await page.unroute(firstPattern);

  // Fail only the first local write of the completion's connection metadata.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value,...args) {
      if (this.name==='drafts' && value.passedConnectionSelections) {
        IDBObjectStore.prototype.put=put;
        throw new DOMException('fixture completion metadata write failed','QuotaExceededError');
      }
      return put.call(this,value,...args);
    };
  });
  await evaluate.click(); await expect(page.locator('.workbench-progress small')).toHaveText('已恢复原配置');
  await expect(dialog).toHaveCount(0); await record('local save failure suppressed success');
  await assess(first); await expect(dialog).toContainText('本关完成'); await expect(dialog).toContainText('同一方法 2/2');
  await expect(page.locator('dialog[open]')).toHaveCount(1); await record('completed');
  await page.screenshot({path:out+'/complete.png'});
  await button('留在画布').click(); await page.reload(); await expect(evaluate).toBeEnabled(); await expect(dialog).toHaveCount(0);
  await assess(first); await expect(dialog).toContainText('本关完成'); await record('repeat after reload');
  await button('留在画布').click();
  await button('运行设置').click(); await page.getByLabel('探索模型调用上限').selectOption('3');
  await button('关闭设置').click(); await expect(evaluate).toBeDisabled(); await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 0/2');
  await page.locator('[data-action=toggle-results]').click(); await page.locator('.workbench-history summary').click();
  const historicalCounts = await counts(); await button('评测此历史运行').click();
  await expect(page.locator('.workbench-status')).toContainText('历史运行 / 原配置'); await expect(dialog).toHaveCount(0);
  await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 0/2'); expect(await counts()).toEqual(historicalCounts);
  await record('history evaluation, other method');
  await button('运行设置').click(); await page.getByLabel('探索模型调用上限').selectOption('4'); await button('关闭设置').click();
  const evidenceURL = '**/runs/'+first+'/evidence';
  await page.route(evidenceURL,async route => {
    const response = await route.fetch({headers:{...route.request().headers(),origin:new URL(page.url()).origin}});
    const value = await response.json(); await route.fulfill({json:{...value,evidence:null}});
  });
  await page.reload(); await expect(page.locator('.workbench-status')).toContainText('证据不足 · 无法判定');
  await expect(evaluate).toBeDisabled(); await expect(dialog).toHaveCount(0);
  await record('missing evidence, no feedback'); await page.screenshot({path:out+'/missing-evidence.png'});
  await page.unroute(evidenceURL); await button('重新读取运行状态').click(); await expect(evaluate).toBeEnabled();

  // Replace the page and selection before releasing an already adjudicated HTTP response.
  let releaseOld!:()=>void, oldArrived!:()=>void;
  const oldHeld = new Promise<void>(resolve => {releaseOld=resolve;});
  const oldFetched = new Promise<void>(resolve => {oldArrived=resolve;});
  await page.route(firstPattern,async route => {
    const response = await route.fetch({headers:{...route.request().headers(),origin:new URL(page.url()).origin}});
    oldArrived(); await oldHeld; await route.fulfill({response}).catch(()=>undefined);
  });
  await evaluate.click(); await oldFetched; await page.reload(); await expect(select).toBeEnabled();
  await select.selectOption('connect-steps'); releaseOld();
  await expect(evaluate).toBeEnabled(); await expect(select).toHaveValue('connect-steps'); await expect(dialog).toHaveCount(0);
  await record('old action arrived after reload and different active case');
  await writeFile(out+'/current-evaluation-trace.json',JSON.stringify(events,null,2));
});
