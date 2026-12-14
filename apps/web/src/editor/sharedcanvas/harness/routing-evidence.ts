import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { CanvasGraphSchema } from '@agent-learning/contracts';
import { canvasConnectionError } from '../../../../../../packages/capabilities/src';
import { extendedDocument, referenceDocument } from './interaction-fixtures';
import { routeCanvas, routeOverlapLength, segmentCrossesBox } from '../routing';
const directory=resolve('docs/work-products/canvas-visual-interaction-overhaul/n02');await mkdir(directory,{recursive:true});
const reports=[];
const staggered=extendedDocument(128,512);for(const [id,p] of Object.entries(staggered.editorState.positions))staggered.editorState.positions[id]={...p,x:p.x+(Math.floor((p.y-60)/316)%2)*160};
for(const [name,document] of [['reference-11-20',referenceDocument()],['extended-30-60',extendedDocument()],['maximum-128-512',extendedDocument(128,512)],['staggered-128-512',staggered]] as const){
  CanvasGraphSchema.parse(document.graph);const started=performance.now(),result=routeCanvas(document.graph,document.editorState),milliseconds=performance.now()-started;
  const crossings=[];
  for(const edge of document.graph.edges){assert.equal(canvasConnectionError(document.graph,edge),null);const route=result.edges.get(edge.id)!;for(let i=1;i<route.points.length;i++)for(const box of result.bounds)if(segmentCrossesBox(route.points[i-1]!,route.points[i]!,box))crossings.push({edge:edge.id,node:box.id,segment:i});}
  assert.equal(result.edges.size,document.graph.edges.length);assert(result.expansions<=32000);assert(milliseconds<5000);
  if(name==='reference-11-20'||name==='extended-30-60'){assert.equal(crossings.length,0);assert.equal([...result.edges.values()].filter(e=>e.degraded).length,0);}
  if(name==='staggered-128-512')assert(result.expansions>0);
  const inputIds=['data-0','data-1','data-2'];
  const parallel=name==='reference-11-20'?inputIds.flatMap((a,i)=>inputIds.slice(i+1).map(b=>({a,b,overlapLength:routeOverlapLength(result.edges.get(a)!.points,[result.edges.get(b)!.points])}))):[];
  for(const pair of parallel)assert.equal(pair.overlapLength,0);
  reports.push({name,nodes:document.graph.nodes.length,edges:document.graph.edges.length,data:document.graph.edges.filter(e=>e.kind==='data').length,control:document.graph.edges.filter(e=>e.kind==='control').length,milliseconds,expansions:result.expansions,degraded:[...result.edges.values()].filter(e=>e.degraded).length,crossings,independentInputOverlap:parallel,...(parallel.length?{inputRoutes:Object.fromEntries(inputIds.map(id=>[id,result.edges.get(id)!.points]))}:{})});
}
await writeFile(resolve(directory,'routing-report.json'),JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,budget:{localExpansions:3500,batchExpansions:32000,maxManualPoints:8,overlapCostHistory:80},reports,maximumGraphNote:'128/512 is a schema/type and bounded-computation stress graph; repeated input occupancy is intentional. 30/60 has unique target inputs and valid teaching port types.'},null,2));
console.log(JSON.stringify(reports.map(({name,nodes,edges,milliseconds,expansions,degraded,crossings,independentInputOverlap})=>({name,nodes,edges,milliseconds,expansions,degraded,crossings:crossings.length,independentInputOverlap})),null,2));
