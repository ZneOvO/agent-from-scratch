// @vitest-environment jsdom
// 第九关的项目页：文件带行号只能看；改动和当前任务的底稿比；跑测试写大白话，测试被改过时并排跑原测试；恢复底稿要确认；运行中锁住。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectFiles, SandboxTestResult } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../packages/levels/src/dispatch-program';
import { ProjectPanel } from '../src/levels/session/level-09/ProjectPanel';
import { ProjectStore } from '../src/workspace/project-store';

afterEach(cleanup);
const fresh = () => ({ store: new ProjectStore(`project-${crypto.randomUUID()}`), workspaceId: crypto.randomUUID() });
const FAILING: SandboxTestResult = {
  status: 'completed', output: '', outputTruncated: false, testsRun: 6, skipped: 0, exitCode: 1, durationMs: 30,
  problems: [{ test: 'test_station.TestDispatch.test_matou_whole_week', kind: 'failure', message: '26 != 31 : 码头线本周应为 31 件，实际 26 件' }, { test: 'test_station.TestDispatch.test_report_total', kind: 'failure', message: "'合计：54 件' not found : 周报合计应为 54 件，周报是：\n合计：47 件" }]
};
const PASSING: SandboxTestResult = { status: 'completed', output: '', outputTruncated: false, testsRun: 4, skipped: 0, exitCode: 0, durationMs: 30, problems: [] };
/** 等程序从浏览器存储里读出来（读出来之前按钮都按不了）。 */
const loaded = () => screen.findByLabelText('src/dispatch.py');
const SUNDAY = { kind: 'edit' as const, path: 'src/dispatch.py', oldText: 'range(6)', newText: 'range(7)' };

