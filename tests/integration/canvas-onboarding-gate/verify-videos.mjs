import {chromium,expect}from'@playwright/test';
import {createHash} from 'node:crypto';
import{readFile,writeFile,mkdir}from'node:fs/promises';import{resolve,join}from'node:path';
process.env.TEMP = join(process.env.TUTORIAL_DATA_ROOT ?? 'D:/CodexTaskData/canvas-onboarding-refinement/n04','tmp'); process.env.TMP = process.env.TEMP;
const webOrigin=process.env.TUTORIAL_WEB_ORIGIN ?? 'http://127.0.0.1:5184';
const out=resolve(process.env.TUTORIAL_EVIDENCE_DIR ?? `docs/work-products/canvas-onboarding-refinement/${process.env.TUTORIAL_EVIDENCE_NODE ?? 'n04'}/playback`);await mkdir(out,{recursive:true});
const catalog=JSON.parse(await readFile('apps/web/src/tutorials/catalog/tutorials.json','utf8')),clips=[];
for(const t of catalog)for(const s of [...t.intro,...t.topics.flatMap(t=>t.slides)])if(s.media.kind==='video'&&!clips.some(c=>c.src===s.media.src))clips.push({level:t.levelId,page:s.id,src:s.media.src,steps:s.media.fallbackSteps});
if(!clips.length)throw Error('No current recordings are registered; n05 recording work is still pending.');
const desired=process.argv[2]?.split(',');
const prior=desired?JSON.parse(await readFile(join(out,'verification.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{"results":[]}';throw error;})):null;
const browser=await chromium.launch({headless:true}),results=prior?prior.results.filter(r=>!desired.includes(r.page)):[],external=[];
try{for(const clip of clips.filter(c=>!desired||desired.includes(c.page))){
 const context=await browser.newContext({viewport:{width:1440,height:900}}),p=await context.newPage();await context.route('**/*',r=>{const url=new URL(r.request().url());if(!['localhost','127.0.0.1'].includes(url.hostname)){external.push(url.href);return r.abort();}return r.continue();});
 await p.goto(`${webOrigin}/tutorial-content.html?level=${clip.level}&page=${clip.page}&cold=1`);const video=p.locator('video');await expect(video).toBeVisible();await expect.poll(()=>video.evaluate(v=>!v.paused&&v.currentTime>.05)).toBe(true);
 const initial=await video.evaluate(v=>({muted:v.muted,defaultMuted:v.defaultMuted,volume:v.volume,duration:v.duration,width:v.videoWidth,height:v.videoHeight,paused:v.paused,currentTime:v.currentTime,loop:v.loop}));expect(initial.muted&&initial.defaultMuted&&initial.loop).toBe(true);expect(initial.volume).toBe(0);
 const times=[],shots=[];let previous=0,looped=false,nextShot=0;const start=Date.now();
 while(Date.now()-start<(initial.duration+2.5)*1000){const time=await video.evaluate(v=>v.currentTime);times.push({wallMs:Date.now()-start,time});if(time<previous-.3)looped=true;previous=time;if(Date.now()-start>=nextShot){const index=shots.length;await video.screenshot({path:join(out,`${clip.page}-${index}.png`)});shots.push({index,time});nextShot+=2000;}if(looped&&Date.now()-start>initial.duration*1000)break;await p.waitForTimeout(130);}
 expect(looped).toBe(true);expect(Math.max(...times.map(t=>t.time))).toBeGreaterThan(initial.duration-.5);
 const handle=await video.elementHandle();const next=p.getByRole('button',{name:'下一页 →',exact:true});if(await next.count())await next.click();else await p.getByRole('button',{name:'← 上一页',exact:true}).click();await expect.poll(()=>handle.evaluate(v=>v.paused&&!v.hasAttribute('src'))).toBe(true);const stopped=await handle.evaluate(v=>({paused:v.paused,src:v.getAttribute('src')}));
 const sha256=createHash('sha256').update(await readFile('apps/web/public'+clip.src)).digest('hex');results.push({...clip,sha256,...initial,times,shots,looped,stopped});await context.close();console.log(JSON.stringify({clip:clip.page,duration:initial.duration,samples:times.length,looped,stopped}));
}
const context=await browser.newContext({viewport:{width:1366,height:768}}),p=await context.newPage();await context.route('**'+clips[0].src,r=>r.fulfill({status:200,contentType:'video/webm',body:'not-a-video'}));await p.goto(`${webOrigin}/tutorial-content.html?level=${clips[0].level}&page=${clips[0].page}&cold=1`);await expect(p.locator('.tutorial-media-fallback')).toBeVisible();await expect(p.locator('.tutorial-media-fallback li')).toHaveCount(clips[0].steps.length);await p.screenshot({path:join(out,'invalid-video-readable-fallback.png')});await context.close();expect(external).toEqual([]);
await writeFile(join(out,'verification.json'),JSON.stringify({results:results.sort((a,b)=>clips.findIndex(c=>c.page===a.page)-clips.findIndex(c=>c.page===b.page)),external,invalidVideoFallback:true,normalAutoplay:'Fresh contexts, no click/gesture before playback; whole natural loops sampled'},null,2));
}finally{await browser.close();}
