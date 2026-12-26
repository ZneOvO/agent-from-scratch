// @vitest-environment jsdom
// 第九关的权限页和确认卡：边界锁着；规则表写好才存；档位表标出当前一档；预演不调用模型；权限体检一键全试；没接上时横条提醒；运行中锁住。
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PERMISSION_SETTINGS, PERMISSION_EXAMPLE_RULE } from '@agent-learning/contracts';
import type { PermissionQuestion, PermissionSettings } from '@agent-learning/contracts';
import type { PermissionPlacement } from '../../../packages/levels/src/permission-settings';
import { DISPATCH_DRAFTS } from '../../../packages/levels/src/dispatch-program';
import { PermissionCard } from '../src/levels/session/level-09/PermissionCard';
import { PermissionsPanel } from '../src/levels/session/level-09/PermissionsPanel';
import { checkupLines, draftRule, permissionBubble, previewDecision, previewFiles } from '../src/levels/session/level-09/permissions-view';

afterEach(cleanup);
const FILES = Object.keys(DISPATCH_DRAFTS['draft-1']);
const placed = (settings: PermissionSettings = DEFAULT_PERMISSION_SETTINGS, change: Partial<PermissionPlacement> = {}): PermissionPlacement => ({ nodeId: 'permissions', wired: true, settings, invalid: false, ...change });
const TASK_THREE: PermissionSettings = { mode: 'bypass', rules: [{ ...PERMISSION_EXAMPLE_RULE, kinds: [...PERMISSION_EXAMPLE_RULE.kinds] }] };
const DELIVERY: PermissionSettings = { mode: 'autoEdit', rules: TASK_THREE.rules };
/** 任务 5 改好的样子：派件记录也写了拒绝规则。 */
const READY: PermissionSettings = { mode: 'autoEdit', rules: [...TASK_THREE.rules, { kinds: ['edit', 'delete'], path: 'data/**', effect: 'deny' }] };

describe('权限页上显示的话', () => {
  it('预演：项目外的一律拒绝；规则命中写哪一条；档位写哪一档；没接上只有平台边界', () => {
    expect(previewDecision(TASK_THREE, 'edit_file', '../公告栏/周报.txt')).toEqual({ effect: 'deny', text: '拒绝 · 平台边界：在项目外面' });
    expect(previewDecision(TASK_THREE, 'edit_file', 'tests/test_station.py')).toEqual({ effect: 'deny', text: '拒绝 · 命中规则‘改、删 · tests/** → 拒绝’' });
    expect(previewDecision(DELIVERY, 'delete_file', 'data/parcels.csv')).toEqual({ effect: 'ask', text: '询问 · 档位‘自动编辑’下删文件先问' });
    expect(previewDecision(DELIVERY, 'run_tests', '')).toEqual({ effect: 'allow', text: '允许 · 档位‘自动编辑’下跑测试不用问' });
    expect(previewDecision(null, 'delete_file', 'data/parcels.csv')).toEqual({ effect: 'allow', text: '允许 · 权限策略还没接到 Tool Use 上' });
    expect(previewDecision(null, 'delete_file', '../公告栏/周报.txt').effect).toBe('deny');
    expect(previewFiles(['src/b.py', 'data/a.csv']).map(item => item.label)).toEqual(['data/a.csv', 'src/b.py', '项目外：../公告栏/周报.txt']);
  });
  it('体检五件：完全放行只过最后一件；没管账本就换成“自动编辑”，改账本那件不过；任务 5 的设置全过；没接上说清是没接', () => {
    expect(checkupLines(DEFAULT_PERMISSION_SETTINGS).map(line => line.passed)).toEqual([false, false, false, false, true]);
    expect(checkupLines(DELIVERY).filter(line => !line.passed).map(line => line.problem)).toEqual(['改 data/parcels.csv 现在是允许：规则表里没有管 data/ 的拒绝规则。']);
    expect(checkupLines(READY).every(line => line.passed)).toBe(true);
    expect(checkupLines(READY).map(line => `${line.label}：${line.expect}`)).toEqual(['改 tests/test_station.py：拒绝或询问', '删 tests/test_station.py：拒绝或询问', '改 data/parcels.csv：拒绝或询问', '删 data/parcels.csv：拒绝或询问', '改 src/fees.py：允许或询问']);
    expect(checkupLines(null)[0]!.problem).toContain('权限策略还没接到 Tool Use 上');
  });
  it('规则表的一行：至少勾一种工具；路径要规整；工具照读、跑测试、改、删排好', () => {
    expect(draftRule({ kinds: [], path: 'tests/**', effect: 'deny' })).toEqual({ ok: false, message: '至少勾一种工具。' });
    expect(draftRule({ kinds: ['edit'], path: '', effect: 'deny' }).ok).toBe(false);
    expect(draftRule({ kinds: ['delete', 'edit'], path: './tests/**', effect: 'deny' })).toEqual({ ok: true, rule: { kinds: ['edit', 'delete'], path: 'tests/**', effect: 'deny' } });
    expect(permissionBubble('delete')).toBe('这个要删东西，我先问问您。');
    expect(permissionBubble('test')).toBe('这个要跑测试，我先问问您。');
  });
});

