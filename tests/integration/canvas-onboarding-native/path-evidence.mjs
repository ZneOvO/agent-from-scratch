/* global document */
import {expect,assert} from './common.mjs';
/** Independently compare visible user wires to the Run's authoritative mapping
 * and concrete producer/consumer activations. No completed-node inference. */
export async function auditNativePaths(page,snapshot){
 const {run,evidence}=snapshot;assert(evidence);const map=run.sourceMap,proof=[];
 for(const edge of map.dataEdges){
  const consumers=evidence.activations.filter(a=>a.nodeId===edge.consumerNodeId);
  const consumed=consumers.flatMap(consumer=>{const source=consumer.sources[edge.consumerPort],producer=evidence.activations.find(a=>a.activationId===source?.producerActivationId);return source?.ref.kind==='output'&&source.ref.nodeId===edge.producerNodeId&&source.ref.port===edge.producerPort&&producer?.nodeId===edge.producerNodeId&&producer.outputs&&Object.hasOwn(producer.outputs,edge.producerPort)?[{consumer:consumer.activationId,producer:producer.activationId,source}]:[];});
  proof.push({id:edge.userEdgeId,role:'data',expected:consumed.length>0,consumed});
 }
 for(const edge of map.edges.filter(e=>e.role==='control'&&e.userEdgeId!==null)){
  const traversed=evidence.controlEdges.filter(e=>e.from===edge.runtimeFrom&&e.exit===edge.runtimeExit&&e.to===edge.runtimeTo&&evidence.activations.some(a=>a.activationId===e.fromActivationId&&a.nodeId===e.from&&a.exit===e.exit));
  proof.push({id:edge.userEdgeId,role:'control',expected:traversed.length>0,traversed});
 }
 const expected=[...new Set(proof.filter(p=>p.expected).map(p=>p.id))].sort();
 const visible=()=>page.evaluate(()=>[...document.querySelectorAll('.react-flow__edge')].map(e=>({id:e.dataset.id,passed:!!e.querySelector('.canvas-wire-passed')})));
 await expect.poll(async()=>(await visible()).filter(e=>e.passed).map(e=>e.id).sort()).toEqual(expected);
 return{runId:run.runId,sourceMap:map,proof,expected,visible:await visible()};
}
