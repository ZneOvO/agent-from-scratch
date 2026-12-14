// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { HttpApiClient } from '../src/api/client';
import { useDocumentConnections } from '../src/credentials/use-document-connections';
import { modelBinding } from '../src/credentials/connection-metadata';
import { officialConnection } from '../src/credentials/connection-controller';
import { connectionFixture, workspaceId } from './connection-fixture';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function fixture() {
  const A = officialConnection('A'), B = officialConnection('B'), h = connectionFixture(A, [A, B]);
  vi.stubGlobal('fetch', h.transport);
  const options = { api: Object.assign(new HttpApiClient(), h.api), bridge: h.bridge, workspaceId, sessionId: h.session.sessionId, documentKey: 'first', bindings: [modelBinding('same-id', A)], selections: { 'same-id': { connection: A, preference: { savedConnectionId: 'A', autoRestore: true } } }, active: true, locked: false, onMetadata: vi.fn() };
  return { ...h, A, B, options };
}
it('a Run lock arriving during initialization cannot strand the accepted scope before ready', async () => {
  const h = fixture(); let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  vi.mocked(h.bridge.hello).mockImplementationOnce(async () => { await gate; return { version: 1, workspaceId, dataRoot: '', profileRoot: '', origin: 'http://127.0.0.1:3210', test: true }; });
  const ui = renderHook(options => useDocumentConnections(options), { initialProps: h.options });
  await waitFor(() => expect(h.bridge.hello).toHaveBeenCalled());
  ui.rerender({ ...h.options, locked: true });
  await act(async () => release());
  await waitFor(() => expect(ui.result.current.ready).toBe(true));
  expect(ui.result.current.allBound).toBe(true);
  ui.rerender(h.options); await waitFor(() => expect(ui.result.current.ready).toBe(true));
  expect(h.calls.filter(value => value.endsWith('/connection-scope'))).toHaveLength(1);
});
it('defers a new document during an active Run, then restores the exact second account without replacing business state', async () => {
  const h = fixture(), ui = renderHook(options => useDocumentConnections(options), { initialProps: h.options });
  await waitFor(() => expect(ui.result.current.allBound).toBe(true));
  const first = ui.result.current.handles.get('same-id')!;
  const next = { ...h.options, documentKey: 'second', selections: { 'same-id': { connection: h.B, preference: { savedConnectionId: 'B', autoRestore: true } } } };
  ui.rerender({ ...next, locked: true });
  expect(ui.result.current.ready).toBe(false); expect(first.snapshot().ready).toBe(true);
  expect(h.calls.filter(value => value.endsWith('/connection-scope'))).toHaveLength(1);
  ui.rerender(next); await waitFor(() => expect(ui.result.current.allBound).toBe(true));
  expect(ui.result.current.handles.get('same-id')).not.toBe(first);
  expect(ui.result.current.handles.get('same-id')!.snapshot().preference.savedConnectionId).toBe('B');
  expect(h.secrets.get('same-id')).toContain('-B'); expect(first.snapshot().ready).toBe(false);
  expect(h.calls.some(value => /runs|resume|agents/.test(value))).toBe(false);
});
it('delete revokes only the removed binding, undo restores the same id pending, and forgetting a reused item keeps both live authorizations', async () => {
  const h = fixture();
  const options = { ...h.options, bindings: [...h.options.bindings, modelBinding('second', h.A)], selections: { ...h.options.selections, second: h.options.selections['same-id'] } };
  const ui = renderHook(value => useDocumentConnections(value), { initialProps: options });
  await waitFor(() => expect(ui.result.current.allBound).toBe(true));
  const first = ui.result.current.handles.get('same-id')!, second = ui.result.current.handles.get('second')!;
  await act(async () => { await first.forget(); });
  expect(first.snapshot().ready).toBe(true); expect(second.snapshot().ready).toBe(true); expect(h.savedItems.has('A')).toBe(false);
  // Recreate the fixture library item to distinguish undo policy from a missing file.
  h.savedItems.set('A', h.A);
  ui.rerender({ ...options, bindings: h.options.bindings });
  await waitFor(() => expect(ui.result.current.handles.has('second')).toBe(false));
  expect(first.snapshot().ready).toBe(true);
  ui.rerender(options); await waitFor(() => expect(ui.result.current.handles.has('second')).toBe(true));
  await waitFor(() => expect(ui.result.current.handles.get('second')!.snapshot().busy).toBe(false));
  expect(ui.result.current.handles.get('second')!.snapshot().ready).toBe(false);
  expect(ui.result.current.handles.get('second')!.snapshot().preference.autoRestore).toBe(false);
  expect(h.options.onMetadata).toHaveBeenCalledWith('second', expect.objectContaining({ preference: { savedConnectionId: 'A', autoRestore: false } }));
});
