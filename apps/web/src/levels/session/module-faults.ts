// 点了运行，错的那根线在模块外面：标在模块卡的那个口上，说清到外面接到哪，不把人带到里面去。
// 编译只看卡接卡，报的是模块里面那张卡。这里照画布上里外两段线看（packages/levels/src/module-wires.ts），错的到底是哪一段。
// 规矩只有一条：每个模块的执行口，外面接到哪是固定的。数据的口接错了类型就接不上，只会漏接。
import type { CanvasEndpoint, CanvasGraph, CanvasModule, ModuleKind } from '@agent-learning/contracts';
import { MODULES, moduleCardId, moduleOfCard, modulePort } from '../../../../../packages/levels/src/modules';
import { moduleHolding, moduleWires, openModulePorts } from '../../../../../packages/levels/src/module-wires';
import { componentTitle, portName } from '../../editor/sharedcanvas/visual-model';
import type { WiringProblem } from './wiring-problems';

interface Partner { readonly kind: string; readonly port: string }
const AGAIN: Partner = { kind: 'history.loop', port: 'repeat' };
/** 每个模块的执行口，外面接哪张卡的哪个口。 */
const OUTSIDE: Readonly<Partial<Record<ModuleKind, Readonly<Record<string, Partner>>>>> = {
  tools: { enter: { kind: 'branch.tools', port: 'true' }, again: AGAIN },
  answer: { enter: { kind: 'branch.tools', port: 'false' }, again: AGAIN, done: { kind: 'output', port: 'enter' } },
  compaction: { enter: { kind: 'history.loop', port: 'next' }, under: { kind: 'llm.call', port: 'enter' }, done: AGAIN },
};
/** 主干上固定的几张。外面还夹着别的卡的，是学习者自己的接法，管不管用由编译说，这里不判。 */
const TRUNK: readonly string[] = ['history.loop', 'llm.call', 'branch.tools', 'output'];
const PLAIN: readonly string[] = ['history.loop', 'llm.call', 'output'];
const same = (a: CanvasEndpoint, b: CanvasEndpoint) => a.nodeId === b.nodeId && a.port === b.port;
/** “循环历史的‘再次执行’”。英文名字两边空一格。 */
const cardPort = (kind: string, port: string) => { const title = componentTitle(kind); return `${PLAIN.includes(kind) ? /^\w/.test(title) ? ` ${title} ` : title : `“${title}”`}的“${portName(kind, port)}”`; };

/** 画布上看得见的一头怎么说：模块的口，在外面带上模块的名字，进到里面（inside）就只有口的名字；卡带上卡的名字。 */
export function endText(graph: CanvasGraph, { nodeId, port }: CanvasEndpoint, inside: ModuleKind | null): string {
  const module = moduleOfCard(nodeId); if (!module) return cardPort(graph.nodes.find(node => node.id === nodeId)!.kind, port).trim();
  const name = `“${modulePort(module, port)!.name}”`; return inside === null ? `“${MODULES[module].name}”的${name}` : name;
}
/** 压缩完没有转回去，为什么不行。kind 是它走到了哪种卡。 */
export const whyBack = (kind: string | undefined): string => kind === 'history.loop' ? '“进入”是从头开始。' : kind === 'llm.call' || kind === 'context.check' ? '她要从循环历史拿换好的。' : kind === 'output' ? '她还没回信。' : '换好了要再转一圈。';
/** “检查用量”接在了转回去之前，为什么不行。 */
export const TOO_EARLY = '放在这里，这一圈新添的还没接进循环历史。';

