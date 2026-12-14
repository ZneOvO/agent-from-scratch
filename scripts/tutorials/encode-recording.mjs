import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
// Playwright's own ffmpeg build (VP8 via libvpx). TUTORIAL_FFMPEG names the executable; it is normally at
// <Playwright browsers directory>/ffmpeg-1011/ffmpeg-win64.exe.
export const ffmpeg=process.env.TUTORIAL_FFMPEG;
if(!ffmpeg)throw Error('Set TUTORIAL_FFMPEG to the ffmpeg executable used for encoding.');
/** Sample actual CDP frame timestamps at 25 fps; static periods repeat the last genuine frame. */
export async function encodeRecording({frames,output,crop,log}){
 const filter=crop?`crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`:'null';
 const args=['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','25','-c:v','mjpeg','-i','pipe:0','-vf',filter,'-r','25','-c:v','libvpx','-crf','10','-b:v','1800k','-threads','2','-pix_fmt','yuv420p','-an',output];
 const child=spawn(ffmpeg,args,{stdio:['pipe','ignore','pipe']}),end=once(child,'close');let stderr='';child.stderr.on('data',b=>{stderr+=b;});let failure;child.stdin.on('error',e=>{failure=e;});
 const data=await Promise.all(frames.map(f=>readFile(f.file))),duration=frames.at(-1).t-frames[0].t+1.8;let index=0;
 for(let tick=0;tick<Math.ceil(duration*25);tick++){
  while(index+1<frames.length&&frames[index+1].t-frames[0].t<=tick/25)index++;
  if(failure)break;if(!child.stdin.write(data[index]))await Promise.race([once(child.stdin,'drain'),end]);
 }
 child.stdin.end();const [code]=await end;await writeFile(log,stderr);if(code!==0)throw Error(`Encoder ${code}: ${stderr}`);return{exitCode:code,duration,frameRate:25};
}
