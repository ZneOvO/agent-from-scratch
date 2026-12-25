// @vitest-environment jsdom
// 画布关的引导里模块的两种步骤：收成模块、进到模块里。各关还没用上，这里自备几步，走法照第二关任务 4、第三关任务 1。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import type { CanvasGraph, EditorGroup, ModuleKind } from '@agent-learning/contracts';
import { demoGraph } from '../../demo/graphs';
import { collectModule, moduleGroup, releaseModule } from '../../editor/groups';
import type { CanvasTransactionHandle } from '../../editor/sharedcanvas';
import { guidedLevel } from './index';
import { GUIDE_START, guideProgress, guideView, moduleStep, withGuide } from './guide';
import type { GuidedLevel, GuideHelp, GuideSituation, GuideStep } from './guide';
import { layerCall, stepLayer, stepSpot } from './spotlight';
import { useStepHelp } from './use-step-help';
import type { StepHelpInput } from './use-step-help';

afterEach(cleanup);
const graph = demoGraph('compose-messages'), id = (kind: string, from: CanvasGraph = graph) => from.nodes.find(node => node.kind === kind)!.id;
const FOUR = ['system.prompt', 'input.history', 'input.current', 'messages.build'].map(kind => id(kind));
const collected = collectModule({ graph, groups: [] }, FOUR).groups;
const step = (help: GuideHelp): GuideStep => ({ id: help.does, text: '', hint: '', help, done: () => false });
const steps: readonly GuideStep[] = [
  { id: 'collect', text: '把备消息的四样收成一个模块', hint: '', ...moduleStep({ does: 'collect', module: 'context' }) },
  { id: 'visit', text: '双击“上下文组装”，进去看看，再回来', hint: '', ...moduleStep({ does: 'enter', module: 'context', back: true }) },
  { id: 'finish', text: '收好信', hint: '', help: { does: 'finish' }, done: now => now.finished },
];
const given = guidedLevel('compose-messages')!, level: GuidedLevel = { ...given, repairs: [], tasks: [{ ...given.tasks[0]!, steps }] };
const situation = (change: Partial<GuideSituation> = {}): GuideSituation => ({ graph, connected: true, hired: true, inspected: null, passed: false, finished: false, system: '', staff: '', history: 0, tried: [], tool: false, groups: [], grouped: false, ...change } as GuideSituation);
const at = (change: Partial<GuideSituation>) => { const view = guideView(level, GUIDE_START, situation(change)); return view.steps[view.at]?.step.id ?? 'done'; };

describe('打勾', () => {
  it('收好了打勾，进去还不算，出来了才往下走', () => {
    expect(at({})).toBe('collect'); expect(at({ groups: collected })).toBe('visit');
    expect(at({ groups: collected, seen: ['entered:context'] })).toBe('visit'); expect(at({ groups: collected, seen: ['entered:context', 'left:context'] })).toBe('finish');
  });
  it('拆开以后不催他再收，也不拦着他往下走；还没收过就拆不了，仍旧停在第一步', () => {
    expect(at({ groups: releaseModule({ graph, groups: collected }, 'context'), seen: ['collected:context'] })).toBe('finish'); expect(at({ groups: [], seen: [] })).toBe('collect');
  });
  it('别的模块收着、进过，都不算这一步的', () => { expect(at({ groups: collected, seen: ['entered:tools', 'left:tools'] })).toBe('visit'); });
  it('记下的几样跟着进度存，读回来还在；认不得的丢掉', () => {
    const saved = withGuide({}, { ...GUIDE_START, seen: ['collected:context', 'entered:context'] });
    expect(guideProgress(saved, 1).seen).toEqual(['collected:context', 'entered:context']);
  });
});

describe('在哪一层动手', () => {
  const sight = (groups: readonly EditorGroup[], marks: string[] = []) => ({ groups, marks });
  it('要改的卡在模块里：人在外面圈模块，进去了照常圈那张卡', () => {
    const write = step({ does: 'write', kind: 'system.prompt', text: '' });
    expect(stepLayer(write, graph, sight(collected))).toBe('context'); expect(stepSpot(write)!.kind).toBe('system.prompt');
    expect(layerCall(write, graph, sight(collected), null)).toEqual({ nodeId: 'module-context', label: '双击进去' }); expect(layerCall(write, graph, sight(collected), 'context')).toBeNull();
    expect(layerCall(write, graph, sight([]), null)).toBeNull();
  });
  it('要改的卡在外面，人在模块里：圈“回到上一层”；不用动画布的步骤不圈', () => {
    expect(layerCall(step({ does: 'open', kind: 'llm.call', tab: 'latest' }), graph, sight(collected), 'context')?.label).toBe('点这里，回到外面');
    expect(layerCall(step({ does: 'run' }), graph, sight(collected), 'context')).toBeNull(); expect(layerCall(undefined, graph, sight(collected), 'context')).toBeNull();
  });
  it('进去看过了，就圈着叫他出来', () => {
    expect(layerCall(steps[1], graph, sight(collected), null)?.label).toBe('双击进去'); expect(layerCall(steps[1], graph, sight(collected, ['entered:context']), 'context')?.label).toBe('点这里，回到外面');
  });
});

