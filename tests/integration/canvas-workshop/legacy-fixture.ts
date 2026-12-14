import 'fake-indexeddb/auto';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import type { CanvasLearningDraft } from '../../../apps/web/src/workspace/canvas-store';
import type { CanvasDocument } from '../../../apps/web/src/editor/sharedcanvas/state';
import { officialConnection } from '../../../apps/web/src/credentials/connection-controller';

const STORE_BLOB='164dde61f09627f191addf3f3919b7814da85063', SCHEMA_BLOB='f65d8ff33e28376dc71deb19555b78b43d838ac2';
const gitBlob = (value:Buffer) => createHash('sha1').update(`blob ${value.length}\0`).update(value).digest('hex');
/** Execute the pinned pre-overhaul store, never a user's existing database/profile.
 * The only import adaptation avoids loading the UI barrel in Node; parseCanvasDocument
 * and emptyCanvas are the same pure exports. Store methods themselves are unchanged. */
export async function legacyDraftFixture(workspaceId:string, documents:Record<string,CanvasDocument>) {
  const source=execFileSync('git',['show',STORE_BLOB],{cwd:process.cwd()}), schema=execFileSync('git',['show',SCHEMA_BLOB],{cwd:process.cwd()});
  if(gitBlob(source)!==STORE_BLOB || gitBlob(schema)!==SCHEMA_BLOB) throw Error('Baseline blob mismatch');
  const bundled=await build({stdin:{contents:source.toString('utf8').replace("'../editor/sharedcanvas'","'../editor/sharedcanvas/state'"),resolveDir:resolve('apps/web/src/workspace'),loader:'ts'},bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent'});
  const legacy = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0]!.text).toString('base64')}`) as typeof import('../../../apps/web/src/workspace/canvas-store');
  const store=new legacy.CanvasWorkspaceStore(), drafts:Record<string,CanvasLearningDraft>={};
  for(const [level,document] of Object.entries(documents)) {
    const draft=legacy.newCanvasLearningDraft(officialConnection(),'pre-upgrade teaching input',document);
    draft.round=level==='build-loop'?3:level==='compose-messages'?4:1;
    draft.caseId=({'connect-model':'connect-steps','compose-messages':'compose-transfer','call-tools':'tool-floatingpoint','build-loop':'loop-three-pages'} as Record<string,string>)[level]!;
    const definitions=draft.graph.nodes.find(n=>n.kind==='tools.define')?.config.tools;
    if(Array.isArray(definitions) && definitions.length) draft.tool={description:'读取用户指定网页并返回正文与来源',parameterType:'string',required:true,parameterDescription:'完整 HTTPS 网页地址',confirmed:true};
    await store.save(workspaceId,level,draft); await store.flush();
    drafts[level]=(await store.load(workspaceId,level))!;
  }
  return {storeBlob:STORE_BLOB,schemaBlob:SCHEMA_BLOB,origin:'test' as const,workspaceId,drafts};
}
