import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RunEventSchema } from '@agent-learning/contracts';
import type { SessionConfigurationSnapshot, SessionRunResponse } from '@agent-learning/contracts';
import { SessionKernelEditor } from '../SessionKernelEditor';
import { registry, scopeFor } from './fixture';
import { IndexedWorkspace } from '../../../workspace/store';
import { SecretGuard } from '../../../workspace/privacy';
import { HttpApiClient } from '../../../api/client';
import { RunObserver } from '../../../workspace/observer';
import type { ObservationView } from '../../../workspace/observer';
const root = 'http://127.0.0.1:5303';
async function read<T>(path: string, post = false): Promise<T> { const r = await fetch(root + '/n03/session/' + path, { method: post ? 'POST' : 'GET' }); if (!r.ok) throw Error(await r.text()); return r.json(); }
const setup = await read<{ configuration: SessionConfigurationSnapshot; fingerprint: string }>('setup', true);
function Harness() {
  const [observation, setObservation] = useState<ObservationView>(), [state, setState] = useState<SessionRunResponse>();
  const [session, setSession] = useState('a'), [visible, setVisible] = useState(true);
  const [observer] = useState(() => new RunObserver(new HttpApiClient(new SecretGuard()), new IndexedWorkspace(`polish-session-${Date.now()}`), setObservation));
  useEffect(() => () => observer.detach(), [observer]);
  const start = async () => { const next = await read<SessionRunResponse>('start', true); setState(next); void observer.watch(next.state.connection.runId, 'session-control', 3); };
  const events = observation?.trace.events.flatMap(e => { const parsed = RunEventSchema.safeParse(e); return parsed.success ? [parsed.data] : []; }) ?? [];
  return <main><header><button onClick={() => void start()}>启动 Session fixture</button><button onClick={() => void read<SessionRunResponse>('release', true).then(setState)}>释放并确认真实保存屏障</button><button onClick={() => setSession(v => v === 'a' ? 'b' : 'a')}>切换所看会话</button><button onClick={() => setVisible(v => !v)}>切换宿主可见</button><span>查看 {session} · 活动 {state?.state.connection.agentSessionId ?? '无'} · 路径证据不可用</span></header>
    <SessionKernelEditor solution={setup.configuration.solution} definitions={registry.listDefinitions()} scope={scopeFor(setup.configuration.solution, 5)} round={5} diagnostics={[]} onCommand={() => {}} readOnly active={state?.state.status === 'running'} decorationVisible={visible} projection={{ code: '', sourceMap: setup.configuration.program.sourceMap }} {...(observation && state && session === state.state.connection.agentSessionId ? { observation: { runId: state.state.connection.runId, events, calls: observation.report?.calls ?? [], state: state.state, scope: { workspaceId: 'workspace', documentId: 'session-control', sessionId: session, methodId: setup.fingerprint }, connection: observation.connection === 'stopping' ? 'disconnected' : observation.connection ?? 'connected', source: observation.source ?? 'live', ...(observation.report ? { status: observation.report.status, diagnostics: observation.report.diagnostics } : {}), gaps: observation.trace.gaps } } : {})} />
    <script type="application/json" data-testid="observation">{JSON.stringify(observation)}</script><script type="application/json" data-testid="state">{JSON.stringify(state)}</script>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
