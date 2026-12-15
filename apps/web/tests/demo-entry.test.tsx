// @vitest-environment jsdom
// 体验模式的入口：地址怎么认，"没有 API key？先看演示"什么时候出现。
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CanvasCredentialPanel } from '../src/components/CanvasCredentialPanel';
import type { CanvasCredentialPanelProps } from '../src/components/CanvasCredentialPanel';
import { officialConnection } from '../src/credentials/connection-controller';
import { DemoContext, demoEntry, demoRequest } from '../src/demo/entry';
import { connectionFixture, workspaceId } from './connection-fixture';

afterEach(cleanup);

it('recognises the demo address and the level named in it', () => {
  expect(demoRequest('')).toBeNull();
  expect(demoRequest('?level=build-loop')).toBeNull();
  expect(demoRequest('?demo')).toEqual({ levelId: null });
  expect(demoRequest('?demo=')).toEqual({ levelId: null });
  expect(demoRequest('?x=1&demo=session-control')).toEqual({ levelId: 'session-control' });
  // 关卡编号只认小写字母和连字符，别的一律当作没写。
  expect(demoRequest('?demo=%3Cscript%3E')).toEqual({ levelId: null });
  expect(demoRequest('?demo=../../etc')).toEqual({ levelId: null });
});
it('builds the addresses for entering and leaving the demo from the page path', () => {
  const entry = demoEntry(false, '/learn/');
  expect(entry.enter()).toBe('/learn/?demo');
  expect(entry.enter('call-tools')).toBe('/learn/?demo=call-tools');
  expect(entry.exit).toBe('/learn/');
  expect(demoRequest(new URL(entry.enter('call-tools'), 'https://course.invalid').search)).toEqual({ levelId: 'call-tools' });
  expect(demoRequest(new URL(entry.exit, 'https://course.invalid').search)).toBeNull();
});

async function panel(): Promise<CanvasCredentialPanelProps> {
  const initial = officialConnection('account-a'), h = connectionFixture(initial, []);
  await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'demo-entry-test' });
  const controller = h.registry.get('node-a', initial, { savedConnectionId: null, autoRestore: false }); await controller.initialize(h.session.sessionId);
  return { controller, registry: h.registry, commit: vi.fn<CanvasCredentialPanelProps['commit']>(async () => ({ ok: true, controller, isCurrent: () => true })), prepareImport: async () => controller, releaseImport: async target => { await target.cancelImport(); } };
}
it('offers the demo next to the API key field only where a demo exists and the learner is not already in it', async () => {
  const props = await panel(), name = '没有 API key？先看演示';
  // 桌面版和课程服务模式没有演示：不出现入口。
  const plain = render(<CanvasCredentialPanel {...props} />);
  expect(screen.getByLabelText('API key')).toBeTruthy();
  expect(screen.queryByRole('link', { name })).toBeNull();
  plain.unmount();
  // 纯网页版：填 key 的地方旁边有入口，地址是带 ?demo 的同一个页面。
  const web = render(<DemoContext.Provider value={demoEntry(false, '/learn/')}><CanvasCredentialPanel {...props} /></DemoContext.Provider>);
  expect(screen.getByRole('link', { name }).getAttribute('href')).toBe('/learn/?demo');
  web.unmount();
  // 已经在演示里：不再劝人看演示。
  render(<DemoContext.Provider value={demoEntry(true, '/learn/')}><CanvasCredentialPanel {...props} /></DemoContext.Provider>);
  expect(screen.queryByRole('link', { name })).toBeNull();
});
