import type { ApiClient } from '@agent-learning/contracts';
import type { CanvasEvidenceView } from './canvas-api';
import { RuntimeProjector, terminalRun } from './runtime-projection';
import type { RuntimeProjection, RuntimeScope } from './runtime-projection';

/** Canvas-only, memory-only subscription. Recovery is bounded; it never executes or saves. */
export class CanvasRuntimeObserver {
  private generation = 0;
  private controller: AbortController | undefined;
  private state: RuntimeProjection | null = null;
  private listeners = new Set<() => void>();
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(value: RuntimeProjection | null) { this.state = value; for (const listener of this.listeners) listener(); }
  detach() { this.generation++; this.controller?.abort(); this.controller = undefined; this.publish(null); }
  async watch(api: Pick<ApiClient, 'observeRun'>, scope: RuntimeScope, initial: CanvasEvidenceView, refresh: () => Promise<CanvasEvidenceView | null>) {
    this.detach(); const generation = this.generation;
    const controller = new AbortController(); this.controller = controller;
    const fresh = () => generation === this.generation && !controller.signal.aborted;
    const runId = initial.run.runId;
    const projector = new RuntimeProjector(scope, runId, initial.run.sourceMap, initial.run.status, terminalRun(initial.run.status) ? 'history' : 'live');
    projector.reconcile(initial.evidence, initial.run.status, undefined, initial.run.report?.diagnostics);
    projector.setConnection('connected'); this.publish(projector.snapshot());
    const pause = (ms: number) => new Promise<void>(resolve => {
      const done = () => { clearTimeout(timer); controller.signal.removeEventListener('abort', done); resolve(); };
      const timer = setTimeout(done, ms); controller.signal.addEventListener('abort', done, { once: true });
    });
    let lastRefresh = 0;
    const reconcile = async () => {
      let snapshot: CanvasEvidenceView | null;
      try { snapshot = await refresh(); } catch { return null; }
      if (!fresh()) return null;
      if (!snapshot || snapshot.run.runId !== runId || snapshot.run.workspaceId !== scope.workspaceId || snapshot.run.method.methodHash !== scope.methodId) return null;
      projector.reconcile(snapshot.evidence, snapshot.run.status, snapshot.run.report?.lastSeq ?? projector.snapshot().cursor, snapshot.run.report?.diagnostics);
      lastRefresh = Date.now(); this.publish(projector.snapshot()); return snapshot;
    };
    const settle = async () => {
      for (let attempt = 0; attempt < 4 && fresh(); attempt++) {
        if (attempt) await pause(500 * attempt);
        if (!fresh()) return;
        const value = await reconcile();
        if (!fresh()) return;
        if (value && terminalRun(value.run.status) && value.run.persistence !== 'pending' && (value.evidence && projector.covers(value.evidence) || value.run.persistence === 'failed')) {
          projector.setConnection('connected'); this.publish(projector.snapshot()); return;
        }
        projector.setConnection('recovering'); this.publish(projector.snapshot());
      }
      if (fresh()) { projector.setConnection('disconnected'); this.publish(projector.snapshot()); }
    };
    if (terminalRun(initial.run.status)) {
      if (initial.run.persistence === 'pending' || !initial.evidence) await settle();
      return;
    }
    // Three reconnects at most. The user may explicitly refresh/reselect afterwards.
    for (let attempt = 0; attempt < 4 && fresh(); attempt++) {
      try {
        projector.setConnection(attempt ? 'recovering' : 'connected'); this.publish(projector.snapshot());
        if (attempt) await reconcile();
        if (!fresh()) return;
        if (terminalRun(projector.snapshot().status)) { await settle(); return; }
        for await (const { observation } of api.observeRun(runId, projector.snapshot().cursor, controller.signal)) {
          if (!fresh()) return;
          if (observation.runId !== runId) throw new Error('RUN_IDENTITY');
          projector.setConnection('connected');
          if (observation.gap) projector.retainedGap(observation.gap.fromSeq, observation.gap.toSeq);
          projector.ingest(observation.events); projector.setStatus(observation.status);
          this.publish(projector.snapshot());
          const ended = terminalRun(projector.snapshot().status);
          // No per-delta evidence fetch. At most once/second plus the final snapshot.
          if (!ended && Date.now() - lastRefresh >= 1000 && (projector.snapshot().continuity === 'gap' || observation.events.some(e => e.type === 'node.completed'))) await reconcile();
          if (!fresh()) return;
          if (ended) { await settle(); return; }
        }
      } catch { if (!fresh()) return; }
      if (!fresh()) return;
      projector.setConnection(attempt < 3 ? 'recovering' : 'disconnected'); this.publish(projector.snapshot());
      if (attempt < 3) await pause(1000 * (attempt + 1));
    }
  }
}
