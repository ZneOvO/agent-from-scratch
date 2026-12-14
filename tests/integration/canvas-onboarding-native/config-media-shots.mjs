import {readFile} from 'node:fs/promises';
import {createNative,expect,assert} from './common.mjs';
import {readTutorial} from '../canvas-onboarding-gate/read-tutorial.mjs';
const s=await createNative(process.argv[2],'config-media-shots');
const catalog=JSON.parse(await readFile('apps/web/src/tutorials/catalog/tutorials.json','utf8')),shots=[];
try{
 await s.launch();await readTutorial(s.page,'connect-model');await s.resize(1366,768);await s.trackFixtureCounts();
 for(const [level,id,times]of[['connect-model','l1-connection-fields',[5,18,30]],['connect-model','l1-connection-reuse',[11,27,38]],['session-control','l5-model-instance',[8,16,30]]]){
  if(await s.page.locator('.tutorial-player').isVisible())await s.page.keyboard.press('Escape');
  if(await s.page.locator('.tutorial-entry').getAttribute('data-level')!==level){await s.selectLevel(level);await readTutorial(s.page,level);}
  await s.button('更多教学').click();const modal=s.page.locator('.tutorial-player'),tutorial=catalog.find(t=>t.levelId===level),topic=tutorial.topics.find(t=>t.slides.some(p=>p.id===id)),summary=modal.locator('.tutorial-topic-container>summary');
  if(await summary.count()&&!await summary.evaluate(e=>e.parentElement.open))await summary.click();
  await modal.getByRole('tab').nth(tutorial.topics.indexOf(topic)).click();await modal.locator('.tutorial-dots button').nth(topic.slides.findIndex(p=>p.id===id)).click();
  if(await summary.count()&&await summary.evaluate(e=>e.parentElement.open))await summary.click();
  await expect(modal.locator('.tutorial-page')).toHaveAttribute('data-page-id',id);const video=modal.locator('video');
  for(const time of times){await expect.poll(()=>video.evaluate(v=>v.currentTime),{timeout:50000}).toBeGreaterThan(time);const state=await video.evaluate(v=>({time:v.currentTime,duration:v.duration,paused:v.paused,src:v.currentSrc}));assert(!state.paused);const picker=await summary.evaluate(e=>e.parentElement.open);assert(!picker);const path=await s.footer(`${id}-uncovered-${time}`);shots.push({id,time:state.time,state,pickerOpen:picker,layout:path});await s.json('shots.json',shots);}
 }
 await s.assertFixtureCounts('all-visual-supplements');assert.deepEqual(s.errors,[]);await s.json('result.json',{status:'pass',shots,dimensions:s.dimensions,fixtureGenerations:s.fixtureGenerations,note:'Additional native screenshots with actual topic picker collapsed; original eight natural-loop evidence remains unchanged. No seek/play calls.'});await s.close();
}catch(error){await s.capture('failure').catch(()=>{});await s.json('failure.json',{error:String(error),stack:error.stack});throw error;}finally{await s.cleanup();}
