import { test,expect } from '@playwright/test';
import { mkdir,writeFile } from 'node:fs/promises';
// @ts-expect-error Shared visible reading helper.
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
// @ts-expect-error Shared current connection form.
import { canvasModelConnection } from '../canvas-workbench/component-connection.mjs';
test('full Workbench follows terminal events before durable reads, explicit recovery, and uncertain starts',async({page})=>{
  const directory=process.env.N04_EVIDENCE!;await mkdir(directory,{recursive:true});
  const streams:{url:string;status:number;workspace:string|undefined}[]=[];
  page.on('response',response=>{if(response.url().includes('/events?afterSeq='))streams.push({url:response.url(),status:response.status(),workspace:response.request().headers()['x-agent-workspace-id']});});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/');await readTutorial(page,'connect-model');
  const add=async(kind:string)=>{await page.locator(`[data-add="${kind}"]`).click();await button('适配画布').click();return(await page.locator(`[data-node-id^="${kind.replaceAll('.','-')}-"]`).last().getAttribute('data-node-id'))!;};
  const input=await add('input.current'),model=await add('llm.call'),output=await add('output');
  for(const [from,port,to,target] of [[input,'text',model,'text'],[model,'text',output,'text']]){await button(`${from} 输出 ${port}`).focus();await page.keyboard.press('Enter');await button(`${to} 输入 ${target}`).focus();await page.keyboard.press('Enter');}
  await canvasModelConnection(page,model);
  let freeze=false,unavailable=false;const snapshots=new Map<string,string>();
  // Keep actual earlier HTTP bytes, while the independent genuine SSE stream advances.
  await page.route(/\/api\/v1\/(canvas\/latest-attempt|runs\/[^/]+\/evidence)$/,async route=>{
    if(unavailable){await route.fulfill({status:503,json:{error:{code:'FIXTURE_READ_UNAVAILABLE'}}});return;}
    const key=route.request().url();
    if(freeze&&snapshots.has(key)){await route.fulfill({status:200,contentType:'application/json',body:snapshots.get(key)!});return;}
    const response=await route.fetch({headers:{...route.request().headers(),origin:new URL(page.url()).origin}}),body=await response.text();const value=JSON.parse(body);
    if(value.run&&['queued','running'].includes(value.run.status))snapshots.set(key,body);
    await route.fulfill({response,body});
  });
  await page.request.post('/fixture-release');await page.request.post('/fixture-hold');await button('运行').click();await expect.poll(()=>snapshots.size).toBeGreaterThanOrEqual(2);freeze=true;await page.request.post('/fixture-release');
  await expect(page.locator('.workbench-status')).toContainText('运行完成 · 完整证据尚未保存');await expect(page.locator('.workbench-status')).not.toContainText('本次运行已启动');await expect(button('评测本次结果')).toBeDisabled();
  await expect(page.getByText('运行中 · 可调整布局',{exact:true})).toHaveCount(0);await expect(page.locator('.canvas-edit-state')).toHaveText('接线与配置已锁定 · 可调整布局');await expect(page.locator('[data-add="llm.call"]')).toBeDisabled();
  await page.screenshot({path:`${directory}/terminal-before-durable.png`});
  await expect(button('重新读取运行状态')).toBeVisible();freeze=false;unavailable=true;await button('重新读取运行状态').click();await expect(page.locator('.workbench-status')).toContainText('读取失败');await expect(button('评测本次结果')).toBeDisabled();await page.screenshot({path:`${directory}/read-failure.png`});
  unavailable=false;await button('重新读取运行状态').click();await expect(button('评测本次结果')).toBeEnabled();await expect(page.locator('.workbench-status')).toContainText('可评测');await page.screenshot({path:`${directory}/recovered-terminal.png`});
  const before=await(await page.request.get('/fixture-counts')).json();await button('评测本次结果').click();await expect(page.locator('.workbench-status')).toContainText('本轮教学通过');await button('留在画布').click();const afterEvaluation=await(await page.request.get('/fixture-counts')).json();expect(afterEvaluation).toEqual(before);
  // A failed new POST cannot select the earlier successful attempt.
  await page.route('**/api/v1/runs',route=>route.request().method()==='POST'?route.abort('failed'):route.continue());await button('运行').click();await expect(page.locator('.workbench-status')).toContainText('启动未确认');await expect(button('评测本次结果')).toBeDisabled();await page.locator('[data-action=toggle-results]').click();await expect(page.locator('.workbench-output')).toContainText('未选用旧记录');await page.screenshot({path:`${directory}/start-unknown.png`});
  await page.unroute('**/api/v1/runs');await button('运行').click();await expect(button('评测本次结果')).toBeEnabled();const beforeSecondEvaluation=await(await page.request.get('/fixture-counts')).json();await button('评测本次结果').click();await expect(page.locator('.workbench-status')).toContainText('本轮教学通过');await button('留在画布').click();const afterSecondEvaluation=await(await page.request.get('/fixture-counts')).json();expect(afterSecondEvaluation).toEqual(beforeSecondEvaluation);
  await button('查看任务').click();await button('教学输入与历史').click();await page.getByLabel('本轮用户消息',{exact:true}).fill('修改后的新问题，需要重新运行');await button('关闭设置').click();await button('返回画布').click();await expect(button('评测本次结果')).toBeDisabled();await expect(page.locator('.workbench-status')).toContainText('输入已修改');await expect(page.locator('.workbench-status')).toContainText('旧记录 · 评测通过');
  const workspace=await page.evaluate(async()=>(await(await fetch('/api/v1/canvas/workspace')).json()).workspaceId as string);
  expect(streams.length).toBeGreaterThan(0);expect(streams.every(item=>item.status===200&&item.workspace===workspace)).toBe(true);
  const successfulStreams=[...streams],wrongWorkspace=await page.evaluate(async url=>(await fetch(url,{headers:{'x-agent-workspace-id':'wrong-fixture-workspace'}})).status,streams[0]!.url);expect(wrongWorkspace).toBe(403);
  await writeFile(`${directory}/feedback-result.json`,JSON.stringify({surface:'headless full CanvasWorkbench',transportFaults:'previous real HTTP bytes / 503 / aborted POST',checks:['terminal-before-durable','read-failure-no-old-fallback','explicit-recovery','evaluate-zero-extra-dispatch','start-unknown-no-old-selection','fresh-start-recovery','input-edit-requires-rerun','correct-workspace-SSE-200','wrong-workspace-still-403'],successfulStreams,wrongWorkspace,evaluations:[{before,after:afterEvaluation},{before:beforeSecondEvaluation,after:afterSecondEvaluation}],segmentWithOneNewRun:{before,after:await(await page.request.get('/fixture-counts')).json()}},null,2));
});