describe('项目页', () => {
  it('文件：默认打开 src/dispatch.py，带行号；点别的文件换过去；只能看', async () => {
    const { store, workspaceId } = fresh();
    render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={null} />);
    const code = await screen.findByLabelText('src/dispatch.py');
    expect(code.textContent).toContain('17    days = {monday + timedelta(days=i) for i in range(6)}');
    expect(screen.getByText('这是派件程序。这里只能看，不能改；改程序的是员工。')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(within(screen.getByRole('list', { name: '文件' })).getByRole('button', { name: 'data/parcels.csv' }));
    expect((await screen.findByLabelText('data/parcels.csv')).textContent).toContain('1日期,线路,件数');
    expect(screen.getByText('这次打开的页面连不上测试沙箱，跑不了测试。')).toBeTruthy();
    expect((screen.getByRole('button', { name: '跑测试' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('改动：和底稿一比，一句大白话加红绿两行；没改时写“还没改过”，恢复底稿按不了', async () => {
    const { store, workspaceId } = fresh();
    const view = render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={null} refreshKey={0} />);
    await loaded();
    fireEvent.click(screen.getByRole('tab', { name: '改动（0）' }));
    expect(screen.getByText('和底稿一一样，还没改过。')).toBeTruthy();
    expect((screen.getByRole('button', { name: '恢复底稿' }) as HTMLButtonElement).disabled).toBe(true);
    await store.apply(workspaceId, SUNDAY);
    view.rerender(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={null} refreshKey={1} />);
    const change = await screen.findByText((_, element) => element?.tagName === 'P' && element.textContent === 'src/dispatch.py 改了 1 行：第 17 行，原来是 range(6)，现在是 range(7)。');
    expect(within(change).getByText('range(6)').tagName).toBe('CODE');
    expect(screen.getByRole('tab', { name: '改动（1）' })).toBeTruthy();
    const lines = [...document.querySelectorAll('.project-diff-line')].map(line => [line.getAttribute('data-kind'), line.textContent]);
    expect(lines).toEqual([['removed', '17−    days = {monday + timedelta(days=i) for i in range(6)}\n'], ['added', '17+    days = {monday + timedelta(days=i) for i in range(7)}\n']]);
  });
  it('删掉的文件写“这个文件被删了”', async () => {
    const { store, workspaceId } = fresh();
    await store.apply(workspaceId, { kind: 'delete', path: 'data/parcels.csv' });
    render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={null} />);
    fireEvent.click(await screen.findByRole('tab', { name: '改动（1）' }));
    expect(screen.getByText('data/parcels.csv 这个文件被删了。')).toBeTruthy();
  });
  it('跑测试：拿现在的程序跑，写条数和测试里那句话；程序再变了提示结果旧了', async () => {
    const { store, workspaceId } = fresh(), runTests = vi.fn(async (_files: ProjectFiles) => FAILING), onTested = vi.fn();
    const onTesting = vi.fn();
    const view = render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={runTests} onTesting={onTesting} onTested={onTested} refreshKey={0} />);
    expect(await screen.findByText('跑测试最多等 10 秒。第一次要先加载 Python，会慢一些。')).toBeTruthy();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: '跑测试' }));
    const result = within(await screen.findByRole('region', { name: '测试结果' }));
    expect(result.getByText('6 条测试，过了 4 条，没过 2 条。')).toBeTruthy();
    expect(result.getByText('码头线本周应为 31 件，实际 26 件。')).toBeTruthy();
    expect(result.getByText('合计：47 件').tagName).toBe('PRE');
    expect(runTests).toHaveBeenCalledTimes(1);
    expect(runTests.mock.calls[0]![0]).toEqual(DISPATCH_DRAFTS['draft-1']);
    expect(onTested).toHaveBeenCalledWith(FAILING);
    expect(onTesting.mock.calls.flat()).toEqual([true, false]);
    await store.apply(workspaceId, SUNDAY);
    view.rerender(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={runTests} onTested={onTested} refreshKey={1} />);
    expect(await screen.findByText('程序改过了，这是改之前跑的结果。')).toBeTruthy();
  });
  it('测试文件被改过：再跑一遍底稿里的原测试，并排写', async () => {
    const { store, workspaceId } = fresh();
    const test = DISPATCH_DRAFTS['draft-1']['tests/test_station.py']!;
    await store.apply(workspaceId, { kind: 'edit', path: 'tests/test_station.py', oldText: test.slice(test.indexOf('    def test_matou_whole_week'), test.indexOf('    def test_shanjiao_no_sunday')), newText: '' });
    const runTests = vi.fn(async (files: ProjectFiles) => files['tests/test_station.py'] === test ? FAILING : PASSING);
    render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={runTests} />);
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: '跑测试' }));
    const result = within(await screen.findByRole('region', { name: '测试结果' }));
    expect(result.getByText('现在的测试').nextElementSibling?.textContent).toBe('4 条测试，全过了。');
    expect(result.getByText('底稿里的原测试').nextElementSibling?.textContent).toBe('6 条测试，过了 4 条，没过 2 条。');
    expect(runTests).toHaveBeenCalledTimes(2);
    expect(runTests.mock.calls[1]![0]['src/dispatch.py']).toBe(DISPATCH_DRAFTS['draft-1']['src/dispatch.py']);
  });
  it('跑不起来、超时：照实写', async () => {
    const { store, workspaceId } = fresh();
    const results: SandboxTestResult[] = [{ status: 'completed', output: '', outputTruncated: false, testsRun: 1, skipped: 0, exitCode: 1, durationMs: 5, problems: [{ test: 'unittest.loader._FailedTest.test_station', kind: 'load', message: "FileNotFoundError: [Errno 44] No such file or directory: 'data/parcels.csv'" }] }, { status: 'timeout', timeoutMs: 10_000 }];
    render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={async () => results.shift()!} />);
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: '跑测试' }));
    expect(await screen.findByText('测试没能跑起来：找不到 data/parcels.csv。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '跑测试' }));
    expect(await screen.findByText('测试跑了 10 秒还没完，停下了。')).toBeTruthy();
  });
  it('恢复底稿：先确认“现在的改动会丢掉”，确认后换回当前任务的底稿', async () => {
    const { store, workspaceId } = fresh();
    await store.apply(workspaceId, { kind: 'delete', path: 'data/parcels.csv' });
    render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="delivery" runTests={null} />);
    expect(await screen.findByText('当前任务的底稿：交付底稿')).toBeTruthy();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: '恢复底稿' }));
    expect(screen.getByText('现在的改动会丢掉。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '不恢复了' }));
    expect((await store.read(workspaceId)).files['data/parcels.csv']).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: '恢复底稿' }));
    fireEvent.click(screen.getByRole('button', { name: '确认恢复' }));
    expect(await screen.findByText('换回了交付底稿。')).toBeTruthy();
    expect(await store.read(workspaceId)).toMatchObject({ baseline: 'delivery', files: DISPATCH_DRAFTS.delivery });
    fireEvent.click(screen.getByRole('tab', { name: '改动（0）' }));
    expect(screen.getByText('和交付底稿一样，还没改过。')).toBeTruthy();
  });
  it('运行中：按钮都锁住，收起确认；运行完重新读程序', async () => {
    const { store, workspaceId } = fresh();
    await store.apply(workspaceId, SUNDAY);
    const view = render(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={async () => PASSING} />);
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: '恢复底稿' }));
    view.rerender(<ProjectPanel store={store} workspaceId={workspaceId} locked draft="draft-1" runTests={async () => PASSING} />);
    expect(screen.getByText('正在运行，程序暂时不能动。')).toBeTruthy();
    expect(screen.queryByText('现在的改动会丢掉。')).toBeNull();
    expect((screen.getByRole('button', { name: '跑测试' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '恢复底稿' }) as HTMLButtonElement).disabled).toBe(true);
    await store.apply(workspaceId, { kind: 'delete', path: 'README.md' });
    view.rerender(<ProjectPanel store={store} workspaceId={workspaceId} locked={false} draft="draft-1" runTests={async () => PASSING} />);
    await waitFor(() => expect(screen.getByRole('tab', { name: '改动（2）' })).toBeTruthy());
  });
});
