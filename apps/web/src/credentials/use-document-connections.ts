import { useEffect, useRef, useState } from 'react';
import type { ApiClient, BindingSpec } from '@agent-learning/contracts';
import type { PageBridge } from '../workspace/page-bridge';
import { CanvasConnectionRegistry, canvasConnectionApi, sameConnection } from './connection-controller';
import type { CanvasConnectionController } from './connection-controller';
import { matchesBinding } from './connection-metadata';
import type { ConnectionSelection, ConnectionSelections } from './connection-metadata';

interface Options {
  api: ApiClient; bridge?: PageBridge; sessionId: string; workspaceId: string; documentKey: string;
  bindings: readonly BindingSpec[]; selections: ConnectionSelections; active: boolean; locked: boolean;
  onMetadata(bindingId: string, selection: ConnectionSelection): void;
}
/** Renderer lifecycle adapter for n02's registry; it never owns a business Session controller. */
export function useDocumentConnections(options: Options) {
  const current = useRef(options); current.current = options;
  const [registry] = useState(() => new CanvasConnectionRegistry(options.api, canvasConnectionApi(), options.bridge));
  const handles = useRef(new Map<string, CanvasConnectionController>());
  const previousBindings = useRef(new Set<string>());
  const retired = useRef(new Set<string>());
  const activeKey = useRef(''), activation = useRef(0), pendingActivation = useRef(''), reconciling = useRef(Promise.resolve());
  const [version, changed] = useState(0), [message, setMessage] = useState('');
  const [readyKey, setReadyKey] = useState('');
  const [retryVersion, retry] = useState(0);
  const desired = `${options.workspaceId}/${options.sessionId}/${options.documentKey}`;
  const ensure = (bindingId: string, selection: ConnectionSelection) => {
    const existing = handles.current.get(bindingId);
    if (existing) return existing;
    const scope = activeKey.current;
    const handle = registry.get(bindingId, selection.connection, retired.current.has(bindingId) ? { ...selection.preference, autoRestore: false } : selection.preference);
    handles.current.set(bindingId, handle);
    handle.onEvent(event => {
      const value = current.current;
      if (!value.active || activeKey.current !== scope || `${value.workspaceId}/${value.sessionId}/${value.documentKey}` !== scope || handles.current.get(bindingId) !== handle) return;
      changed(n => n + 1);
      if (event.type !== 'configChanged' && event.type !== 'preferenceChanged') return;
      const binding = value.bindings.find(binding => binding.bindingId === bindingId);
      const state = handle.snapshot();
      if (binding?.kind === 'model' && matchesBinding(state.connection, binding)) value.onMetadata(bindingId, { connection: state.connection, preference: state.preference });
    });
    return handle;
  };
  // Scope identity invalidates async work. A changing Run lock must not cancel an
  // already accepted activation and strand readyKey after activeKey was assigned.
  useEffect(() => {
    activation.current++; pendingActivation.current = ''; setReadyKey('');
    if (!options.active) {
      activeKey.current = '';
      // Leaving keeps idle authorizations for the next level to take over (standards.md, section 8).
      for (const handle of handles.current.values()) void handle.dispose({ keepAuthorization: true });
      handles.current.clear();
    }
    return () => { activation.current++; pendingActivation.current = ''; };
  }, [options.active, desired]);
  useEffect(() => {
    if (!options.active || !options.workspaceId || !options.sessionId || !options.documentKey || activeKey.current === desired || pendingActivation.current === desired || options.locked) return;
    const epoch = activation.current;
    const valid = () => epoch === activation.current && current.current.active && `${current.current.workspaceId}/${current.current.sessionId}/${current.current.documentKey}` === desired;
    pendingActivation.current = desired;
    void registry.activate({ workspaceId: options.workspaceId, sessionId: options.sessionId, documentKey: options.documentKey }).then(async () => {
      if (!valid()) return;
      handles.current.clear(); retired.current.clear(); activeKey.current = desired;
      const value = current.current;
      previousBindings.current = new Set(value.bindings.map(binding => binding.bindingId));
      await Promise.all(value.bindings.filter(binding => binding.kind === 'model').map(async binding => {
        const selected = value.selections[binding.bindingId];
        if (selected) await ensure(binding.bindingId, selected).initialize(value.sessionId);
      }));
      if (!valid()) return;
      try { await registry.list(); if (valid()) setMessage(''); }
      catch { if (valid()) setMessage('保存项列表未读取，可在当前模型组件中重试读取或填写新连接。'); }
      if (valid()) { setReadyKey(desired); changed(n => n + 1); }
    }).catch(() => { if (valid()) { activeKey.current = ''; setMessage('连接作用域尚未准备好；活动运行结束后可重试连接恢复。'); } }).finally(() => { if (valid()) pendingActivation.current = ''; });
  }, [options.active, options.workspaceId, options.sessionId, options.documentKey, options.locked, desired, registry, retryVersion]);
  const semantic = JSON.stringify([options.bindings, options.selections]);
  useEffect(() => {
    if (readyKey !== desired || !options.active) return;
    const epoch = activation.current;
    reconciling.current = reconciling.current.catch(() => {}).then(async () => {
      if (epoch !== activation.current || activeKey.current !== desired) return;
      const value = current.current;
      for (const id of previousBindings.current) if (!value.bindings.some(binding => binding.bindingId === id)) {
        const result = await registry.remove(id);
        if (result.ok) { handles.current.delete(id); retired.current.add(id); }
      }
      for (const binding of value.bindings) {
        if (binding.kind !== 'model') continue;
        const selected = value.selections[binding.bindingId]; if (!selected) continue;
        const old = handles.current.get(binding.bindingId);
        const handle = ensure(binding.bindingId, selected);
        if (!old) { await handle.initialize(value.sessionId); if (retired.current.has(binding.bindingId)) await handle.remember(false); }
        // Undo/restore changes config but cannot restore an authorization from history.
        else if (!handle.snapshot().busy && !handle.snapshot().pendingImport && !sameConnection(handle.snapshot().connection, selected.connection)) await handle.configure(selected.connection, { ...selected.preference, autoRestore: false });
      }
      previousBindings.current = new Set(value.bindings.map(binding => binding.bindingId));
      changed(n => n + 1);
    }).catch(() => setMessage('部分连接尚未同步，请在对应模型组件中重试。'));
  }, [semantic, readyKey, desired, options.active, registry]);
  useEffect(() => () => { activation.current++; activeKey.current = ''; void registry.dispose({ keepAuthorization: true }); }, [registry]);
  const ready = options.active && readyKey === desired;
  const snapshots = options.bindings.filter(binding => binding.kind === 'model').map(binding => handles.current.get(binding.bindingId)?.snapshot());
  return {
    registry, handles: handles.current, ensure, ready, message, version, retry: () => retry(value => value + 1),
    busy: snapshots.some(state => state?.busy),
    allBound: ready && snapshots.length > 0 && snapshots.every(state => state?.ready && !state.busy),
    isCurrent: () => current.current.active && activeKey.current === desired && readyKey === desired,
    bindingRefs: () => options.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'tool' ? 0 : handles.current.get(binding.bindingId)?.snapshot().binding?.generation ?? null })),
  };
}
export type DocumentConnections = ReturnType<typeof useDocumentConnections>;
