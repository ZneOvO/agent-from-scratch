/* global document */
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {createNative,pause,root,expect} from './common.mjs';
const s=await createNative(process.argv[2],'hide-probe');
try{
 await s.launch();await expect.poll(()=>s.page.locator('video').evaluate(v=>!v.paused&&v.currentTime>.1)).toBe(true);await s.physical('visible-before');
 const sample=()=>s.page.evaluate(()=>({visibility:document.visibilityState,time:document.querySelector('video').currentTime,paused:document.querySelector('video').paused}));const before=await sample();
 const minimize=execFileSync(process.env.CANVAS_PYTHON,['-X','utf8',join(root,'tests/integration/canvas-onboarding-native/window-state.py'),String(s.child.pid),'minimize'],{windowsHide:true,encoding:'utf8'});await pause(200);const hiddenStart=await sample();await pause(1800);const hiddenEnd=await sample();
 const restore=execFileSync(process.env.CANVAS_PYTHON,['-X','utf8',join(root,'tests/integration/canvas-onboarding-native/window-state.py'),String(s.child.pid),'restore'],{windowsHide:true,encoding:'utf8'});await pause(500);await s.json('result.json',{before,minimize,hiddenStart,hiddenEnd,restore,restored:await sample(),nativeSurface:'visible WinForms on isolated desktop, no visibility event injection'});await s.capture('restored');await s.close();console.log(s.out);
}finally{await s.cleanup();}
