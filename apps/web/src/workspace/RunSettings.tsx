import type { LimitSpec } from '@agent-learning/contracts';
import { HelpTip } from '../ui/HelpTip';
import { useShowDevInfo } from '../ui/dev-info';

export interface RunSettingsModel { id: string; name: string; ready: boolean }
/** The limits one run shares across the whole canvas, in learner terms. Only the model-call
 * limit is editable here; the others are fixed by the course and shown so their effect is known. */
export function RunSettings(p: {
  limits: LimitSpec; maxModelCalls: number; locked: boolean;
  models: RunSettingsModel[]; openModel(id: string): void;
  outputErrors: { id: string; name: string; current: string }[]; outputLimit: number;
  connectionMessage: string; connectionsReady: boolean; retryConnections(): void;
  changeModelCalls(value: number): void;
  /** 能选几次到几次。不写就是画布关的 2–6 次。 */
  callRange?: { readonly minimum: number; readonly maximum: number };
  /** 改了会怎样，写在次数下面。 */
  note?: string;
}) {
  const devInfo = useShowDevInfo(), { minimum, maximum } = p.callRange ?? { minimum: 2, maximum: 6 };
  return <div data-settings="limits" className="run-settings">
    <section>
      <h3>模型连接</h3>
      {p.models.length ? <ul className="run-settings-models">{p.models.map(model => <li key={model.id}><button onClick={() => p.openModel(model.id)}>{model.name}{devInfo && <small> · {model.id}</small>}</button><span data-ready={model.ready}>{model.ready ? '已连接' : '未连接'}</span></li>)}</ul> : <p>画布上还没有 LLM Call。</p>}
      <p className="run-settings-note">点组件名打开它，在里面连接模型。</p>
      {p.connectionMessage && <p role="status">{p.connectionMessage}{!p.connectionsReady && <button disabled={p.locked} onClick={p.retryConnections}>重试</button>}</p>}
    </section>
    {p.outputErrors.length > 0 && <section data-testid="output-token-errors" role="alert">
      <p>这一关的单次回复上限是 {p.outputLimit} token，下面的组件设得更大，请打开改小：</p>
      {p.outputErrors.map(error => <button key={error.id} onClick={() => p.openModel(error.id)}>{error.name} · 现在是 {error.current}</button>)}
    </section>}
    <section>
      <h3>每次运行的上限</h3>
      <dl className="run-settings-limits">
        <dt><label htmlFor="run-settings-model-calls">模型调用次数</label><HelpTip topic="runModelCalls" /></dt>
        <dd><select id="run-settings-model-calls" aria-label="模型调用次数" disabled={p.locked} value={p.maxModelCalls} onChange={event => p.changeModelCalls(Number(event.target.value))}>{Array.from({ length: maximum - minimum + 1 }, (_, index) => index + minimum).map(n => <option key={n} value={n}>{n} 次</option>)}</select></dd>
        <dt>工具调用次数<HelpTip topic="runToolCalls" /></dt><dd>{p.limits.maxToolCalls ? `${p.limits.maxToolCalls} 次` : '这一关不用工具'}</dd>
        <dt>最长运行时间<HelpTip topic="runDuration" /></dt><dd>{duration(p.limits.maxDurationMs)}</dd>
      </dl>
      {p.note && <p className="run-settings-note">{p.note}</p>}
      <details className="run-settings-advanced"><summary>其他上限<HelpTip topic="runAdvanced" /></summary>
        <dl className="run-settings-limits">
          <dt>单次回复上限</dt><dd>{p.limits.maxOutputTokens} token</dd>
          <dt>发给模型的内容，不算思考</dt><dd>最多 {p.limits.maxContextCodePoints.toLocaleString()} 字</dd>
          <dt>系统提示</dt><dd>最多 {p.limits.maxSystemCodePoints.toLocaleString()} 字</dd>
          <dt>用户消息</dt><dd>最多 {p.limits.maxUserCodePoints.toLocaleString()} 字</dd>
          <dt>等待模型的新内容</dt><dd>最多 {duration(p.limits.modelTimeoutMs)}</dd>
          <dt>等待一次工具结果</dt><dd>最多 {duration(p.limits.toolTimeoutMs)}</dd>
          <dt>读取的网页大小</dt><dd>最多 {megabytes(p.limits.maxDownloadBytes)}</dd>
          <dt>网页跳转</dt><dd>最多 {p.limits.maxRedirects} 次</dd>
          <dt>执行步数</dt><dd>最多 {p.limits.maxSteps} 步</dd>
        </dl>
      </details>
    </section>
  </div>;
}
function duration(ms: number) { const seconds = Math.round(ms / 1000); return seconds % 60 === 0 && seconds >= 60 ? `${seconds / 60} 分钟` : `${seconds} 秒`; }
function megabytes(bytes: number) { return `${Math.round(bytes / 1024 / 1024 * 10) / 10} MB`; }
