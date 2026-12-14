/* global indexedDB, fetch */
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readTutorial } from '../../../../../../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';

const {CANVAS_UI_ORIGIN:origin,CANVAS_SPACE_EVIDENCE:out}=process.env;
assert(origin&&out);
const browser=await chromium.launch({headless:true}), page=await browser.newPage({viewport:{width:1008,height:661}});
const external=[],errors=[];
page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(external.push(r.request().url()),r.abort()));
const button=name=>page.getByRole('button',{name,exact:true});
try{
  await page.goto(origin);await readTutorial(page,'connect-model');
  await button('打开目录').click();
  await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click();
  await readTutorial(page,'session-control');
  await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible();
  const session=()=>page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const rows=await new Promise((resolve,reject)=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();
    return rows.find(d=>d.levelId==='session-control');
  });
  const passed=await page.evaluate(async()=>(await fetch('/api/v1/canvas/levels/build-loop/last-passed')).json());
  const imported=await session();
  assert.deepEqual(imported.editorState.fieldValues.canvasV2.graph,passed.completion.method.canonicalSolution);
  assert.deepEqual(imported.solution.agents[0].flow.edges,passed.execution.solution.agents[0].flow.edges);
  await button('我还不熟悉，逐轮学习').click();
  await page.getByRole('tab',{name:'内核编辑',exact:true}).click();
  const panel=page.locator('.session-kernel:visible'),cards=panel.locator('.loop-node');
  assert(await cards.count()>0);
  const locked=panel.getByRole('button',{name:/^断开 /}).first();
  assert(await locked.isDisabled());
  await page.getByRole('tab',{name:'Session 会话',exact:true}).click();
  for(const [name,topic] of [['A 内核','arithmetic'],['B 内核','conditionals']]){
    await button('新建会话').click();const form=page.getByRole('dialog',{name:'新建独立会话'});
    await form.getByLabel('会话名称').fill(name);await form.getByLabel('主题').selectOption(topic);await form.getByRole('button',{name:'确认保存'}).click();
    await expect(form).not.toBeVisible();await expect(page.locator('.session-main')).toContainText(name); await page.getByLabel('当前任务文本').fill('准备本轮会话');await button('准备输入（不启动）').click();await expect(page.getByLabel('当前任务文本')).toHaveValue('');
  }
  await page.getByRole('tab',{name:'五轮教学',exact:true}).click();await button('进入第 2 轮，显式连接新能力').click();
  const unfinished=await session();await page.getByRole('tab',{name:'五轮教学',exact:true}).click();
  await page.getByRole('button',{name:/帮助 4.*完整参考/}).click();
  const solved=JSON.parse(await page.locator('.session-course details').filter({has:page.getByText('当前实际内核的完整接线参考（只读）',{exact:true})}).locator('pre').innerText());
  const chosen=solved.agents[0].flow.nodes.flatMap(node=>Object.entries(node.inputs).map(([name,from])=>({node,name,from})))
    .find(({node,name,from})=>from.kind==='output'&&!unfinished.solution.agents[0].flow.nodes.find(n=>n.id===node.id)?.inputs[name]);
  assert(chosen);
  await page.getByRole('tab',{name:'内核编辑',exact:true}).click();
  const from=button(chosen.from.nodeId+' output '+chosen.from.port), to=button(chosen.node.id+' input '+chosen.name);
  await from.focus();await page.keyboard.press('Enter');await expect(from).toHaveAttribute('aria-pressed','true');
  await to.focus();await page.keyboard.press('Space');
  await expect.poll(async()=>(await session()).solution.agents[0].flow.nodes.find(n=>n.id===chosen.node.id).inputs[chosen.name]).toEqual(chosen.from);
  await cards.last().scrollIntoViewIfNeeded();await expect(cards.last()).toBeInViewport();
  assert(await page.locator('.react-flow').count()===0);
  await page.screenshot({path:join(out,'session-import.png')});
  const data={level:'session-control',sourceMethod:passed.completion.method.methodHash,importedGraphNodes:imported.editorState.fieldValues.canvasV2.graph.nodes.length,kernelCards:await cards.count(),inheritedRoundLocked:true,importRound:imported.editorState.fieldValues.sessionRound,editRound:unfinished.editorState.fieldValues.sessionRound,source:chosen.from,target:{node:chosen.node.id,port:chosen.name},external,errors};
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);await writeFile(join(out,'session.json'),JSON.stringify(data,null,2));
}catch(e){await page.screenshot({path:join(out,'session-failed.png')});throw e;}finally{await browser.close();}
