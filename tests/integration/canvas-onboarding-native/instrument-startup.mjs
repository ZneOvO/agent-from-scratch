import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const bundle=resolve(process.argv[2]);assert(bundle.replaceAll('\\','/').startsWith('D:/CodexTaskData/canvas-teaching-content-refinement/g01/native-read-diagnostic-'));
const path=join(bundle,'app/dist/server/index.js');let source=await readFile(path,'utf8');try{await writeFile(path+'.uninstrumented',source,{flag:'wx'});}catch(error){if(error.code!=='EEXIST')throw error;assert.equal(await readFile(path+'.uninstrumented','utf8'),source);}
source=`import {appendFileSync as __gateAppend} from 'node:fs';
function __gateMark(phase){if(process.env.G01_STARTUP_LOG)__gateAppend(process.env.G01_STARTUP_LOG,JSON.stringify({at:new Date().toISOString(),pid:process.pid,phase})+'\\n');}
__gateMark('module-evaluated');setInterval(()=>__gateMark('alive-heartbeat'),5000).unref();
`+source;
for(const [needle,name]of[
 ['var desktop = managed ? await readDesktopBootstrap() : void 0;','bootstrap'],
 ['  await app2.register(cookie);','cookie-plugin'],
 ['  if (options.webRoot) await app2.register(fastifyStatic, { root: options.webRoot });','static-plugin'],
 ['  await app.listen({ host: "127.0.0.1", port });','http-listen'],
 ['  control2?.ready(url, serviceInstance);','private-ready-publish'],
]){assert(source.includes(needle),name);source=source.replace(needle,`__gateMark('${name}-begin');\n${needle}\n__gateMark('${name}-end');`);}
source=source.replace('var { app, serviceInstance } = await createProductionApplication(',"__gateMark('application-begin');\nvar { app, serviceInstance } = await createProductionApplication(");
source=source.replace('var control2 = desktop ?',"__gateMark('application-end');\nvar control2 = desktop ?");
source=source.replace('  if (canvasConfiguration) canvas =',"__gateMark('canvas-store-begin');\n  if (canvasConfiguration) canvas =");
source=source.replace('  function sessionOf(',"__gateMark('canvas-store-end');\n  function sessionOf(");
await writeFile(path,source);
