import { describe, expect, it } from 'vitest';
import { DisplayEventSchema } from '@agent-learning/contracts';
import type { DisplayEvent, RunEventInput } from '@agent-learning/contracts';
import { fixtureRunReport, fixtureTime } from '../../../packages/contracts/fixtures';
import { CompletionNotifications, projectRun } from '../src/workspace/run-presentation';
import type { ObservationView } from '../src/workspace/observer';
const event = (seq: number, input: RunEventInput): DisplayEvent => DisplayEventSchema.parse({ schemaVersion: '1.0.0', eventId: `event-${seq}`, runId: 'run-1', seq, timestamp: fixtureTime, nodeId: 'call', activationId: 'a1', ...input });
const started = event(1, { type: 'node.started', payload: { kind: 'llm.call', regionIterations: {} } });
const view = (events: DisplayEvent[], extra: Partial<ObservationView> = {}): ObservationView => ({ source: 'live', connection: 'connected', active: true, message: '', trace: { runId: 'run-1', events, gaps: [], cursor: events.length, updatedAt: fixtureTime }, ...extra });
describe('run presentation derives observed identities, never editable configuration', () => {
  it('separates preparing from actual model execution', () => {
    expect(projectRun(undefined, true).phase).toBe('preparing');
    expect(projectRun(view([])).modules.llm.running).toBe(false);
    expect(projectRun(view([started])).modules.llm).toEqual({ label: '正在调用…', running: true, nodeId: 'call', activationId: 'a1' });
  });
  it('completes only the matching activation then highlights tools independently', () => {
    const wrong = event(2, { type: 'node.completed', activationId: 'older', payload: { exit: 'done', outputs: {} } });
    expect(projectRun(view([started, wrong])).modules.llm.running).toBe(true);
    const complete = event(3, { type: 'node.completed', payload: { exit: 'done', outputs: {} } });
    const tool = event(4, { type: 'node.started', nodeId: 'execute', activationId: 'tool-a', payload: { kind: 'tools.execute', regionIterations: {} } });
    const result = projectRun(view([started, wrong, complete, tool]));
    expect(result.phase).toBe('tool'); expect(result.modules.llm.running).toBe(false); expect(result.modules.tools.running).toBe(true);
  });
  it.each(['completed', 'cancelled', 'failed', 'interrupted'] as const)('terminal %s beats a stale running report immediately', status => {
    const ended = event(2, { type: 'run.completed', payload: { status, reportId: 'report-1' } });
    const result = projectRun(view([started, ended], { report: { ...fixtureRunReport, status: 'running', endedAt: null } }));
    expect(result.phase).toBe('terminal'); expect(result.modules.llm.running).toBe(false);
  });
  it('marks a disconnected or gapped stream uncertain instead of spinning', () => {
    expect(projectRun(view([started], { connection: 'disconnected' })).phase).toBe('uncertain');
    const missing = event(3, { type: 'model.delta', payload: { callId: 'call-1', delta: { kind: 'text', text: 'x' } } });
    expect(projectRun(view([started, missing])).modules.llm.running).toBe(false);
    expect(projectRun(view([started, missing])).phase).toBe('uncertain');
  });
  it('ignores another run and displays replay without animation even if it ended mid-call', () => {
    expect(projectRun(view([{ ...started, runId: 'other' }])).modules.llm.running).toBe(false);
    const result = projectRun(view([started], { source: 'history', active: false }));
    expect(result.phase).toBe('history'); expect(result.modules.llm.running).toBe(false); expect(result.label).toContain('历史回放');
  });
});
it('completion notifications require an initiated evaluation, successful save and unique snapshot', () => {
  const notifications = new CompletionNotifications();
  expect(notifications.saved('old', 'old-snapshot', false)).toBe(false);
  notifications.startedHere('new');
  // A failed save never calls saved, so an explicit successful retry stays eligible.
  expect(notifications.saved('new', 'snapshot', false)).toBe(true);
  expect(notifications.saved('new', 'snapshot', false)).toBe(false);
  notifications.startedHere('existing'); expect(notifications.saved('existing', 'snapshot-2', true)).toBe(false);
  expect(new CompletionNotifications().saved('new', 'snapshot', false)).toBe(false);
});
