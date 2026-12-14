import { test,expect } from '@playwright/test';
import { mkdir,writeFile } from 'node:fs/promises';
// @ts-expect-error Shared UI helper.
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
// @ts-expect-error Shared UI helper.
import { canvasModelConnection } from '../canvas-workbench/component-connection.mjs';
test('1008 customer area supports real nodes, drag, keyboard wires, settings, stop and evaluation', async({page})=>{
  const directory=process.env.N04_EVIDENCE!;await mkdir(directory,{recursive:true});
  await page.setViewportSize({width:1008,height:661});await page.goto('/');await readTutorial(page,'connect-model');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const add=async(kind:string)=>{await page.locator(`[data-add="${kind}"]`).click();await button('适配画布').click();return (await page.locator(`[data-node-id^="${kind.replaceAll('.','-')}-"]`).last().getAttribute('data-node-id'))!;};
  const current=await add('input.current'),model=await add('llm.call'),output=await add('output');
  await page.getByLabel('显示控制端口',{exact:true}).check();
  for(const [from,port,to,input] of [[current,'text',model,'text'],[model,'text',output,'text']]){await button(`${from} 输出 ${port}`).focus();await page.keyboard.press('Enter');await button(`${to} 输入 ${input}`).focus();await page.keyboard.press('Enter');}
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await button('适配画布').click(); await page.waitForTimeout(350); await page.screenshot({path:`${directory}/minimum-before-drag.png`});
  const node=page.locator(`.react-flow__node[data-id="${model}"]`),old=await node.getAttribute('style'),bounds=(await node.locator('header').boundingBox())!; console.log('MINIMUM_DRAG',JSON.stringify({bounds,old}));
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+12);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width/2+25,bounds.y+35,{steps:8});await page.mouse.up();await expect(node).not.toHaveAttribute('style',old!);
  if(await button('关闭组件详情').count())await button('关闭组件详情').click();
  await canvasModelConnection(page,model);
  await page.locator(`.react-flow__node[data-id="${current}"]`).focus();await page.keyboard.press('Enter');await button('前往教学输入').click();await expect(page.getByLabel('本轮用户消息',{exact:true})).toBeFocused();await page.getByLabel('本轮用户消息',{exact:true}).fill('最小窗口实际输入');await button('关闭设置').click();
  await button('运行设置').click();await expect(page.getByLabel('探索模型调用上限',{exact:true})).toBeVisible();await button('关闭设置').click();
  await page.request.post('/fixture-hold');await button('运行').click();await expect(button('停止')).toBeEnabled();await page.screenshot({path:`${directory}/minimum-running.png`});await button('停止').click();await expect(page.locator('.workbench-status')).toContainText('已停止');await page.request.post('/fixture-release');
  await button('运行').click();await expect(button('评测本次结果')).toBeEnabled();await expect(page.locator('.workbench-status')).not.toContainText('本次运行已启动');
  const before=await (await page.request.get('/fixture-counts')).json();await button('评测本次结果').click();await expect(page.locator('.workbench-status')).toContainText('本轮教学通过');const after=await (await page.request.get('/fixture-counts')).json();expect(after).toEqual(before);
  await expect(page.getByRole('dialog', {name:'本轮教学通过'})).toBeVisible();
  await button('留在画布').click();
  await button('适配画布').click();await page.screenshot({path:`${directory}/minimum-completed.png`});
  const geometry=await page.evaluate(()=>Object.fromEntries(['.react-flow','.canvas-toolbar','.workbench-actions','.result-rail'].map(key=>{const r=document.querySelector(key)!.getBoundingClientRect();return[key,{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right}];})));
  expect(geometry['.react-flow']!.height).toBeGreaterThan(220);expect(geometry['.result-rail']!.bottom).toBeLessThanOrEqual(661);
  await writeFile(`${directory}/minimum-result.json`,JSON.stringify({surface:'headless complete Workspace',geometry,before,after,realUi:['add','drag','keyboard-wire','component-input-jump-focus','budget-settings','run','stop','evaluate-no-dispatch']},null,2));
});
