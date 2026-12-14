/** Test-only graphs. The reference uses the frozen 13-data / 7-control topology with real port names. */
import type { CanvasEdge } from '@agent-learning/contracts';
import { emptyCanvas, defaultConfig } from '../state';
import { arrangeCanvas } from '../layout';
export function referenceDocument() {
  const d=emptyCanvas();
  const kinds:Record<string,string>={user:'input.current',history:'input.history',system:'system.prompt',compose:'messages.build',definitions:'tools.define',memory:'history.loop',llm:'llm.call',branch:'branch.tools',tool:'tools.execute',append:'messages.appendToolResults',output:'output'};
  d.graph.nodes=Object.entries(kinds).map(([id,kind])=>({id,kind,version:'2.0.0',config:defaultConfig(kind)})); d.graph.entryNodeId='compose';
  const data=[['user','text','compose','currentInput'],['history','messages','compose','history'],['system','text','compose','system'],['compose','messages','memory','initial'],['definitions','tools','llm','tools'],['memory','messages','llm','messages'],['llm','toolRequests','branch','toolRequests'],['llm','toolRequests','tool','toolRequests'],['memory','messages','append','messages'],['llm','response','append','response'],['tool','results','append','results'],['append','messages','memory','update'],['llm','text','output','text']];
  const control=[['compose','next','memory','enter'],['memory','next','llm','enter'],['llm','next','branch','enter'],['branch','true','tool','enter'],['tool','next','append','enter'],['append','next','memory','repeat'],['branch','false','output','enter']];
  const edges=(items:string[][],kind:CanvasEdge['kind'])=>items.map((e,i)=>({id:`${kind}-${i}`,kind,from:{nodeId:e[0]!,port:e[1]!},to:{nodeId:e[2]!,port:e[3]!}}));
  d.graph.edges=[...edges(data,'data'),...edges(control,'control')];
  d.editorState.positions={user:{x:40,y:40},history:{x:40,y:340},system:{x:40,y:640},compose:{x:360,y:340},definitions:{x:680,y:40},memory:{x:680,y:640},llm:{x:1000,y:340},branch:{x:1320,y:40},tool:{x:1320,y:340},append:{x:1320,y:640},output:{x:1640,y:40}};
  d.editorState.viewport={x:25,y:20,zoom:0.65}; return d;
}
export function extendedDocument(count=30, edgeCount=60) {
  const d=emptyCanvas(); d.graph.nodes=Array.from({length:count},(_,i)=>({id:`memory-${i}`,kind:'history.loop',version:'2.0.0',config:{}}));
  d.graph.edges=Array.from({length:edgeCount},(_,i)=>({id:`relation-${i}`,kind:'data',from:{nodeId:`memory-${i%count}`,port:'messages'},to:{nodeId:`memory-${(i%count+1+Math.floor(i/count))%count}`,port:Math.floor(i/count)%2?'update':'initial'}}));
  d.editorState.positions=arrangeCanvas(d.graph,{}); return d;
}