export interface ModuleFaults {
  /** 这张卡的这个口，画布上接着线，方案里却没有：差的那一头在模块的哪个口上。不是这样的是 undefined。 */
  half(nodeId: string, port: string): WiringProblem | undefined;
  /** 外面哪几根执行线接错了地方。unreachable 是走不到的几张；early 是压缩得太早的“检查用量”。 */
  astray(unreachable: ReadonlySet<string>, early?: string): WiringProblem[];
}
/** graph 是画布上的图，groups 是收着的模块。 */
export function moduleFaults(graph: CanvasGraph, groups: readonly CanvasModule[]): ModuleFaults {
  const board = { graph, groups }, { wires } = moduleWires(board), open = openModulePorts(board), kinds = new Map(graph.nodes.map(node => [node.id, node.kind]));
  const fault = (module: ModuleKind, port: string, message: string): WiringProblem => ({ nodeId: moduleCardId(module), port, message });
  const fits = (end: CanvasEndpoint, partner: Partner) => kinds.get(end.nodeId) === partner.kind && end.port === partner.port;
  const named = (end: CanvasEndpoint) => { const module = moduleOfCard(end.nodeId); return module ? `“${MODULES[module].name}”的“${modulePort(module, end.port)!.name}”` : cardPort(kinds.get(end.nodeId)!, end.port); };
  // 主干上记模型说的话的那张“更新本轮上下文”，也是固定的。
  const fixed = ({ nodeId }: CanvasEndpoint) => moduleOfCard(nodeId) !== undefined || TRUNK.includes(kinds.get(nodeId)!) || graph.edges.some(edge => edge.to.nodeId === nodeId && edge.to.port === 'content' && edge.from.port === 'response');
  /** 从口出去接错了：为什么不行。 */
  const why = (module: ModuleKind, port: string, to: CanvasEndpoint): string => {
    if (module === 'compaction' && port === 'done') return whyBack(kinds.get(to.nodeId));
    const went = `“${modulePort(module, port)!.name}”接到了${named(to)}`;
    return port === 'again' ? `${went}，新添的几条没人收走。` : port === 'under' ? `${went}。没超过，照常叫她：` : `${went}。办完了，把回信寄出去：`;
  };
  return {
    half(nodeId, port) {
      const seen = new Set<string>();
      for (let end: CanvasEndpoint = { nodeId, port }; ;) {
        const wire = wires.find(item => !item.edges.length && !seen.has(item.id) && (same(item.from, end) || same(item.to, end)));
        if (!wire) return undefined;
        seen.add(wire.id); end = same(wire.from, end) ? wire.to : wire.from;
        const gap = open.find(item => same({ nodeId: moduleCardId(item.module), port: item.port.id }, end));
        if (gap) return { ...fault(gap.module, gap.port.id, gap.text), ...(gap.missing === 'inside' ? { missing: 'inside' as const } : {}) };
      }
    },
    astray(unreachable, early) {
      const outside = wires.filter(wire => wire.kind === 'control' && wire.inside === null);
      const out = groups.flatMap(({ module }) => Object.entries(OUTSIDE[module] ?? {}).flatMap(([port, partner]) => {
        const wire = outside.find(item => item.edges.length && same(item.from, { nodeId: moduleCardId(module), port }));
        if (!wire || !fixed(wire.to) || fits(wire.to, partner)) return [];
        const direct = module === 'compaction' && port === 'done';
        return [{ from: wire.id, fault: fault(module, port, `${why(module, port, wire.to)}到外面，把${direct ? `“${modulePort(module, port)!.name}”` : '它'}接到${cardPort(partner.kind, partner.port)}。`) }];
      })), blamed = new Set(out.map(item => item.from));
      const into = groups.flatMap(({ module, nodeIds }) => {
        const partner = OUTSIDE[module]?.enter, late = early !== undefined && nodeIds.includes(early); if (!partner || !late && !nodeIds.some(id => unreachable.has(id))) return [];
        const sources = outside.filter(item => same(item.to, { nodeId: moduleCardId(module), port: 'enter' })), from = cardPort(partner.kind, partner.port).trim(), reason = late ? TOO_EARLY : '现在走不到这里。';
        if (!sources.some(item => fits(item.from, partner))) return [fault(module, 'enter', `${reason}到外面，把${from}接到“进入”。`)];
        // 该接的接着，还多接了一根：那一根要是从别的模块出来的，已经标在那边了。
        return late && sources.some(item => !fits(item.from, partner) && !blamed.has(item.id)) ? [fault(module, 'enter', `${reason}到外面，“进入”只留${from}那一根。`)] : [];
      });
      return [...out.map(item => item.fault), ...into];
    },
  };
}
/** 这张卡收在哪个模块里：里面看得见的口叫什么，话就怎么说。 */
export const collected = (groups: readonly CanvasModule[], nodeId: string): boolean => moduleHolding(groups, nodeId) !== null;
