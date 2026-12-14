import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import type { CanvasCatalog, CanvasEvidenceView } from '../../../apps/web/src/workspace/canvas-api';
// @ts-expect-error Shared browser/native entry journey.
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';

test('restore saved work and read retained L3/L4 task sources without external dispatch', async ({page}) => {
  const runId = process.env.WORKBENCH_SOURCE_RUN;
  test.skip(!runId, 'Requires a task-owned copy of a signed completed fixture.');
  const dir = process.env.N04_EVIDENCE!;
  await mkdir(dir,{recursive:true});
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const navigate = async (id:string, label:string) => {
    await button('打开目录').click();
    await page.locator('#course-navigation button').filter({hasText:label}).click();
    await readTutorial(page,id);
    await expect(page.locator('[data-action=toggle-results]')).toHaveAttribute('aria-expanded','false');
  };
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/'); await readTutorial(page,'connect-model');
  const get = (path:string) => page.evaluate(async path => {
    const response=await fetch(path); if (!response.ok) throw Error(`${response.status} ${path}`); return response.json();
  },path);
  const before = await (await page.request.get('/fixture-counts')).json();
  await navigate('call-tools','调用工具');
  await button('查看任务').click(); await page.locator('[data-reader-action=tools]').click();
  const field = page.getByLabel('工具用途',{exact:true}); await field.fill('隔离测试工具用途'); await button('关闭设置').click();
  await expect(page.locator('[data-reader-action=tools]')).toBeFocused(); await page.keyboard.press('Escape');
  const rail = page.locator('[data-action=toggle-results]'); await rail.click();
  await button('恢复最后通过版').click(); await button('确认恢复通过版').click();
  await expect(page.locator('.workbench-notice')).toContainText('已恢复最后全部通过');
  const saved = (await get('/api/v1/canvas/levels/call-tools/last-passed')).completion;
  await expect(page.locator('[data-node-id]')).toHaveCount(saved.method.canonicalSolution.nodes.length);
  const audits:unknown[]=[];
  for (const [level,caseId] of [['call-tools','tool-introduction'],['build-loop','loop-three-pages']] as const) {
    if(level==='build-loop') await navigate(level,'构建循环');
    await page.getByLabel('选择任务').selectOption(caseId); await button('查看任务').click();
    const reader=page.locator('.task-reader'), catalog:CanvasCatalog=await get(`/api/v1/canvas/levels/${level}/tasks`);
    const task=catalog.taskSet.cases.find(item=>item.caseId===caseId)!;
    await expect(reader.locator('[data-task-input]')).toHaveText(String(task.input.task.currentInput));
    expect(await reader.locator('.current-task-requirements li').allTextContents()).toEqual(task.requirements);
    expect(JSON.parse((await reader.locator('[data-task-expected]').textContent())!)).toEqual(task.expected);
    await page.screenshot({path:`${dir}/retained-${level}-public.png`});
    audits.push({level,caseId,taskKey:await page.locator('.canvas-workbench').getAttribute('data-task-key'),input:task.input.task.currentInput,expected:task.expected});
    await button('返回画布').click();
  }
  const source:CanvasEvidenceView=await get(`/api/v1/runs/${runId}/evidence`);
  const sourceMessages=source.run.report?.outputs.result; expect(Array.isArray(sourceMessages)).toBe(true);
  // Seed only this disposable browser context as a learner resuming teaching round two.
  await page.evaluate(async ({workspace,runId}) => {
    const key=`${workspace}/build-loop`;
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts'),read=store.get(key);
    read.onsuccess=()=>store.put({...read.result,caseId:null,round:2,currentInput:'读取第一轮的真实工具历史',teachingState:{sourceRunId:runId}},key);
    await new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);}); db.close();
  },{workspace:source.run.workspaceId,runId});
  await page.reload(); await button('查看任务').click();
  const reader=page.locator('.task-reader'); await expect(reader).toContainText(runId!);
  await expect(reader.locator('[data-task-history]')).toBeVisible();
  expect(JSON.parse((await reader.locator('[data-task-history]').textContent())!)).toEqual(sourceMessages);
  await page.screenshot({path:`${dir}/retained-loop-source.png`});
  await page.keyboard.press('Escape'); await expect(button('查看任务')).toBeFocused();
  const after=await (await page.request.get('/fixture-counts')).json(); expect(after).toEqual(before);
  await writeFile(`${dir}/retained-results.json`,JSON.stringify({runId,audits,sourceMessageCount:Array.isArray(sourceMessages) && sourceMessages.length,restoredNodes:saved.method.canonicalSolution.nodes.length,before,after},null,2));
});
