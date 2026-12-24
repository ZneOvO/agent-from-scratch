// 看方案里谁接着谁的几个小工具。session-roles.ts 和 context-roles.ts 共用，不对外。
import type { FlowSpec, InputRef } from '@agent-learning/contracts';

/** 岔路口的出口。每个都要接上，少一个也算没走通。 */
export const FORKS: Readonly<Record<string, readonly string[]>> = { 'branch.tools': ['true', 'false'], 'session.readSupplements': ['take', 'empty'], 'session.nextTask': ['task', 'empty'], 'context.check': ['over', 'under'] };

export const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
export const kindOf = (flow: Pick<FlowSpec, 'nodes'>, id: string): string | undefined => flow.nodes.find(node => node.id === id)?.kind;
export const inputOf = (flow: Pick<FlowSpec, 'nodes'>, id: string, port: string): InputRef | undefined => flow.nodes.find(node => node.id === id)?.inputs[port];
export const comesFrom = (ref: InputRef | undefined, nodeId: string, port?: string): boolean => ref?.kind === 'output' && ref.nodeId === nodeId && (!port || ref.port === port);
export const target = (flow: Pick<FlowSpec, 'edges'>, from: string, exit: string): string | undefined => flow.edges.find(edge => edge.from === from && edge.exit === exit)?.to;
/** 接一根执行线。一个出口只有一根，原来的那根换掉。 */
export const link = (flow: Pick<FlowSpec, 'edges'>, from: string, exit: string, to: string): void => { flow.edges = flow.edges.filter(edge => edge.from !== from || edge.exit !== exit); flow.edges.push({ from, exit, to }); };
/** 还没人用的编号：先用 id，占了就加 -2、-3。 */
export const freeId = (flow: Pick<FlowSpec, 'nodes'>, id: string): string => [id, ...flow.nodes.map((_node, index) => `${id}-${index + 2}`)].find(name => !flow.nodes.some(node => node.id === name))!;