describe('帮我做这一步', () => {
  /** 画布的假句柄：只记先后，进出照真的来。 */
  const setup = (help: GuideHelp, groups: readonly EditorGroup[], { marks = [] as string[], from = graph, inside = null as ModuleKind | null, plain = false } = {}) => {
    const calls: string[] = []; let where = inside, now = groups;
    const old = { add: (kind: string) => { calls.push(`拿 ${kind}`); }, connect: (a: { nodeId: string }, b: { nodeId: string }) => { calls.push(`接 ${a.nodeId} ${b.nodeId}`); return true; }, commit: () => { calls.push('改'); }, groups: () => now, openGroup: () => undefined };
    const modules = { enterModule: (module: ModuleKind, node?: string) => { if (!moduleGroup(now, module)) return false; where = module; calls.push(`进 ${module}${node ? ` ${node}` : ''}`); return true; }, leaveModule: () => { where = null; calls.push('出'); }, currentModule: () => where, collectModule: (ids: readonly string[]) => { const { groups: next, result } = collectModule({ graph: from, groups: now }, ids); now = next; calls.push('收'); return result; } };
    const canvas = { current: { ...old, ...plain ? {} : modules } as unknown as CanvasTransactionHandle };
    const input: StepHelpInput = { step: step(help), graph: from, sight: { groups, marks }, root: { current: null }, canvas, blocked: false, loose: null, staff: '', open: node => { calls.push(`打开 ${node}`); }, hire: vi.fn(), start: vi.fn(), finish: vi.fn(), remember: vi.fn(), results: vi.fn(), read: null, defineTool: vi.fn(), settle: run => run(), wrote: node => { calls.push(`写好 ${node}`); } };
    const hook = renderHook(() => useStepHelp(input)); hook.result.current!.run();
    return { calls, groups: () => now };
  };
  it('收成模块、进到模块里、再出来，都会做', () => {
    const page = setup({ does: 'collect', module: 'context' }, []); expect(page.calls).toEqual(['收']); expect(moduleGroup(page.groups(), 'context')?.nodeIds.slice().sort()).toEqual([...FOUR].sort());
    expect(setup({ does: 'enter', module: 'context', back: true }, collected).calls).toEqual(['进 context']);
    expect(setup({ does: 'enter', module: 'context', back: true }, collected, { marks: ['entered:context'], inside: 'context' }).calls).toEqual(['出']);
  });
  it('要动的卡在模块里，先进去、停在那张，再动手；在外面，先出来', () => {
    expect(setup({ does: 'write', kind: 'system.prompt', text: '新的' }, collected).calls).toEqual([`进 context ${id('system.prompt')}`, '改', `写好 ${id('system.prompt')}`]);
    expect(setup({ does: 'open', kind: 'llm.call', tab: 'latest' }, collected, { inside: 'context' }).calls).toEqual(['出', `打开 ${id('llm.call')}`]);
  });
  it('接线：两头都在模块里就进去接，跨着接的在外面接', () => {
    const wire = (from: [string, string], to: [string, string]) => ({ does: 'wire', wire: { from: { kind: from[0], port: from[1] }, to: { kind: to[0], port: to[1] } } }) as GuideHelp;
    expect(setup(wire(['input.history', 'messages'], ['messages.build', 'history']), collected).calls).toEqual([`进 context ${id('messages.build')}`, `接 ${id('input.history')} ${id('messages.build')}`]);
    expect(setup(wire(['messages.build', 'messages'], ['llm.call', 'messages']), collected, { inside: 'context' }).calls).toEqual(['出', `接 ${id('messages.build')} ${id('llm.call')}`]);
  });
  it('没收着模块、画布还没有模块这一套，照老样子做', () => {
    const write: GuideHelp = { does: 'write', kind: 'system.prompt', text: '新的' }, plainly = ['改', `写好 ${id('system.prompt')}`];
    expect(setup(write, []).calls).toEqual(plainly); expect(setup(write, collected, { plain: true }).calls).toEqual(plainly);
  });
});
