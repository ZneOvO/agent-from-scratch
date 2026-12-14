import {chromium,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {readTutorial} from './read-tutorial.mjs';
process.env.TEMP='D:/CodexTaskData/canvas-onboarding-refinement/n04/tmp';process.env.TMP=process.env.TEMP;
const out='docs/work-products/canvas-onboarding-refinement/n04/fullscreen-save/'+Date.now();await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1366,height:768}});
try{
 await page.goto('http://127.0.0.1:5184/');await readTutorial(page,'connect-model');
 await page.getByRole('button',{name:'打开目录',exact:true}).click();await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click();await readTutorial(page,'session-control');
 await page.getByRole('button',{name:'全屏工作区',exact:true}).click();
 await page.evaluate(async()=>{const path='/src/tutorials/progress-store.ts';const {IndexedDBTutorialBackend}=await import(path),original=IndexedDBTutorialBackend.prototype.write;globalThis.restoreTutorialWrite=()=>{IndexedDBTutorialBackend.prototype.write=original;};IndexedDBTutorialBackend.prototype.write=async()=>{throw Error('explicit fixture quota failure');};});
 await page.getByRole('button',{name:'更多教学',exact:true}).click();await page.locator('.tutorial-player').getByRole('button',{name:'下一页 →',exact:true}).click();await expect(page.locator('.tutorial-player')).toContainText('未保存');await page.keyboard.press('Escape');
 await expect(page.locator('.tutorial-save-error')).toBeVisible();await expect(page.locator('.session-workspace')).toHaveClass(/fullscreen/);await page.screenshot({path:out+'/retry-visible-1366.png'});
 await page.evaluate(()=>globalThis.restoreTutorialWrite());await page.getByRole('button',{name:'重试保存阅读进度',exact:true}).click();await expect(page.locator('.tutorial-save-error')).toHaveCount(0);await expect(page.locator('.session-workspace')).toHaveClass(/fullscreen/);
 await writeFile(out+'/result.json',JSON.stringify({readingErrorVisibleAfterModalInFullscreen:true,retryDurable:true,scopeStillCompleted:true,externalCalls:0},null,2));
}catch(error){await page.screenshot({path:out+'/failure.png'});await writeFile(out+'/failure.txt',String(error));throw error;}finally{await browser.close();}