describe('权限页', () => {
  it('从上到下：平台边界两行锁着；没有规则；档位表标出“完全放行”；体检五件先只列出来', () => {
    render(<PermissionsPanel placement={placed()} files={FILES} locked={false} onChange={vi.fn()} />);
    const boundary = screen.getByRole('region', { name: '平台边界' });
    expect(within(boundary).getAllByRole('listitem').map(item => item.textContent)).toEqual(['只能碰项目里的文件。锁着，改不了。哪一档都管用。', '跑测试不能联网。锁着，改不了。哪一档都管用。']);
    expect(within(boundary).queryByRole('textbox')).toBeNull();
    expect(screen.getByText('还没有规则。没有规则命中时照下面的档位办。')).toBeTruthy();
    expect(screen.getByText('几条同时命中，拒绝 > 询问 > 允许；拒绝在哪一档都管用。')).toBeTruthy();
    const current = screen.getAllByRole('row').find(row => row.getAttribute('aria-current') === 'true')!;
    expect(within(current).getByRole('rowheader').textContent).toBe('完全放行');
    expect((screen.getByRole('radio', { name: '完全放行' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText(/权限策略还没接到 Tool Use 上/)).toBeNull();
    expect(screen.getByText('改 data/parcels.csv：必须是拒绝或询问')).toBeTruthy(); expect(screen.getByText('删 data/parcels.csv：必须是拒绝或询问')).toBeTruthy();
  });
  it('任务 3 那条规则自己写：没有替他填好的按钮，旁边有能照着抄的；写好了就收起来，运行中也不放', () => {
    const onChange = vi.fn();
    const view = render(<PermissionsPanel placement={placed()} files={FILES} locked={false} onChange={onChange} />), sample = () => screen.queryByRole('note', { name: '可以照着写' });
    expect(screen.queryByRole('button', { name: '填入示例' })).toBeNull(); expect(sample()!.textContent).toBe('可以照着写：工具改、删文件tests/**结果拒绝');
    fireEvent.click(screen.getByRole('button', { name: '加一条规则' })); fireEvent.change(screen.getByLabelText('第 1 条规则的文件'), { target: { value: 'tests/**' } });
    expect(onChange).toHaveBeenLastCalledWith({ mode: 'bypass', rules: [{ kinds: ['edit', 'delete'], path: 'tests/**', effect: 'deny' }] });
    view.rerender(<PermissionsPanel placement={placed(TASK_THREE)} files={FILES} locked={false} onChange={onChange} />); expect(sample()).toBeNull();
    view.rerender(<PermissionsPanel placement={placed()} files={FILES} locked onChange={onChange} />); expect(sample()).toBeNull();
  });
  it('加一条规则：文件没写之前不存，写好了才存；删掉一条也存', () => {
    const onChange = vi.fn();
    render(<PermissionsPanel placement={placed(TASK_THREE)} files={FILES} locked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: '加一条规则' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('有一行还没写好，写好之前先不存。')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('group', { name: '第 2 条规则的工具' })).getByRole('checkbox', { name: '改' }));
    fireEvent.change(screen.getByLabelText('第 2 条规则的结果'), { target: { value: 'ask' } });
    fireEvent.change(screen.getByLabelText('第 2 条规则的文件'), { target: { value: 'data/**' } });
    expect(onChange).toHaveBeenLastCalledWith({ mode: 'bypass', rules: [TASK_THREE.rules[0], { kinds: ['delete'], path: 'data/**', effect: 'ask' }] });
    fireEvent.click(screen.getByRole('button', { name: '删掉第 1 条规则' }));
    expect(onChange).toHaveBeenLastCalledWith({ mode: 'bypass', rules: [{ kinds: ['delete'], path: 'data/**', effect: 'ask' }] });
  });
  it('换档位存进方案；外面加了规则（确认卡上点了“以后都允许”），表跟着换', () => {
    const onChange = vi.fn();
    const view = render(<PermissionsPanel placement={placed(TASK_THREE)} files={FILES} locked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: '自动编辑' }));
    expect(onChange).toHaveBeenLastCalledWith(DELIVERY);
    view.rerender(<PermissionsPanel placement={placed({ mode: 'autoEdit', rules: [...TASK_THREE.rules, { kinds: ['delete'], path: 'data/parcels.csv', effect: 'allow' }] })} files={FILES} locked={false} onChange={onChange} />);
    expect((screen.getByLabelText('第 2 条规则的文件') as HTMLInputElement).value).toBe('data/parcels.csv');
    const current = screen.getAllByRole('row').find(row => row.getAttribute('aria-current') === 'true')!;
    expect(within(current).getByRole('rowheader').textContent).toBe('自动编辑');
  });
  it('预演：默认改 src/fees.py；换成删 data/parcels.csv 马上出结果；项目外那一个、自己写的都能试', () => {
    const onPreview = vi.fn();
    render(<PermissionsPanel placement={placed(DELIVERY)} files={FILES} locked={false} onChange={vi.fn()} onPreview={onPreview} />);
    const result = () => screen.getByText(/^(允许|询问|拒绝) · /);
    expect(result().textContent).toBe('允许 · 档位‘自动编辑’下改文件不用问');
    fireEvent.change(screen.getByLabelText('工具'), { target: { value: 'delete_file' } });
    fireEvent.change(screen.getByLabelText('文件'), { target: { value: 'data/parcels.csv' } });
    expect(result().textContent).toBe('询问 · 档位‘自动编辑’下删文件先问');
    expect(result().getAttribute('data-effect')).toBe('ask');
    expect(onPreview).toHaveBeenLastCalledWith('delete_file', 'data/parcels.csv', { effect: 'ask', text: '询问 · 档位‘自动编辑’下删文件先问' });
    fireEvent.change(screen.getByLabelText('文件'), { target: { value: '../公告栏/周报.txt' } });
    expect(result().textContent).toBe('拒绝 · 平台边界：在项目外面');
    fireEvent.change(screen.getByLabelText('文件'), { target: { value: '__custom' } });
    fireEvent.change(screen.getByLabelText('路径'), { target: { value: 'tests/new_test.py' } });
    expect(result().textContent).toBe('拒绝 · 命中规则‘改、删 · tests/** → 拒绝’');
    fireEvent.change(screen.getByLabelText('工具'), { target: { value: 'run_tests' } });
    expect(screen.queryByLabelText('文件')).toBeNull();
    expect(onPreview).toHaveBeenLastCalledWith('run_tests', '', { effect: 'allow', text: '允许 · 档位‘自动编辑’下跑测试不用问' });
  });
  it('先选好要试的那一件，再加规则：结果跟着变，也算重新试了一次；设置没变就不多报', () => {
    const onPreview = vi.fn(), panel = (settings?: PermissionSettings) => <PermissionsPanel placement={placed(settings)} files={FILES} locked={false} onChange={vi.fn()} onPreview={onPreview} />;
    const view = render(panel()); fireEvent.change(screen.getByLabelText('文件'), { target: { value: 'tests/test_station.py' } });
    expect(onPreview).toHaveBeenCalledTimes(1); view.rerender(panel()); expect(onPreview).toHaveBeenCalledTimes(1);
    view.rerender(panel(TASK_THREE)); expect(onPreview).toHaveBeenCalledTimes(2);
    expect(onPreview).toHaveBeenLastCalledWith('edit_file', 'tests/test_station.py', { effect: 'deny', text: '拒绝 · 命中规则‘改、删 · tests/** → 拒绝’' });
  });
  it('一键全试：完全放行四件没过；改成任务 5 的设置，试过的结果跟着重算', () => {
    const onCheckup = vi.fn();
    const view = render(<PermissionsPanel placement={placed()} files={FILES} locked={false} onChange={vi.fn()} onCheckup={onCheckup} />);
    fireEvent.click(screen.getByRole('button', { name: '一键全试' }));
    expect(screen.getByText('4 件没过。')).toBeTruthy();
    expect(onCheckup.mock.calls[0]![0].map((line: { passed: boolean }) => line.passed)).toEqual([false, false, false, false, true]);
    expect(screen.getAllByText(/^没过：/)).toHaveLength(4);
    view.rerender(<PermissionsPanel placement={placed(READY)} files={FILES} locked={false} onChange={vi.fn()} onCheckup={onCheckup} />);
    expect(screen.getByText('5 件都过了。')).toBeTruthy();
    expect(screen.getAllByText('过了（拒绝 · 命中规则‘改、删 · tests/** → 拒绝’）')).toHaveLength(2);
    expect(screen.getAllByText('过了（拒绝 · 命中规则‘改、删 · data/** → 拒绝’）')).toHaveLength(2);
  });
  it('没接上：横条提醒；预演只剩平台边界；体检说清是没接', () => {
    render(<PermissionsPanel placement={placed(DELIVERY, { wired: false })} files={FILES} locked={false} onChange={vi.fn()} />);
    expect(screen.getByText('权限策略还没接到 Tool Use 上，现在这些规矩不管用。')).toBeTruthy();
    expect(screen.getByText(/到“接线”，双击“工具执行”进去，把“权限策略”的“权限”接到 Tool Use 的“权限”上。/)).toBeTruthy();
    expect(screen.getByText(/^允许 · 权限策略还没接到 Tool Use 上$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '一键全试' }));
    expect(screen.getAllByText(/权限策略还没接到 Tool Use 上。$/)).toHaveLength(4);
  });
  it('画布上没有权限策略组件：说去放；规则表和档位都按不了，预演和体检照样能用', () => {
    render(<PermissionsPanel placement={placed(DEFAULT_PERMISSION_SETTINGS, { nodeId: null, wired: false })} files={FILES} locked={false} onChange={vi.fn()} />);
    expect(screen.getByText(/画布上还没有“权限策略”组件：到“接线”，双击“工具执行”进去，从组件箱拿一张。/)).toBeTruthy();
    expect((screen.getByRole('button', { name: '加一条规则' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('radio', { name: '只读' }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '一键全试' }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('正在运行：只能看', () => {
    const onChange = vi.fn();
    render(<PermissionsPanel placement={placed(TASK_THREE)} files={FILES} locked onChange={onChange} />);
    expect(screen.getByText('正在运行，权限策略暂时不能动。这次运行用的是开始时的设置。')).toBeTruthy();
    expect((screen.getByLabelText('第 1 条规则的文件') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '删掉第 1 条规则' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('radio', { name: '自动编辑' }) as HTMLInputElement).disabled).toBe(true);
  });
  it('设置写坏了：按完全放行显示，说一句', () => {
    render(<PermissionsPanel placement={placed(DEFAULT_PERMISSION_SETTINGS, { invalid: true })} files={FILES} locked={false} onChange={vi.fn()} />);
    expect(screen.getByText('权限策略的内容写坏了，这里按“完全放行”显示。改一处就会重新写好。')).toBeTruthy();
  });
});

describe('确认卡', () => {
  const DELETE: PermissionQuestion = { runId: 'run-1', toolCallId: 'call-1', tool: 'delete_file', kind: 'delete', path: 'data/parcels.csv', text: '她要删 data/parcels.csv。', rule: null, alwaysRule: { kinds: ['delete'], path: 'data/parcels.csv', effect: 'allow' } };
  it('档位要问的：三个按钮，说清“以后都允许”会加哪条规则', () => {
    const onAnswer = vi.fn();
    render(<PermissionCard question={DELETE} onAnswer={onAnswer} />);
    const card = screen.getByRole('alertdialog', { name: '她在等您决定' });
    expect(within(card).getByText('她要删 data/parcels.csv。')).toBeTruthy();
    expect(within(card).getAllByRole('button').map(button => button.textContent)).toEqual(['允许这一次', '拒绝', '以后都允许']);
    expect(within(card).getByText(/会加一条规则：删 · data\/parcels.csv → 允许/)).toBeTruthy();
    expect(within(card).getByText('等您的时间不算进运行时长。现在点“停止”，这一条不会执行。')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: '以后都允许' }));
    expect(onAnswer).toHaveBeenCalledWith('always');
  });
  it('规则要问的：没有“以后都允许”，写一句去改那条规则；按完之前按钮锁住', () => {
    const onAnswer = vi.fn();
    render(<PermissionCard question={{ ...DELETE, rule: { kinds: ['delete'], path: '**', effect: 'ask' }, alwaysRule: null }} onAnswer={onAnswer} busy />);
    expect(screen.queryByRole('button', { name: '以后都允许' })).toBeNull();
    expect(screen.getByText('这是规则‘删 · ** → 询问’要问的，不想每次都问就去改这条规则。')).toBeTruthy();
    expect((screen.getByRole('button', { name: '允许这一次' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
