import { test,expect } from '@playwright/test';
import { readFile,mkdir,writeFile } from 'node:fs/promises';
import type { Draft,SessionInput } from '@agent-learning/contracts';
test('final compact L5 at 1008 supports visible ports, real rewiring and atomic instance undo',async({browser})=>{
  const directory=process.env.N04_EVIDENCE!;await mkdir(directory,{recursive:true});
  const context=await browser.newContext({viewport:{width:1008,height:661},storageState:JSON.parse(await readFile(process.env.N04_SESSION_STORAGE!,'utf8'))});
  const page=await context.newPage(),button=(name:string)=>page.getByRole('button',{name,exact:true});
  const draft=async()=>page.evaluate(()=>new Promise<Draft>((resolve,reject)=>{const open=indexedDB.open('agent-learning-workspace-v2');open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result,request=db.transaction('drafts').objectStore('drafts').getAll();request.onsuccess=()=>{db.close();resolve(request.result.find((item:Draft)=>item.levelId==='session-control'));};};}));
  try{
    await page.goto('http://127.0.0.1:5294/');await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-ready','true');
    if(await page.locator('.tutorial-entry').getAttribute('data-level')!=='session-control'){await button('打开目录').click();await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click();}
    await page.getByRole('tab',{name:'内核编辑',exact:true}).click();
    const before=await draft(),flow=before.solution.agents[0]!.flow;
    const save=flow.nodes.find(node=>node.kind==='session.save'&&node.inputs.response?.kind==='output')!;
    const original=save.inputs.response!;if(original.kind!=='output')throw Error('Expected genuine output source');
    const card=page.locator('.current-task-card'),node=page.locator(`.loop-node[data-node-id="${save.id}"]`);
    await node.locator('details>summary').click();await button(`断开 ${save.id}.response`).click();
    await expect.poll(async()=>Boolean((await draft()).solution.agents[0]!.flow.nodes.find(item=>item.id===save.id)!.inputs.response)).toBe(false);
    const source=button(`${original.nodeId} output ${original.port}`),target=button(`${save.id} input response`);
    await source.focus();await page.keyboard.press('Enter');await expect(source).toHaveAttribute('aria-pressed','true');await target.focus();await page.keyboard.press('Space');
    await expect.poll(async()=>(await draft()).solution.agents[0]!.flow.nodes.find(item=>item.id===save.id)!.inputs.response).toEqual(original);
    const model=flow.nodes.find(item=>item.kind==='llm.call')!;
    await page.locator(`[data-configure-model="${model.id}"]`).click();await page.getByText('实例输出上限与请求能力',{exact:true}).click();await page.getByLabel('单次输出 token 上限',{exact:true}).fill(String(Number(model.config.maxOutputTokens)-1));await button('应用实例参数').click();await button('返回内核').click();
    await expect.poll(async()=>(await draft()).solution.agents[0]!.flow.nodes.find(item=>item.id===model.id)!.config.maxOutputTokens).toBe(Number(model.config.maxOutputTokens)-1);
    await button('撤销上次组件配置').click();await expect.poll(async()=>(await draft()).solution).toEqual(before.solution);
    const modelCard=page.locator(`.loop-node[data-node-id="${model.id}"]`);await modelCard.locator('header').scrollIntoViewIfNeeded();await page.screenshot({path:`${directory}/session-kernel-1008-high-ports.png`});
    await modelCard.locator('.loop-port').last().scrollIntoViewIfNeeded();await page.screenshot({path:`${directory}/session-kernel-1008-data-ports.png`});
    const geometry={task:await card.boundingBox(),area:await page.locator('.session-tab-content').boundingBox(),node:await modelCard.boundingBox(),ports:await modelCard.locator('.loop-port').count()};
    expect(geometry.task!.y+geometry.task!.height).toBeLessThanOrEqual(661);expect(geometry.ports).toBeGreaterThan(5);
    await writeFile(`${directory}/session-minimum-result.json`,JSON.stringify({surface:'headless complete SessionWorkspace',geometry,checks:['disconnect actual saved response source','keyboard reconnect real source','edit instance tokens','atomic undo restores solution','task card remains beside internal scroller'],round:before.editorState.fieldValues.sessionRound,sourceRunInputKinds:['initial','supplement','followUp'] satisfies SessionInput['kind'][]},null,2));
  }finally{await context.close();}
});
