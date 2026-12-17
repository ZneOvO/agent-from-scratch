import {readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {uiSourceCommit,sourceCommitOf,officialSources} from './content-data.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const path='apps/web/public/tutorials/media-manifest.json',previous=JSON.parse(await readFile(path,'utf8'));
import {evidenceDirectory as evidence} from './evidence.mjs';
const bytes=await readFile('apps/web/src/tutorials/catalog/tutorials.json'),catalog=JSON.parse(bytes);
const recordings=JSON.parse(await readFile('scripts/tutorials/recordings.json','utf8')).recordings;
const pages=catalog.flatMap(t=>[...t.intro,...t.topics.flatMap(x=>x.slides)]),refs=new Map();
for(const t of catalog)for(const p of [...t.intro,...t.topics.flatMap(x=>x.slides)]){
 const m=p.media,paths=m.kind==='illustration'?[m.src]:m.kind==='video'?[m.src,m.poster]:[m.poster,...m.frames.map(f=>f.src)];
 for(const path of paths){const rows=refs.get(path)??[];rows.push({levelId:t.levelId,pageId:p.id,mediaKind:m.kind});refs.set(path,rows);}
}
const assets=[];
for(const [path,pages] of refs){
 const bytes=await readFile('apps/web/public'+path);let width,height,durationSeconds=0,format,sourceCommit=sourceCommitOf(pages[0].levelId);
 const retained=[...previous.assets,...(previous.retainedHistoricalAssets??[])].find(asset=>asset.path===path&&asset.sha256===sha(bytes));
 if(path.endsWith('.svg')){const s=bytes.toString();width=Number(s.match(/width="(\d+)"/)[1]);height=Number(s.match(/height="(\d+)"/)[1]);format='image/svg+xml';}
 else{
  const recording=recordings.find(r=>r.status==='verified'&&(r.src===path||r.poster===path));const diagramCapture=/^\/tutorials\/diagrams\/v\d+\//.test(path)&&path.endsWith('.png');if(!recording&&!diagramCapture)throw Error('Missing verified recording/captured diagram provenance: '+path);sourceCommit=recording?.sourceCommit??uiSourceCommit;
  if(path.endsWith('.png')){width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20);format='image/png';}
  else {const evidence=JSON.parse(await readFile(recording.playbackEvidence,'utf8')),result=evidence.results.find(r=>r.src===path);if(!result||result.sha256!==sha(bytes)||!result.looped||!result.stopped?.paused)throw Error('Missing final playback/hash evidence: '+path);({width,height}=result);durationSeconds=result.duration;format='video/webm; codecs="vp8"';}
 }
 assets.push({...(retained??{}),path,width,height,durationSeconds,format,bytes:bytes.length,sha256:sha(bytes),uiSourceCommit:retained?.uiSourceCommit??sourceCommit,hasAudio:false,source:retained?.source??(path.includes('/diagrams/')?'Original current geometry / course diagram; Session cards from frozen real renderer':'Isolated real product renderer recording'),license:retained?.license??'Original repository artwork / UI capture; repository rights apply.',pages});
}
// Only what the catalog shows is shipped. Media no page refers to any more is removed from the package
// (it stays in git history); the list is kept, empty, so readers of the manifest need no change.
const retainedHistoricalAssets=[];
const tracked=new Set(refs.keys()),stray=[];
// 录像目录可能不在（现在没有录像，git 不存空目录）。
for(const directory of ['diagrams','video'])if(existsSync(`apps/web/public/tutorials/${directory}`))for(const entry of await readdir(`apps/web/public/tutorials/${directory}`,{recursive:true,withFileTypes:true}))if(entry.isFile()){const file=`/tutorials/${directory}/${relative(`apps/web/public/tutorials/${directory}`,join(entry.parentPath,entry.name)).replaceAll('\\','/')}`;if(!tracked.has(file))stray.push(file);}
if(process.env.TUTORIAL_PRUNE==='1')for(const file of stray)await rm('apps/web/public'+file);
else if(stray.length)throw Error(`${stray.length} media files are not referenced by the catalog (first: ${stray[0]}). Run again with TUTORIAL_PRUNE=1 to delete them.`);
const manifest={schemaVersion:'2.0.0',contentVersion:[...new Set(catalog.map(t=>t.contentVersion))].join(' / '),uiSourceCommit,catalogSha256:sha(bytes),counts:{levels:catalog.length,introPages:catalog.reduce((n,t)=>n+t.intro.length,0),topics:catalog.reduce((n,t)=>n+t.topics.length,0),detailPages:catalog.reduce((n,t)=>n+t.topics.reduce((m,x)=>m+x.slides.length,0),0),totalPages:pages.length,motionPages:pages.filter(p=>p.media.kind==='motion').length,illustrationPages:pages.filter(p=>p.media.kind==='illustration').length,videoPlacements:pages.filter(p=>p.media.kind==='video').length,distinctVideos:new Set(pages.filter(p=>p.media.kind==='video').map(p=>p.media.src)).size,assets:assets.length},totalMediaBytes:assets.reduce((n,a)=>n+a.bytes,0),status:recordings.some(r=>r.status!=='verified')?'diagrams-ready-recordings-pending-n05':'media-ready',pendingRecordings:recordings.filter(r=>r.status!=='verified'),productionNotes:['All active media is local and offline.','UI source is frozen per asset: diagrams carry the commit they were generated from, recordings the commit they were recorded on. Recordings older than the current interface still show the interface of their own commit.','Media that no page refers to is not shipped; earlier versions remain in git history.','SVG has no autonomous animation. TutorialMedia owns motion, reduced-motion, hidden pause, replay and fallback.'],officialFactSources:officialSources,assets,retainedHistoricalAssets};
manifest.totalShippedMediaBytes=manifest.totalMediaBytes+retainedHistoricalAssets.reduce((n,a)=>n+a.bytes,0);
await writeFile(path,JSON.stringify(manifest,null,2)+'\n');
await writeFile(`${evidence}/media-summary.json`,JSON.stringify({counts:manifest.counts,status:manifest.status,retainedHistoricalAssets:retainedHistoricalAssets.length,totalMediaBytes:manifest.totalMediaBytes,pendingRecordings:manifest.pendingRecordings},null,2)+'\n');
console.log(JSON.stringify({counts:manifest.counts,status:manifest.status,retainedHistoricalAssets:retainedHistoricalAssets.length}));
