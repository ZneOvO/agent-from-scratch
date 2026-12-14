import { createDesktopBridge } from '../../apps/web/src/desktop/bridge';
const bridge = createDesktopBridge()!;
const state = { flushFails: false, flushHangs: false };
bridge.registerFlush(async () => {
  if (state.flushHangs) await new Promise(() => {});
  if (state.flushFails) throw new Error('Fixture write failure');
  const response = await fetch('/fixture-flush', { method: 'POST' });
  if (!response.ok) throw new Error('Fixture write failure');
});
Object.assign(window, { fixtureBridge: bridge, fixtureState: state });
document.querySelector('#root')!.innerHTML = '<h1>正式 WebView2 桌面宿主 · 隔离 fixture</h1><p>连接使用 dummy key；所有模型与网页调用计数为 0。</p><p>正在验证 DPAPI、稳定 profile、私有桥和关闭保存顺序。</p>';
