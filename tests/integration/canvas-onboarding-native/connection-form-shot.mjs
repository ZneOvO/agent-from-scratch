/* global document */
// Supplemental real-form framing; no repeated connection or Run journey.
import {createNative,assert,expect} from './common.mjs';
import {readTutorial} from '../canvas-onboarding-gate/read-tutorial.mjs';
const s=await createNative(process.argv[2],'form-shot'),shots=[];
async function capture(name){
 const body=s.page.locator('.detail-body:not([hidden])');await body.hover();await s.page.mouse.wheel(0,-10000);await expect.poll(()=>body.evaluate(e=>e.scrollTop)).toBe(0);
 const geometry=await s.page.locator('.component-connection').evaluate(el=>{const clip=el.closest('.detail-body').getBoundingClientRect(),elements=[...el.querySelectorAll('.connection-fields > label input,[data-action="save-component-connection"]')];return{clip:clip.toJSON(),fields:elements.map(field=>({label:field.getAttribute('aria-label')??field.closest('label')?.innerText??field.textContent,rect:(field.closest('label')??field).getBoundingClientRect().toJSON()})),title:document.querySelector('.detail-heading h2').textContent,phase:el.querySelector('.connection-phase').textContent};});
 assert.equal(geometry.fields.length,6);for(const field of geometry.fields)assert(field.rect.top>=geometry.clip.top&&field.rect.bottom<=geometry.clip.bottom&&field.rect.left>=geometry.clip.left&&field.rect.right<=geometry.clip.right,JSON.stringify(field));
 await s.capture(name);shots.push({name,...geometry});await s.json('shots.json',shots);
}
try{
 await s.launch();await s.trackFixtureCounts();await readTutorial(s.page,'connect-model');await expect(s.page.locator('[data-add="llm.call"]')).toBeEnabled();await s.page.locator('[data-add="llm.call"]').click();await s.button('适配画布').click();const node=s.page.locator('[data-node-kind="llm.call"]');
 const target=await node.count()?node:s.page.locator('[data-node-id^="llm-call-"]');await target.first().locator('header').dblclick();await expect(s.page.locator('dialog.component-details')).toBeVisible();await s.button('新连接').click();await s.page.getByLabel('API key',{exact:true}).fill('invalid-native-form-framing-only');await s.page.getByRole('checkbox',{name:'记住连接（当前 Windows 用户加密保存）',exact:true}).check();
 for(const[w,h]of[[1366,768],[1440,900]]){await s.resize(w,h);await capture(`new-form-${w}`);}
 await s.page.locator('[data-action="save-component-connection"]').click();await expect(s.page.locator('.connection-phase')).toHaveText('已绑定');await expect(s.page.locator('.connection-message')).toContainText('配置已保存');
 for(const[w,h]of[[1366,768],[1440,900]]){await s.resize(w,h);await capture(`saved-form-${w}`);}
 await s.button('关闭组件详情').click();await s.assertFixtureCounts('after-real-form-save');assert.deepEqual(s.errors,[]);assert.deepEqual(s.external,[]);await s.close();await s.json('result.json',{status:'pass',shots,dimensions:s.dimensions,fixtureGenerations:s.fixtureGenerations,scope:'Actual current-component form before/after save; normal wheel scrolling restores the visible clipping region. No Run or graph/connection state injection.'});
}catch(error){await s.capture('failure').catch(()=>{});await s.json('fatal.json',{error:String(error),stack:error.stack});throw error;}finally{await s.cleanup();}
