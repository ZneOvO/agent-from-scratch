/* global document, navigator */
import {createNative,assert,expect,pause} from './common.mjs';
import {readFile} from 'node:fs/promises';
import {readTutorial} from '../canvas-onboarding-gate/read-tutorial.mjs';
const tutorial=JSON.parse(await readFile('apps/web/src/tutorials/catalog/tutorials.json','utf8'))[0],topic=tutorial.topics.find(t=>t.slides.some(p=>p.id==='l1-connection-reuse'));
const s=await createNative(process.argv[2],'cold-resume');
try{
 await s.launch();await readTutorial(s.page,'connect-model');await s.button('更多教学').click();
 const modal=s.page.locator('.tutorial-player');await modal.getByRole('tab').nth(1).click();await modal.locator('.tutorial-dots button').nth(3).click();
 await expect(modal.locator('.tutorial-page')).toHaveAttribute('data-page-id','l1-connection-reuse');await expect(s.page.locator('.tutorial-entry')).toHaveAttribute('data-persistence','saved');await s.close();await s.launch(true);
 const activation=()=>s.evaluate(()=>({hasBeenActive:navigator.userActivation.hasBeenActive,isActive:navigator.userActivation.isActive}));
 const before=await activation();assert.deepEqual(before,{hasBeenActive:false,isActive:false});assert(await s.evaluate(()=>!document.querySelector('dialog.tutorial-player[open]')));
 await s.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='更多教学').click());
 await expect.poll(()=>s.evaluate(()=>document.querySelector('.tutorial-page')?.dataset.pageId)).toBe(tutorial.topics[0].slides[0].id);
 await s.evaluate(()=>{[...document.querySelectorAll('.tutorial-player [role=tab]')].find(e=>e.textContent.includes('配置模型连接')).click();});
 await expect.poll(()=>s.evaluate(()=>document.querySelector('.tutorial-page')?.dataset.pageId)).toBe(topic.slides[0].id);
 for(let i=0;i<topic.slides.findIndex(p=>p.id==='l1-connection-reuse');i++){await s.evaluate(()=>document.querySelector('.tutorial-forward button').click());await expect.poll(()=>s.evaluate(()=>document.querySelector('.tutorial-page')?.dataset.pageId)).toBe(topic.slides[i+1].id);}
 await expect.poll(()=>s.evaluate(()=>document.querySelector('.tutorial-page')?.dataset.pageId)).toBe('l1-connection-reuse');
 await expect.poll(()=>s.evaluate(()=>{const v=document.querySelector('.tutorial-player video');return !!v&&!v.paused&&v.currentTime>.05;})).toBe(true);
 const sample=()=>s.evaluate(()=>{const v=document.querySelector('.tutorial-player video');return{time:v.currentTime,paused:v.paused,muted:v.muted,loop:v.loop,activation:{hasBeenActive:navigator.userActivation.hasBeenActive,isActive:navigator.userActivation.isActive}};});
 const samples=[await sample()];await s.capture('cold-nondefault-navigated');await pause(850);samples.push(await sample());assert(samples[1].time>samples[0].time+.3);assert(samples.every(v=>v.muted&&v.loop&&!v.paused&&!v.activation.hasBeenActive&&!v.activation.isActive));
 await s.json('cold-no-activation.json',{before,after:await activation(),samples,packets:s.raw.packets,entry:'real More/topic/Next buttons after native restart: first page then legal navigation to non-first video; no playback call, seek, React or IDB injection'});await s.close();
}catch(error){await s.json('failure.json',{error:String(error),stack:error.stack,packets:s.raw?.packets});throw error;}finally{await s.cleanup();}
