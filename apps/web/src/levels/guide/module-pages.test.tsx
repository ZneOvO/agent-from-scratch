// @vitest-environment jsdom
// 模块的介绍页什么时候弹、写了什么；进过、出来过怎么记进进度。
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { CanvasGraph, CanvasModule, ModuleKind } from '@agent-learning/contracts';
import { MODULE_KINDS } from '@agent-learning/contracts';
import { modulePorts, MODULES } from '../../../../../packages/levels/src/modules';
import { demoGraph } from '../../demo/graphs';
import { collectModule } from '../../editor/modules';
import { componentTitle } from '../../editor/sharedcanvas/visual-model';
import { ComponentIntroPage, teachingIntroPorts } from './ComponentIntro';
import { ModuleIntroPage, useModuleIntros } from './ModuleIntro';
import { MODULE_INTROS, MODULE_LOOKUP, MODULES_MET_KEY } from './module-intros';
import type { ModuleHelp, ModuleMark } from './module-steps';
import { useModuleMarks } from './use-module-marks';

beforeEach(() => localStorage.clear()); afterEach(cleanup);
const graph = demoGraph('compose-messages'), ids = (from: CanvasGraph, ...kinds: string[]) => kinds.map(kind => from.nodes.find(node => node.kind === kind)!.id);
const collected = collectModule({ graph, groups: [] }, ids(graph, 'system.prompt', 'input.history', 'input.current', 'messages.build')).groups;

it('示意图右边那排口紧挨着卡：组件介绍、模块介绍都没有列表的左边距，正文里的列表照旧有', () => {
  const style = document.createElement('style'); style.textContent = readFileSync('apps/web/src/levels/guide/component-intro.css', 'utf8').replace(/\/\*[\s\S]*?\*\//gu, ''); document.head.append(style);
  // jsdom 不比优先级，只认最后一条，所以自己比：类、属性一个算一百，标签一个算一。
  const weight = (selector: string) => (selector.match(/\.[\w-]+|\[[^\]]+\]/gu)?.length ?? 0) * 100 + (selector.match(/(?:^|\s)[a-z]/gu)?.length ?? 0), rules = ([...style.sheet!.cssRules] as CSSStyleRule[]).filter(rule => rule.selectorText && rule.style.paddingLeft);
  const pads = (selector: string) => [...document.querySelectorAll(selector)].map(list => rules.filter(rule => list.matches(rule.selectorText)).reduce((best, rule) => weight(rule.selectorText) >= weight(best.selectorText) ? rule : best).style.paddingLeft);
  try {
    render(<><ComponentIntroPage kind="branch.tools" ports={teachingIntroPorts('branch.tools', 5)} /><ModuleIntroPage module="tools" ports={modulePorts('tools', { level: 5, round: 2 })} kinds={['tools.execute']} /></>);
    expect(pads('.intro-ports')).toEqual(['0px', '0px', '0px', '0px']); expect(pads('.intro-columns ul')[0]).toBe('18px');
  } finally { style.remove(); }
});

