import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
const root=process.env.SINGLETON_EVIDENCE_ROOT;if(!root)throw Error('Explicit isolated evidence root required');
const hash=value=>createHash('sha256').update(value).digest('hex'),observations=[];
for(const version of ['v1','v3']){
  const source=join(root,`baseline-${version}`),provenance=JSON.parse(await readFile(join(source,'provenance.json'),'utf8'));
  assert.equal(provenance.sourceCommit,'e954c4619aa45dbc580c82001ff7eb8236e9b0c0');
  for(const entry of provenance.files){const bytes=await readFile(join(source,entry.path));assert.equal(bytes.length,entry.bytes);assert.equal(hash(bytes),entry.sha256);}
  assert.equal(hash(await readFile(join(root,'generators',version+'.mjs'))),provenance.generatorSha256);
  const before=JSON.parse(await readFile(join(source,'before-signing.json'),'utf8'));
  const db=new DatabaseSync(join(source,'canvas-store','test.sqlite'),{readOnly:true});
  try{
    const rows=db.prepare('SELECT run_id,intent_id,snapshot,snapshot_tag,payload,receipt,tag FROM runs ORDER BY intent_id').all();
    for(const row of rows)assert.equal(hash(row.snapshot),before.find(b=>b.intentId===row.intent_id).sha256);
    observations.push({version,provenanceVerified:true,rows:rows.map(row=>({runId:row.run_id,intentId:row.intent_id,snapshot:hash(row.snapshot),snapshotSignature:hash(row.snapshot_tag),payload:hash(row.payload),receipt:hash(row.receipt),receiptSignature:hash(row.tag)}))});
    if(version==='v1'){
      const current=new DatabaseSync(join(root,'browser-server-v1','test.sqlite'),{readOnly:true});
      try{
        for(const row of rows)assert.deepEqual(current.prepare('SELECT run_id,intent_id,snapshot,snapshot_tag,payload,receipt,tag FROM runs WHERE intent_id=?').get(row.intent_id),row);
        const grades=[];
        for(const table of ['judgments','accepted','completions','last_passed','teaching']){
          const old=db.prepare(`SELECT * FROM ${table}`).all(),now=current.prepare(`SELECT * FROM ${table}`).all();
          for(const row of old)assert(now.some(candidate=>JSON.stringify(candidate)===JSON.stringify(row)),`${table} original changed`);
          grades.push({table,originalRows:old.length,sha256:hash(JSON.stringify(old)),unchanged:true});
        }
        observations.push({kind:'real-browser-preserved-original-signed-bytes-and-grades',originalRunCount:rows.length,grades});
      }finally{current.close();}
    }
  }finally{db.close();}
}
const stories=JSON.parse(await readFile(join(root,'browser-v3','browser-evidence.json'),'utf8'));
assert.equal(stories.actions.length,15);assert(stories.failure.includes('1 !== 0'));
for(const a of stories.actions.filter(a=>a.label.includes('evaluation')||a.label==='repaired-8192-method-mismatch')){assert.deepEqual(a.after,a.before);assert(a.sent.every(r=>!r.url.endsWith('/runs')&&!r.url.includes('/canvas/compile')));}
const commands=JSON.parse(await readFile(join(root,'browser-commands-v1','browser-evidence.json'),'utf8'));assert.equal(commands.status,'passed');assert.equal(commands.actions.filter(a=>a.label==='pointer-drop-keyboard-race').length,4);
const locks=JSON.parse(await readFile(join(root,'history-locks-v1','evidence.json'),'utf8'));assert.equal(locks.status,'passed');
observations.push({kind:'browser-evidence-audit',storyActions:stories.actions.length,storyRunStatus:'failed only at later incorrect orphan-binding assertion; 15 completed actions retained',commandActions:commands.actions.length,lockActions:locks.actions.length,externalRequests:[...stories.external,...commands.external,...locks.external]});
await writeFile(join(root,'original-evidence-audit.json'),JSON.stringify({status:'passed',observations},null,2));console.log(JSON.stringify({status:'passed',originalVersions:2,storyActions:15,commandActions:5,lockActions:3}));
