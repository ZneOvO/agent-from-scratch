import { test, expect } from '@playwright/test';
import { mkdir,writeFile } from 'node:fs/promises';
// @ts-expect-error Shared UI reading helper.
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
test('one complete Session workspace keeps the same selected task beside all four tabs',async({page})=>{
  const directory=process.env.N04_EVIDENCE!;await mkdir(directory,{recursive:true});
  await page.goto('/');await readTutorial(page,'connect-model');await page.getByRole('button',{name:'打开目录',exact:true}).click();await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click();await readTutorial(page,'session-control');
  const card=page.getByRole('complementary',{name:'当前任务卡'});await expect(card).toContainText('尚未选择会话');await page.screenshot({path:`${directory}/session-no-selection.png`});
  await page.getByRole('tab',{name:'Session 会话',exact:true}).click();
  for(const [name,topic] of [['A 实际会话','arithmetic'],['B 实际会话','conditionals']]){await page.getByRole('button',{name:'新建会话',exact:true}).click();const dialog=page.getByRole('dialog',{name:'新建独立会话'});await dialog.getByLabel('会话名称').fill(name!);await dialog.getByLabel('主题').selectOption(topic!);await dialog.getByRole('button',{name:'确认保存',exact:true}).click();await expect(dialog).not.toBeVisible();}
  await page.getByLabel('当前任务文本',{exact:true}).fill('B 独立输入，尚未提交');
  const geometry=[];
  for(const name of ['五轮教学','内核编辑','Session 会话','作品与交付']){
    await page.getByRole('tab',{name,exact:true}).click();await expect(card).toContainText('B 实际会话');await expect(card).toContainText('B 独立输入，尚未提交');
    for(const viewport of [{width:1440,height:900},{width:1366,height:768},{width:1008,height:661}]){
      await page.setViewportSize(viewport);const id=({五轮教学:'lesson',内核编辑:'kernel','Session 会话':'sessions',作品与交付:'delivery'})[name]!;await page.screenshot({path:`${directory}/session-${id}-${viewport.width}.png`});
      const rects=await page.evaluate(()=>Object.fromEntries(['.session-tab-content','.current-task-card','.session-current-actions','.session-actions'].map(selector=>{const r=document.querySelector(selector)!.getBoundingClientRect();return[selector,{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}];})));
      expect(rects['.current-task-card']!.bottom).toBeLessThanOrEqual(viewport.height);expect(rects['.current-task-card']!.right).toBeLessThanOrEqual(viewport.width);expect(rects['.session-tab-content']!.height).toBeGreaterThan(220);expect(rects['.session-current-actions']!.right).toBeLessThanOrEqual(rects['.current-task-card']!.x);
      geometry.push({tab:name,viewport,rects});
    }
  }
  await page.getByLabel('选择查看会话',{exact:true}).selectOption({label:'A 实际会话'});await expect(card).toContainText('A 实际会话');await expect(card).not.toContainText('B 独立输入');await page.getByLabel('选择查看会话',{exact:true}).selectOption({label:'B 实际会话'});await expect(card).toContainText('B 独立输入');
  await writeFile(`${directory}/session-geometry.json`,JSON.stringify({surface:'headless complete SessionWorkspace',geometry,counts:await(await page.request.get('/__level05/state')).json()},null,2));
});