describe('模块的介绍页', () => {
  const Page = ({ groups, ready = true, documentKey = 'a', from = graph }: { groups: readonly CanvasModule[]; ready?: boolean; documentKey?: string; from?: CanvasGraph }) => { const { dialog, open } = useModuleIntros({ documentKey, graph: from, groups, ready, ports: module => modulePorts(module, { level: 2, round: 4 }) }); return <main data-open={open}>{dialog}</main>; };
  it('收成的时候弹一次：管什么、输入、输出、里面有哪几样；关掉以后撤销、再收，都不再弹', () => {
    const view = render(<Page groups={[]} />); expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(<Page groups={collected} />);
    const page = screen.getByRole('dialog', { name: /上下文组装/u }).textContent!;
    for (const text of ['新模块', '管什么', '输入什么', '没有输入', '输出什么', '消息列表', '里面有哪几样', ...['system.prompt', 'input.history', 'input.current', 'messages.build'].map(componentTitle)]) expect(page).toContain(text);
    fireEvent.click(screen.getByRole('button', { name: '知道了' })); expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(<Page groups={[]} />); view.rerender(<Page groups={collected} />); expect(screen.queryByRole('dialog')).toBeNull();
    // 刷新页面也不再弹。
    view.unmount(); const again = render(<Page groups={[]} />); again.rerender(<Page groups={collected} />); expect(screen.queryByRole('dialog')).toBeNull(); expect(localStorage.getItem(MODULES_MET_KEY)).toContain('context');
  });
  it('一打开就收着的、从上一关带过来的，不弹；别的弹窗开着，等它关了再弹', () => {
    const view = render(<Page groups={collected} />); expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(<Page groups={[]} documentKey="b" />); view.rerender(<Page groups={collected} documentKey="c" />); expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(<Page groups={[]} documentKey="c" />); view.rerender(<Page groups={collected} documentKey="c" ready={false} />); expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(<Page groups={collected} documentKey="c" />); expect(screen.getByRole('dialog')).toBeTruthy();
  });
  it.each([['answer', ['办完', '再转一圈']], ['compaction', ['压缩完', '没超过']]] as const)('%s 的示意图和说明沿用画布的出口顺序', (module, names) => {
    const { container } = render(<ModuleIntroPage module={module} ports={modulePorts(module, { level: 6, round: 4 })} kinds={[]} />);
    const labels = (selector: string) => [...container.querySelectorAll(selector)].map(item => item.textContent);
    expect(labels('.intro-ports[data-side="out"] li')).toEqual(names);
    expect(labels('.intro-columns section:last-child li strong')).toEqual(names);
  });
  it('四个模块都写了：每个口都有一句，不多不少；第五关前“工具执行”没有原始响应', () => {
    for (const module of MODULE_KINDS) {
      const ports = modulePorts(module, { level: 9, round: 1 }), intro = MODULE_INTROS[module];
      expect([...intro.takes, ...intro.gives].map(item => item.port).sort(), module).toEqual(ports.map(port => port.id).sort()); expect(Boolean(intro.takesNone), module).toBe(!ports.some(port => port.direction === 'input'));
    }
    const page = (round: number, level: number) => { cleanup(); return render(<ModuleIntroPage module="tools" ports={modulePorts('tools', { level, round })} kinds={['tools.execute', 'round.append', 'round.append']} />).container.textContent!; };
    expect(page(3, 4)).not.toContain('原始响应'); expect(page(2, 5)).toContain('原始响应'); expect(page(2, 5)).toContain(`${componentTitle('round.append')}（2 张）`); expect(document.querySelector('.canvas-folder')!.getAttribute('title')).toBe(MODULES.tools.line);
    // 中间那张和画布上的模块卡是同一张脸：深色标题条、几样、一排小图标，不再按模块上颜色。
    expect(document.querySelector('.canvas-folder-title')!.textContent).toBe('工具执行3 样'); expect(document.querySelectorAll('.canvas-folder-icons > span')).toHaveLength(3); expect(document.querySelector('.intro-specimen')!.hasAttribute('data-tone')).toBe(false);
  });
  it('写给学习者的字：一句不超过 40 个字（随手查那一条照任务书的原文），不出现换掉的说法', () => {
    const texts = [MODULE_LOOKUP.text, ...Object.values(MODULE_INTROS).flatMap(({ does, takes, gives, takesNone }) => [does, takesNone ?? '', ...[...takes, ...gives].map(item => item.text)])];
    for (const text of texts) { if (text !== MODULE_LOOKUP.text) for (const line of text.split(/[。\n]/u)) expect(line.length, line).toBeLessThanOrEqual(40); expect(text).not.toMatch(/合成一组|收进这一组|叠好的消息|展开|折叠/u); }
  });
});

describe('进过、出来过', () => {
  const task: ModuleHelp[] = [{ does: 'collect', module: 'context' }, { does: 'enter', module: 'context', back: true }];
  const setup = (writable = () => true) => {
    let marks: string[] = []; const save = vi.fn((next: readonly ModuleMark[]) => { if (writable()) marks = [...new Set([...marks, ...next])]; });
    const Page = ({ groups, inside = null, name = 'one' }: { groups: readonly CanvasModule[]; inside?: ModuleKind | null; name?: string }) => { useModuleMarks({ task: name, steps: task, sight: { groups, marks }, inside, save }); return null; };
    return { Page, save, marks: () => marks, clear: () => { marks = []; } };
  };
  it('进去、出来，一样一样记；收没收成看画布，不记；没有新的就不存', () => {
    const { Page, save, marks } = setup(), view = render(<Page groups={[]} />); expect(save).not.toHaveBeenCalled();
    view.rerender(<Page groups={collected} />); expect(save).not.toHaveBeenCalled();
    view.rerender(<Page groups={collected} inside="context" />); expect(marks()).toEqual(['entered:context']);
    view.rerender(<Page groups={collected} />); expect(marks()).toEqual(['entered:context', 'left:context']);
    save.mockClear(); view.rerender(<Page groups={collected} />); expect(save).not.toHaveBeenCalled();
  });
  it('运行中存不进去，跑完补上；换了任务从头记，上一个任务的不带过来', () => {
    let running = true; const { Page, marks, clear } = setup(() => !running), view = render(<Page groups={collected} />);
    view.rerender(<Page groups={collected} inside="context" />); view.rerender(<Page groups={collected} />); expect(marks()).toEqual([]);
    running = false; view.rerender(<Page groups={collected} />); expect(marks()).toEqual(['entered:context', 'left:context']);
    clear(); view.rerender(<Page groups={collected} name="two" />); expect(marks()).toEqual([]);
  });
});
