import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import type { CanvasCatalog, CanvasCompileRequest } from '../../../apps/web/src/workspace/canvas-api';
// @ts-expect-error Shared visible UI journey.
import { journey } from '../canvas-workbench/journey.mjs';
// @ts-expect-error Shared visible UI journey.
import { loopJourney } from '../canvas-loop/journey.mjs';
test('complete Workbench and Session integration through teaching and all nine public tasks', async ({ page }) => {
  const directory = process.env.N04_EVIDENCE!;
  await mkdir(directory, { recursive:true });
  const checkpoints: unknown[] = [], errors: string[] = [];
  const catalogs=new Map<string,CanvasCatalog>(), sourceAudits:unknown[]=[], pendingAudits:Promise<void>[]=[];
  page.on('response',response=>{const match=response.url().match(/\/canvas\/levels\/([^/]+)\/tasks$/);if(match)pendingAudits.push(response.json().then(value=>{catalogs.set(match[1]!,value);}));});
  let lastRead: {actual: string | null; requirements: string[]; card: string} | undefined;
  const inspectTask = async () => {
    await page.getByRole('button', {name:'查看任务',exact:true}).click();
    const reader = page.locator('.task-reader');
    if (await reader.getByText(/服务端原始历史/).count()) await expect(reader.locator('[data-task-history]')).toBeVisible();
    lastRead = { actual: await reader.locator('[data-task-input]').textContent(), requirements:await reader.locator('.current-task-requirements li').allTextContents(), card:await reader.innerText() };
    await reader.getByRole('button', {name:'返回画布'}).click();
  };
  page.on('request',request=>{if(request.method()!=='POST'||!request.url().endsWith('/api/v1/runs'))return;const body=request.postDataJSON() as CanvasCompileRequest;if(body.canvasVersion!=='2.0.0')return;
    if (!lastRead) return;
    const {actual, requirements, card} = lastRead; lastRead = undefined;
    if(body.target.kind==='case'){const target=body.target;const task=catalogs.get(body.levelId)!.taskSet.cases.find(item=>item.caseId===target.caseId)!;expect(actual).toBe(String(task.input.task.currentInput));expect(requirements).toEqual(task.requirements);}
    else {expect(actual).toBe(body.target.currentInput);if(body.target.sourceRunId)expect(card).toContain(body.target.sourceRunId);}
    sourceAudits.push({levelId:body.levelId,target:body.target,actualInput:actual,requirements,card});
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const checkpoint = async (name: string) => {
    const sizes = name.includes('complete') || name.includes('session-import') ? [{width:1440,height:900},{width:1366,height:768},{width:1008,height:661}] : [{width:1440,height:900}];
    for (const viewport of sizes) {
      await page.setViewportSize(viewport);
      await page.screenshot({ path:`${directory}/${name}-${viewport.width}.png` });
      const surface = page.locator('.workbench-heading, .current-task-card').filter({visible:true}).first();
      checkpoints.push({ name, viewport, task: await surface.innerText(), geometry: await surface.boundingBox() });
    }
    await page.setViewportSize({width:1440,height:900});
    await writeFile(`${directory}/checkpoints.json`,JSON.stringify(checkpoints,null,2));
  };
  await page.goto('/');
  const canvas = await journey(page, checkpoint, undefined, inspectTask);
  await writeFile(`${directory}/canvas-result.json`,JSON.stringify(canvas,null,2));
  const loop = await loopJourney(page, checkpoint, inspectTask);
  await writeFile(`${directory}/loop-result.json`,JSON.stringify(loop,null,2));
  await Promise.all(pendingAudits);
  await writeFile(`${directory}/task-source-audits.json`,JSON.stringify(sourceAudits,null,2));
  await page.context().storageState({ path:`${directory}/storage.json`,indexedDB:true });
  expect(errors).toEqual([]);
});
