// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { createDesktopBridge } from '../src/desktop/bridge';
import { officialConnection } from '../src/credentials/connection-controller';

it('carries complete targets and correlates reversed A/B native restore replies without sharing generations', async () => {
  const listeners = new Set<(event: MessageEvent) => void>();
  const requests: { id: string; method: string; payload: unknown }[] = [];
  const scope = { chrome: { webview: { postMessage: (message: typeof requests[number]) => requests.push(message), addEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.add(listener), removeEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.delete(listener) } } } as unknown as Window;
  const bridge = createDesktopBridge(scope)!;
  const reply = (index: number, value: unknown) => { for (const listener of listeners) listener(new MessageEvent('message', { data: { v: 1, id: requests[index]!.id, type: 'result', ok: true, value } })); };
  reply(0, { visible: true });
  const target = { workspaceId: crypto.randomUUID(), sessionId: 'session-a', documentKey: 'L1', scopeId: crypto.randomUUID(), bindingId: 'A', selectionVersion: 3 };
  const connection = officialConnection('shared-saved'), a = bridge.restoreConnection(connection, target), b = bridge.restoreConnection(connection, { ...target, bindingId: 'B', selectionVersion: 4 });
  expect(requests[1]!.payload).toEqual({ connection, target });
  expect(requests[2]!.payload).toEqual({ connection, target: { ...target, bindingId: 'B', selectionVersion: 4 } });
  reply(2, { restored: true, binding: { bindingId: 'B', generation: 11 } }); reply(1, { restored: true, binding: { bindingId: 'A', generation: 7 } });
  expect((await a).binding.generation).toBe(7); expect((await b).binding.generation).toBe(11); bridge.dispose();
});
