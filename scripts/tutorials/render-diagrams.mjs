/* global Image */
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComponentGraphic } from '../../apps/web/src/editor/sharedcanvas/ComponentGraphic.tsx';
import { nodeGeometry } from '../../apps/web/src/editor/sharedcanvas/geometry.ts';
import { componentAppearance, portNames } from '../../apps/web/src/editor/sharedcanvas/visual-model.ts';
import { evidenceDirectory } from './evidence.mjs';
import { levels, uiSourceCommit, provenance, officialSources } from './content-data.mjs';

// One version directory holds every current diagram; bump it when the interface they depict changes.
const version='v4',out=`apps/web/public/tutorials/diagrams/${version}`,evidence=evidenceDirectory;
await mkdir(out,{recursive:true});await mkdir(evidence,{recursive:true});
const recordings=JSON.parse(await readFile('scripts/tutorials/recordings.json','utf8')).recordings;
const sessionCaptures=JSON.parse(await readFile(`scripts/tutorials/source-captures/${version}/manifest.json`,'utf8'));
if(sessionCaptures.uiSourceCommit!==uiSourceCommit)throw Error('Session renderer capture is from another source.');
const sessionImages=new Map(await Promise.all(sessionCaptures.results.map(async r=>{const bytes=await readFile(r.file);if(createHash('sha256').update(bytes).digest('hex')!==r.sha256)throw Error('Session capture hash mismatch: '+r.kind);return[r.kind,{...r,data:bytes.toString('base64')}];})));
// Colours come from the product's design tokens, so the diagrams follow the interface.
// An SVG shown through <img> cannot see the page's custom properties: every var() is resolved here.
const tokens=Object.fromEntries([...(await readFile('apps/web/src/styles/tokens.css','utf8')).matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
const token=name=>{const value=tokens[name];if(!value)throw Error('Unknown design token: '+name);return value;};
const resolveTokens=css=>css.replace(/var\((--[a-z0-9-]+)\)/g,(all,name)=>name==='--component-accent'?all:token(name));
// Whole rules, not lines: the card rules span several lines.
const cardCss=resolveTokens([...(await readFile('apps/web/src/editor/sharedcanvas/canvas.css','utf8')).matchAll(/^\.(?:component-assembly|component-heading|component-icon-tile|component-caption|component-status|assembly-)[^{]*\{[^}]*\}/gm)].map(m=>m[0].replace(/\s+/g,' ')).join('\n'));
if(!/\.component-assembly \{[^}]*border:/.test(cardCss))throw Error('Card styles were not found in canvas.css.');
const C={ink:token('--ink'),muted:token('--ink-muted'),paper:token('--bg-surface'),board:token('--bg-subtle'),data:token('--tone-data'),result:token('--tone-result'),tool:token('--tone-tool'),control:token('--tone-control'),line:token('--line'),primary:token('--accent'),primarySoft:token('--accent-soft'),dataSoft:token('--tone-data-soft'),strong:token('--line-strong'),danger:token('--danger-ink')};
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function wrap(s,max){const lines=[];let line='',used=0;for(const token of String(s).match(/[A-Za-z0-9_.-]+|\s+|[^A-Za-z0-9_.\s-]/gu)??[]){const n=[...token].reduce((a,c)=>a+(c.codePointAt(0)<128?.53:1),0);if(used+n>max&&line.trim()&&!/^[，。！？；：、）】》]/.test(token)){lines.push(line.trim());line='';used=0;}line+=token;used+=n;}if(line.trim())lines.push(line.trim());return lines;}
const text=(s,x,y,size=21,color=C.ink,max=25,anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${wrap(s,max).map((line,i)=>`<tspan x="${x}" dy="${i?size*1.4:0}">${esc(line)}</tspan>`).join('')}</text>`;
const wire=(x1,y1,x2,y2,color=C.muted)=>`<path d="M${x1} ${y1}H${(x1+x2)/2}V${y2}H${x2}" fill="none" stroke="${color}" stroke-width="1.6"/><path d="M${x2-8} ${y2-3}L${x2} ${y2}L${x2-8} ${y2+3}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>`;
function portList(specs){return specs.map(spec=>{const [name,type]=spec.slice(1).split(':');return{name,type,direction:spec[0]==='<'?'input':'output',required:false};});}
function productNode(kind,specs,x,y,scale=1){
 const ports=portList(specs),g=nodeGeometry(ports),color=C[componentAppearance(kind).tone];
 const markup=renderToStaticMarkup(createElement(ComponentGraphic,{kind,geometry:g})).replaceAll('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
 // Embed the actual fixed-envelope component markup and its production styles.
 // Ports remain SVG vectors at the same nodeGeometry anchors; no old silhouette parser.
 return `<g transform="translate(${x} ${y}) scale(${scale})" data-component-kind="${kind}" color="${color}"><foreignObject x="-1" y="-1" width="${g.width+14}" height="${g.height+14}"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${g.width}px;height:${g.height}px;left:1px;top:1px;--component-accent:${color};font-family:Segoe UI,Microsoft YaHei,sans-serif">${markup}</div></foreignObject>${g.ports.map(p=>{const tone=p.type==='control'?C.control:C.data;return`${p.type==='control'?`<rect x="${p.x-5}" y="${p.y-5}" width="10" height="10" rx="1"`:`<circle cx="${p.x}" cy="${p.y}" r="5"`} fill="${C.paper}" stroke="${tone}" stroke-width="1.6"/>${text(portNames[p.name]??p.name,p.direction==='input'?14:g.width-14,p.y+6,17,C.ink,18,p.direction==='input'?'start':'end')}`;}).join('')}</g>`;
}
/** A product node placed in a scene. Wires ask it where a port is, so they follow the real geometry. */
function place(kind,specs,x,y,k){
 const g=nodeGeometry(portList(specs));
 return{markup:productNode(kind,specs,x,y,k),x,y,w:g.width*k,h:g.height*k,port(name,direction){const p=g.ports.find(p=>p.name===name&&(!direction||p.direction===direction));if(!p)throw Error(`No ${direction??''} port ${name} on ${kind}`);return{x:x+p.x*k,y:y+p.y*k};}};
}
const NODE_WIDTH=nodeGeometry([]).width;
const head=(x,y,color)=>`<path d="M${x-8} ${y-3}L${x} ${y}L${x-8} ${y+3}" fill="none" stroke="${color}" stroke-width="1.6"/>`;
function sessionNode(s,x,y){
 const capture=sessionImages.get(s.component);
 if(!capture)throw Error('Missing actual Session renderer capture: '+s.component);
 // The card keeps its proportions and never runs past the 520px canvas; a tall card is drawn narrower, centred in its column.
 const column=338,room=520-y-12,ratio=capture.geometry.height/capture.geometry.width,width=Math.min(column,room/ratio),height=width*ratio;
 x+=(column-width)/2;
 return `<image x="${x}" y="${y}" width="${width}" height="${height}" href="data:image/png;base64,${capture.data}" data-source-component="${s.component}"/>`;
}
function panel(label,x,y,w,h,active=false,index){const [heading,...rest]=label.split('|');return`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${active?C.primarySoft:C.paper}" stroke="${active?C.primary:C.line}" stroke-width="${active?2.4:1.5}"/>${index===undefined?'':text(String(index+1).padStart(2,'0'),x+20,y+31,14,C.tool)}${text(heading,x+20,y+(index===undefined?35:60),22,C.ink,(w-40)/22)}${text(rest.join('｜'),x+20,y+(index===undefined?77:105),20,C.muted,(w-40)/20)}`;}
function componentScene(s){
 if(s.component.startsWith('session.'))return sessionNode(s,24,54)+s.labels.map((l,i)=>panel(l,382,78+i*210,274,186)).join('');
 // The card takes the column left of the explanation panels, as large as that column and the canvas allow.
 const g=nodeGeometry(portList(s.ports)),scale=Math.min(1.42,330/g.height,300/g.width),x=40+(310-g.width*scale)/2,y=75+(330-g.height*scale)/2;
 return productNode(s.component,s.ports,x,y,scale)+s.labels.map((l,i)=>panel(l,365,80+i*(356/s.labels.length),290,330/s.labels.length-8)).join('')+(s.ports.some(port=>port.endsWith(':control'))?text('圆的端口传数据，方的端口决定执行顺序',40,464,18,C.muted,32):'');
}
function taskScene(s,step){return s.labels.map((l,i)=>panel(l,35,36+i*151,610,132,step===i,i)).join('');}
function flowScene(s,step){
 if(s.id==='l1-intro-idea'||s.id==='l1-canvas-ports'){
  // Three nodes 245 wide with 65 between them, whatever the product's node width is.
  const k=245/NODE_WIDTH,nodes=[place('input.current',['>text:text'],46,108,k),place('llm.call',['<text:text','>text:text'],356,108,k),place('output',['<text:text'],666,108,k)];
  return nodes.map(n=>n.markup).join('')+[0,1].map(i=>{const a=nodes[i].port('text','output'),b=nodes[i+1].port('text','input');return wire(a.x+7,a.y,b.x-7,b.y,C.data)+text('文本',(a.x+b.x)/2,a.y-14,18,C.data,8,'middle');}).join('');
 }
 const n=s.labels.length,w=Math.min(286,(880-(n-1)*26)/n);return s.labels.map((l,i)=>panel(l,40+i*(w+26),88,w,238,step%n===i,i)).join('')+(s.template==='compare'?'':s.labels.slice(1).map((_,i)=>wire(40+(i+1)*w+i*26+2,355,40+(i+1)*(w+26)-3,355)).join(''));
}
function historyScene(s,step){return s.labels.map((l,i)=>panel(l,56+i*22,40+i*115,800-i*44,100,step%s.labels.length===i)).join('');}
function sessionsScene(s,step,split){if(s.id==='l5-queue-boundary')return flowScene(s,step);const labels=s.labels.slice(0,2);return labels.map((l,i)=>`<path d="M${split?35:50+i*455} ${split?40+i*220:66}v-14h110l22 14h${split?478:260}v${split?182:275}h-${split?610:392}z" fill="${C.paper}" stroke="${step%2===i?C.primary:C.line}" stroke-width="2"/>${text(l.split('|')[0],(split?35:50+i*455)+24,(split?40+i*220:66)+44,26,C.primary,22)}${text(l.split('|')[1]??'独立历史与输入',(split?35:50+i*455)+24,(split?40+i*220:66)+88,22,C.ink,split?24:14)}${text(s.id==='l5-intro-sessions'||s.id==='l5-create-ab'?'第一轮只准备输入 · 不运行':s.id==='l5-session-run'?(i?'切换只改变查看对象':'活动 Run 仍属于 A'):s.id.includes('deliver')||s.id.includes('task')?'exercise → self-test':'本会话输入 → Run → 保存历史',(split?35:50+i*455)+24,(split?40+i*220:66)+150,19,C.muted,split?27:18)}`).join('');}
function formScene(s,step){return `<rect x="30" y="30" width="900" height="345" rx="18" fill="${C.paper}" stroke="${C.line}"/>${text('按顺序填写',55,66,22,C.primary,40)}${s.labels.map((l,i)=>{const [a,b]=l.split('|');return`${text(a,55,123+i*96,20,C.muted,36)}<rect x="390" y="${91+i*96}" width="510" height="65" rx="9" fill="${step===i?C.primarySoft:C.board}" stroke="${C.line}"/>${text(b??'',407,128+i*96,21,C.ink,22)}`;}).join('')}`;}
function jsonScene(s,step){let rows=s.id.startsWith('l4')?['{ "cards": [','  { "topic": "题面主题",','    "title": "标题",','    "sourceUrl": "本次来源",','    "notes": "页面要点",','    "answers": { … } }','  ] }']:s.id.startsWith('l5')?['{ "kind": "exercise",','  "knowledgePoints": [6 项],','  "questions": [4 个对象],','  "answers": [4 个对象]','}','self-test 沿用原题目身份']:['{ "goal": "学习目标",','  "sessionsPerWeek": 3,','  "minutesPerSession": 30,','  "activities": [','    "活动一", "活动二", "活动三"','  ]','}'];return`<rect x="32" y="25" width="540" height="360" rx="16" fill="${C.paper}" stroke="${C.line}"/>${rows.map((r,i)=>text(r,55,68+i*44,22,i===step+1?C.primary:C.ink,39)).join('')}${s.labels.map((l,i)=>panel(l,606,25+i*125,320,112,i===step)).join('')}`;}
function loopScene(s,step){
 const specs=[['history.loop',['<initial:messages','<update:messages','<enter:control','<repeat:control','>messages:messages','>next:control']],['llm.call',['<messages:messages','>response:response','>toolRequests:toolRequests']],['messages.appendToolResults',['<messages:messages','<response:response','<results:toolResults','<enter:control','>messages:messages','>next:control']]];
 // Three nodes 216 wide in columns 320 apart. Every wire starts and ends on a real port; the two
 // loop-backs run under the nodes at fixed heights, above the captions.
 const k=Math.min(216/NODE_WIDTH,240/Math.max(...specs.map(([,ports])=>nodeGeometry(portList(ports)).height))),nodes=specs.map(([kind,ports],i)=>place(kind,ports,50+i*320,70,k)),[a,b,c]=nodes;
 const aInit=a.port('initial'),aMsg=a.port('messages','output'),aUpdate=a.port('update'),aRepeat=a.port('repeat'),bMsg=b.port('messages','input'),bResponse=b.port('response','output'),cMsg=c.port('messages','input'),cResponse=c.port('response','input'),cOut=c.port('messages','output'),cNext=c.port('next','output');
 const line=(d,color)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="1.6"/>`;
 return nodes.map((n,i)=>`${step===i?`<rect x="${n.x-8}" y="${n.y-8}" width="${n.w+16}" height="${n.h+16}" rx="18" fill="${C.primarySoft}"/>`:''}${n.markup}`).join('')
  +text('最初的消息 → 初始历史',52,32,20,C.data,30)+wire(aInit.x-32,aInit.y,aInit.x-7,aInit.y,C.data)
  +wire(aMsg.x+7,aMsg.y,bMsg.x-7,bMsg.y,C.data)
  +line(`M${aMsg.x+7} ${aMsg.y}H${aMsg.x+31}V46H${cMsg.x-25}V${cMsg.y}H${cMsg.x-7}`,C.data)+head(cMsg.x-7,cMsg.y,C.data)+`<circle cx="${aMsg.x+7}" cy="${aMsg.y}" r="2.5" fill="${C.data}"/>`
  +text('同一份消息列表也交给历史回传',340,32,18,C.data,40)
  +wire(bResponse.x+7,bResponse.y,cResponse.x-7,cResponse.y,C.data)
  +line(`M${cOut.x+6} ${cOut.y}H${cOut.x+29}V353H25V${aUpdate.y}H${aUpdate.x-7}`,C.data)+head(aUpdate.x-7,aUpdate.y,C.data)
  +line(`M${cNext.x+6} ${cNext.y}H${cNext.x+39}V399H15V${aRepeat.y}H${aRepeat.x-7}`,C.control)+head(aRepeat.x-7,aRepeat.y,C.control)
  +text('更新历史：带回工具结果后的消息',80,345,19,C.data,36)+text('再次执行：绕回来，再问一次模型',80,391,19,C.control,38)+text('图里只画了消息怎么转圈；判断和 Tool Use 照常按接线执行。',48,435,18,C.muted,50);
}
function layerScene(step){
 const data=step!==1,control=step!==0;
 // Two nodes 314 wide; the wires join the ports they name.
 const k=314/NODE_WIDTH,a=place('llm.call',['<messages:messages','<enter:control','>toolRequests:toolRequests','>next:control'],60,60,k),b=place('tools.execute',['<toolRequests:toolRequests','<enter:control','>results:toolResults','>next:control'],590,60,k);
 const requests=a.port('toolRequests','output'),received=b.port('toolRequests','input'),next=a.port('next','output'),enter=b.port('enter','input'),middle=(requests.x+received.x)/2;
 return a.markup+b.markup+
 (data?wire(requests.x+7,requests.y,received.x-7,received.y,C.data)+text('工具请求',middle,requests.y-17,20,C.data,20,'middle'):'')+(control?wire(next.x+7,next.y,enter.x-7,enter.y,C.control)+text('继续 → 进入',middle,next.y+28,20,C.control,20,'middle'):'')+
 text(data&&control?'全部：内容和顺序一起看':data?'数据线：圆的端口把工具请求交过去':'执行线：方的端口决定下一个运行谁',60,375,25,C.ink,36)+text('切换视图只改变显示，接线不会变。',60,419,21,C.muted,42);
}
function exitScene(step){
 // The branch node 314 wide on the left; the two destinations 216 wide, stacked on the right.
 const branch=place('branch.tools',['<toolRequests:toolRequests','<enter:control','>true:control','>false:control'],80,65,314/NODE_WIDTH),tools=place('tools.execute',['<toolRequests:toolRequests','<enter:control','>results:toolResults','>next:control'],650,35,216/NODE_WIDTH),output=place('output',['<text:text','<enter:control'],650,235,216/NODE_WIDTH);
 const yes=branch.port('true'),no=branch.port('false'),toTools=tools.port('enter'),toOutput=output.port('enter');
 return branch.markup+tools.markup+output.markup+
 wire(yes.x+7,yes.y,toTools.x-7,toTools.y,C.control)+wire(no.x+7,no.y,toOutput.x-7,toOutput.y,C.control)+text('有请求',yes.x+22,Math.min(yes.y,toTools.y)-18,21,step===0?C.tool:C.control,15)+text('无请求',(no.x+toOutput.x)/2-12,(no.y+toOutput.y)/2+24,21,step===1?C.result:C.control,15,'end')+text('有请求：执行工具、交回结果，继续循环；无请求：结束这次运行。',60,30,20,C.muted,45)+text('无请求时轮到输出；输出的文字仍沿数据线来自 LLM Call。',65,429,21,C.muted,43);
}
function answerScene(step){return panel('questions[ ]|每题：id / prompt / options',35,35,400,155,step===0)+panel('answers[ ]|每项：questionId / optionKey',525,35,400,155,step===1)+wire(442,138,518,138)+text('同一题号',480,116,19,C.data,15,'middle')+panel('options[ ]|A / B / C / D：各有可见 text',35,225,400,155,step===1)+panel('每个答案还有|explanation / commonMistake / sourceUrls',525,225,400,155,step===2);}
function publicQuestionsScene(step){const code=['if x > 0:','    print("正数")','elif x == 0:','    print("零")','else:','    print("负数")'];return panel('A 算术公开题|floor-division：19 // 4',35,30,410,145,step===0)+panel('另一道算术题|remainder：19 % 4',35,195,410,145,step===0)+`<rect x="485" y="30" width="440" height="350" rx="16" fill="${C.paper}" stroke="${step===1?C.primary:C.line}"/>`+text('B：x = 0 与 x = -2，保留完整代码',505,65,19,C.ink,24)+code.map((line,i)=>text(line.trim(),515+(line.startsWith('    ')?32:0),110+i*43,24,C.ink,28)).join('')+text('公开题题干原样保留；实际选项值决定答案。',35,424,22,C.muted,40);}
// Parts of one model request, coloured like the product's "上下文" view (apps/web/src/context/context.css).
const PARTS={'系统提示':token('--ink-disabled'),'工具定义':token('--tone-result'),'用户消息':token('--tone-data'),'模型回答':token('--tone-control'),'工具结果':token('--tone-tool')};
const partColor=name=>{const color=PARTS[name];if(!color)throw Error('Unknown context part: '+name);return color;};
const widthOf=(s,size)=>[...s].reduce((sum,c)=>sum+(c.codePointAt(0)<128?.56:1),0)*size;
const card=(x,y,w,h)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${C.paper}" stroke="${C.line}"/>`;
// The diagrams show no amounts: a grey block stands where the page shows a number.
const amount=(x,y,w)=>`<rect x="${x}" y="${y-16}" width="${w}" height="18" rx="5" fill="${C.strong}"/>`;
/** One stacked bar. `lit` names the parts that stay at full strength; leave it out to light them all. */
function stackedBar(segments,x,y,h,unit,lit){
 let at=x;return segments.map(([part,share])=>{const w=share*unit,rect=`<rect x="${at}" y="${y}" width="${Math.max(2,w-2)}" height="${h}" rx="3" fill="${partColor(part)}" opacity="${!lit||lit.includes(part)?1:.28}"/>`;at+=w;return rect;}).join('');
}
/** "系统提示|说明" labels as one request: the bar on top, one row per part below. Bar lengths are only a sketch.
 * `focus` says, per step, what is lit: 'bar', 'list' or a part. `open` unfolds the text under the part in focus. */
function contextScene(s,step,w,h){
 const rows=s.labels.map(l=>l.split('|')),focus=step<0?undefined:s.focus?.[step],x=36,inner=w-2*x-48,left=x+24;
 const lit=rows.some(([name])=>name===focus)?[focus]:undefined,opened=lit&&s.open,rowHeight=Math.min(84,(h-214-(s.open?52:0))/rows.length);
 let y=178;
 const list=rows.map(([name,detail],i)=>{
  const top=y,active=name===focus;y+=rowHeight+(active&&opened?52:0);
  return (active?`<rect x="${left-10}" y="${top+3}" width="${inner+20}" height="${y-top-6}" rx="10" fill="${C.primarySoft}"/>`:i?`<path d="M${left} ${top}H${left+inner}" stroke="${C.line}"/>`:'')
   +`<rect x="${left}" y="${top+rowHeight/2-9}" width="18" height="18" rx="5" fill="${partColor(name)}"/>`+text(name,left+30,top+rowHeight/2+8,22,C.ink,8)+text(detail,left+150,top+rowHeight/2+7,20,C.muted,40)
   +(s.numbers?text('约',left+inner-158,top+rowHeight/2+7,19,C.muted,4)+amount(left+inner-134,top+rowHeight/2+7,60)+amount(left+inner-62,top+rowHeight/2+7,38)+text('%',left+inner,top+rowHeight/2+7,19,C.muted,4,'end'):'')
   +(active&&opened?text(s.open,left+30,top+rowHeight+24,20,C.ink,42):'');
 }).join('');
 const total=s.shares.reduce((a,b)=>a+b,0),outline=(top,height)=>`<rect x="${left-10}" y="${top}" width="${inner+20}" height="${height}" rx="10" fill="none" stroke="${C.primary}" stroke-width="2.4"/>`;
 const pill=(label,px)=>`<rect x="${px}" y="44" width="86" height="34" rx="8" fill="${C.paper}" stroke="${C.line}"/>`+text(label,px+43,67,18,C.ink,8,'middle');
 return card(x,24,w-2*x,h-48)+text('上下文',left,70,25,C.ink,10)+(s.position?text(s.position,left+96,68,19,C.muted,24)+pill('上一次',left+inner-180)+pill('下一次',left+inner-86):text('长短只是示意',left+inner,68,17,C.muted,12,'end'))
  +stackedBar(rows.map(([name],i)=>[name,s.shares[i]]),left,104,42,inner/total,lit)+list+(focus==='bar'?outline(94,62):focus==='list'?outline(172,y-166):'');
}
/** Several requests under each other on one scale, "第 1 次调用|说明" per row. `bars[i].segments` lists the parts in the order
 * they are sent; `again` is the range of them that is sent once more (`againLabel` says what it is), what follows is new. `limit` draws the most a model can take in. */
function contextRowsScene(s,step,w,h){
 const left=40,room=w-2*left,size=bar=>bar.segments.reduce((sum,[,share])=>sum+share,0),unit=room/Math.max(...s.bars.map(size)),from=s.limit?52:22,rowHeight=Math.min(136,(h-from-50)/s.bars.length),top=from+(h-from-50-rowHeight*s.bars.length)/2;
 const names=Object.keys(PARTS).filter(name=>s.bars.some(bar=>bar.segments.some(([part])=>part===name)));
 const rows=s.bars.map((bar,i)=>{
  const [title,detail]=s.labels[i].split('|'),y=top+i*rowHeight,active=step%s.bars.length===i,barTop=y+40,edge=count=>left+size({segments:bar.segments.slice(0,count)})*unit;
  const span=(a,b,label,color)=>`<path d="M${a+1} ${barTop+40}v6H${b-3}v-6" fill="none" stroke="${color}" stroke-width="1.6"/>`+text(label,(a+b)/2,barTop+66,17,color,30,'middle');
  return (active?`<rect x="${left-18}" y="${y}" width="${room+36}" height="${rowHeight-6}" rx="14" fill="${C.primarySoft}"/>`:'')
   +text(title,left,y+29,22,C.ink,14)+text(detail,left+widthOf(title,22)+18,y+28,19,C.muted,40)+stackedBar(bar.segments,left,barTop,34,unit)
   +(bar.again?span(edge(bar.again[0]),edge(bar.again[1]),s.againLabel,C.muted)+span(edge(bar.again[1]),edge(),'新加的',C.primary):'');
 }).join('');
 let x=left;const legend=names.map(name=>{const mark=`<rect x="${x}" y="${h-35}" width="16" height="16" rx="4" fill="${partColor(name)}"/>`+text(name,x+23,h-20,18,C.muted,8);x+=118;return mark;}).join('');
 const limitX=left+(s.limit??0)*unit;
 return rows+legend+text('按发送先后画，长短只是示意',w-left,h-20,17,C.muted,20,'end')+(s.limit?`<path d="M${limitX} 38V${h-54}" stroke="${C.paper}" stroke-width="7"/><path d="M${limitX} 38V${h-54}" stroke="${C.danger}" stroke-width="2" stroke-dasharray="7 5"/>`+text('模型一次能收下的上限',limitX,27,19,C.danger,16,'middle'):'');
}
/** "用量" as the result panel shows it under the answer. */
function usageLine(x,y,step){
 const item=(label,px,active)=>(active?`<rect x="${px-10}" y="${y-27}" width="176" height="40" rx="9" fill="${C.primarySoft}"/>`:'')+text(label,px,y,21,active?C.primary:C.ink,4)+amount(px+50,y,48)+text('token',px+106,y,21,active?C.primary:C.ink,8);
 return item('输入',x,step===0)+text('·',x+178,y,21,C.muted,2,'middle')+item('输出',x+202,step===1);
}
/** Text cut into tokens. "|" in `input` and `output` marks the cuts, which only show the idea: every model cuts in its own way. */
function tokensScene(s,step,w){
 const block=(title,detail,cuts,y,height,active)=>{
  let x=60,line=0;const chips=cuts.split('|').map((piece,i)=>{const width=widthOf(piece,22)+16;if(x+width>w-56){x=60;line++;}const chip=`<rect x="${x}" y="${y+52+line*46}" width="${width}" height="36" rx="7" fill="${i%2?C.dataSoft:C.paper}" stroke="${C.strong}"/>`+text(piece,x+width/2,y+77+line*46,22,C.ink,20,'middle');x+=width+5;return chip;}).join('');
  return `<rect x="36" y="${y}" width="${w-72}" height="${height}" rx="16" fill="${active?C.primarySoft:C.paper}" stroke="${active?C.primary:C.line}" stroke-width="${active?2.4:1.5}"/>`+text(title,60,y+34,22,C.ink,6)+text(detail,118,y+33,19,C.muted,24)+chips;
 };
 return block('输入','发给模型的问题',s.input,40,112,step===0)+block('输出','模型写出的回答',s.output,176,158,step===1)
  +`<rect x="36" y="358" width="${w-72}" height="68" rx="16" fill="${C.paper}" stroke="${step===2?C.primary:C.line}" stroke-width="${step===2?2.4:1.5}"/>`+text('回答下面',60,399,19,C.muted,6)+usageLine(170,399,-1)
  +text('一小块就是 1 个 token。切法只是示意，每个模型切得不一样。',36,470,18,C.muted,40);
}
/** The result panel after a run, with what the two amounts count. */
function usageScene(s,step){
 const [question,answer]=s.sample,notes=s.labels.map((l,i)=>panel(l,620,[36,236][i],304,172,step===i+1)).join('');
 return card(36,36,552,372)+text('运行结果',60,76,23,C.ink,8)+text('问题',60,118,18,C.muted,4)+text(question,60,148,21,C.ink,24)
  +(step===0?`<rect x="48" y="168" width="528" height="150" rx="10" fill="${C.primarySoft}"/>`:'')+text('回答',60,198,18,C.muted,4)+text(answer,60,230,21,C.ink,23)
  +`<path d="M60 334H564" stroke="${C.line}"/>`+usageLine(66,374,step-1)+notes;
}
function svg(s,step=-1){const split=s.layout==='split',component=s.template==='component',w=split?680:960,h=split?520:450;
 const scene=component?componentScene(s):s.template==='context'?contextScene(s,step,w,h):s.template==='contextRows'?contextRowsScene(s,step,w,h):s.template==='tokens'?tokensScene(s,step,w):s.template==='usage'?usageScene(s,step):s.template==='answers'?answerScene(step):s.template==='publicQuestions'?publicQuestionsScene(step):s.id==='l4-layers'||s.id==='l4-two-kinds'?layerScene(step):s.id==='l4-exit'?exitScene(step):split&&s.template==='tasks'?taskScene(s,step):s.template==='sessions'?sessionsScene(s,step,split):s.template==='history'||s.template==='roles'?historyScene(s,step):s.template==='form'?formScene(s,step):s.template==='json'?jsonScene(s,step):s.template==='loop'?loopScene(s,step):flowScene(s,step);
 return`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${C.board}"/><style>.component-detail-stroke,.component-stand,.component-port-divider{fill:none}.component-port-divider{stroke:${C.line}}${scene.includes('foreignObject')?cardCss:''}</style><g font-family="Segoe UI,Microsoft YaHei,sans-serif">${scene}</g></svg>`;
}
const diagramSources=new Map();
// Set TUTORIAL_BROWSER_CHANNEL (for example msedge) to use an installed browser instead of Playwright's own.
const rasterBrowser=await chromium.launch({headless:true,...(process.env.TUTORIAL_BROWSER_CHANNEL?{channel:process.env.TUTORIAL_BROWSER_CHANNEL}:{})});
const rasterPage=await rasterBrowser.newPage({viewport:{width:680,height:520},deviceScaleFactor:2});
async function rasterize(markup){await rasterPage.setContent(`<html><body style="margin:0">${markup}</body></html>`);await rasterPage.locator('svg image').evaluateAll(images=>Promise.all(images.map(image=>new Promise((resolve,reject)=>{const img=new Image();img.onload=resolve;img.onerror=reject;img.src=image.getAttribute('href');}))));return rasterPage.screenshot({type:'png'});}

for(const l of levels)for(const s of [...l.intro,...l.topics.flatMap(t=>t.slides)]){
 const raster=s.component?.startsWith('session.'),extension=raster?'png':'svg';
 const files=[['poster',svg(s)],...(s.kind==='illustration'?[]:s.steps.map((_,i)=>[String(i),svg(s,i)]))];
 // A page shown as a verified recording gets no diagram files.
 if(!recordings.some(r=>r.id===s.recording&&r.status==='verified'))for(const[suffix,bytes]of files)await writeFile(join(out,`${s.id}-${suffix}.${extension}`),raster?await rasterize(bytes):bytes);
 diagramSources.set(s.id,{version,extension,sourceCommit:uiSourceCommit,decision:'update'});
}
await rasterBrowser.close();
const pageMap=[];
const tutorials=levels.map(level=>{const convert=(s,topicId)=>{
 const diagram=diagramSources.get(s.id),prefix=`/tutorials/diagrams/${diagram.version}/${s.id}`,alt=`图解：${s.labels.map(x=>x.replaceAll('|','，').replace(/[。.]$/,'')).join('；')}`;
 const common={alt,fallbackSteps:s.steps,source:provenance};
 const recording=recordings.find(r=>r.id===s.recording&&r.status==='verified');
 if(recording&&(!recording.sourceCommit||!recording.src||!recording.poster||!recording.playbackEvidence))throw Error(`Incomplete verified recording: ${recording.id}`);
 const media=recording?{kind:'video',...common,alt:recording.alt??alt,fallbackSteps:recording.fallbackSteps??s.steps,source:`当前产品实录；来源提交 ${recording.sourceCommit}；隔离无效示例数据`,src:recording.src,poster:recording.poster,mimeType:'video/webm'}:s.kind==='illustration'?{kind:'illustration',...common,src:`${prefix}-poster.${diagram.extension}`}:{kind:'motion',...common,poster:`${prefix}-poster.svg`,frames:s.steps.map((caption,i)=>({src:`${prefix}-${i}.svg`,alt:caption,caption,durationMs:2600}))};
 pageMap.push({levelId:level.levelId,topicId:topicId??null,pageId:s.id,title:s.title,body:s.body,notice:s.notice??null,component:s.component??null,ports:s.ports??[],diagramPurpose:s.labels,template:s.template,media,recordingId:s.recording??null,pendingRecording:recording?null:s.recording??null,sourceCommit:recording?.sourceCommit??diagram.sourceCommit,diagramDecision:diagram.decision});
 return{id:s.id,title:s.title,body:s.body,media,...(s.layout?{layout:s.layout}:{}),...(s.notice?{notice:s.notice}:{})};
 };return{levelId:level.levelId,title:level.title,contentVersion:level.contentVersion,introRevision:level.introRevision,intro:level.intro.map(s=>convert(s)),topics:level.topics.map(t=>({id:t.id,title:t.title,slides:t.slides.map(s=>convert(s,t.id))}))};});
await writeFile('apps/web/src/tutorials/catalog/tutorials.json',JSON.stringify(tutorials,null,2)+'\n');
await writeFile(join(evidence,'page-media-map.json'),JSON.stringify({uiSourceCommit,officialSources,pages:pageMap},null,2)+'\n');
console.log(JSON.stringify({levels:tutorials.length,intros:tutorials.map(t=>t.intro.length),topics:tutorials.flatMap(t=>t.topics).length,detail:pageMap.filter(p=>p.topicId).length,total:pageMap.length,pendingRecordings:pageMap.filter(p=>p.pendingRecording).length}));
