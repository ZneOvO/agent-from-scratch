import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ModelCalls, ModelReply } from '../../../../apps/web/src/components/ModelReply';
import { SessionArtifact } from '../../../../apps/web/src/levels/session/Artifact';
import { artifact } from '../../../fixtures/level05/session-artifact';
import { parseSessionArtifact } from '../../../../packages/levels/src';
import { fixtureRunReport } from '../../../../packages/contracts/fixtures';
const raw='# 安全阅读\n\n**强调**、*斜体*、`code`\n\n- 列表项\n\n> 引用\n\n```python\n  print("中文")\n    next()\n```\n\n| 名称 | 值 |\n|---|---|\n| A | 1 |\n\n<script>window.untrustedExecuted=true</script>\n\n<img src="https://malicious.invalid/pixel" onerror="alert(1)">\n\n![远图](https://malicious.invalid/pixel) [危险](javascript:alert%281%29) [安全](https://example.com/)。\r\n';
const data=artifact('arithmetic');data.questions[2].prompt='**模型题干**\n\n```python\n  print(2 + 2)\n```';data.questions[2].options[0].text='**选项** `4`';data.answers[2].explanation='**解释**\n\n- 分步说明';data.answers[2].commonMistake='注意 `缩进`';const artifactRaw=JSON.stringify(data);
const branch=artifact('conditionals');branch.questions[1].prompt=branch.questions[1].prompt.replaceAll('\n','\r\n');const branchRaw=JSON.stringify(branch);
Object.assign(window,{readingFixture:{raw,artifactRaw,branchRaw,copied:null}});
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.readingFixture.copied=text;}}});
const delta=(seq,callId,text)=>({schemaVersion:'1.0.0',eventId:'test-'+seq,runId:'test-run',seq,timestamp:'2026-01-01T00:00:00.000Z',activationId:'test-activation',type:'model.delta',payload:{callId,delta:{kind:'text',text}}});
function ReadingFixture(){const [complete,setComplete]=useState(false);return <main className="app"><h1>Test-origin shared reading components</h1><section aria-label="安全 Markdown"><ModelReply text={raw} /></section><section aria-label="调用边界"><button onClick={()=>setComplete(true)}>完成测试流</button><ModelCalls events={[delta(1,'one','```python\n  first()'),delta(2,'two','**第二次调用**'),...(complete?[delta(3,'one','\n```'),delta(4,'two',' 已结束')]:[])]} streaming={!complete}/></section><section aria-label="模型生成作品"><SessionArtifact value={{raw:artifactRaw,artifact:parseSessionArtifact(artifactRaw),runId:'test-run',callId:'test-call',kind:'exercise',fingerprint:'test-fingerprint',origin:'test',report:fixtureRunReport}}/></section><section aria-label="真实条件分支公开题"><SessionArtifact value={{raw:branchRaw,artifact:parseSessionArtifact(branchRaw),runId:'test-branch-run',callId:'test-branch-call',kind:'exercise',fingerprint:'test-fingerprint',origin:'test',report:fixtureRunReport}}/></section></main>;}
createRoot(document.getElementById('root')).render(<ReadingFixture/>);
