/* global navigator, document */
import {createNative,assert,pause} from './common.mjs';
const s=await createNative(process.argv[2],'cold-probe');
try{
 await s.launch(true);const samples=[];
 for(let i=0;i<3;i++){samples.push(await s.evaluate(()=>({activation:{hasBeenActive:navigator.userActivation.hasBeenActive,isActive:navigator.userActivation.isActive},url:document.URL,ready:document.readyState})));await pause(700);}
 await s.json('raw-fresh-probe.json',{samples,packets:s.raw.packets,identity:s.identity,description:'fresh UUID profile; direct Node WebSocket CDP; no Playwright connection or input; only userGesture:false Runtime.evaluate and native hello'});
 await s.close();assert(samples.every(s=>!s.activation.hasBeenActive&&!s.activation.isActive),'fresh raw-only host must not be gesture activated');
}finally{await s.cleanup();}
