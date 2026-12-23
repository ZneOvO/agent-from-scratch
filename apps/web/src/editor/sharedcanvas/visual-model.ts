import { TEACHING_COMPONENTS } from '../../../../../packages/capabilities/src';
import type { CanvasPort } from '@agent-learning/contracts';
import type { RuntimeNodeState } from '../../workspace/runtime-projection';

export type ComponentDetailsTab = 'configuration' | 'latest';
export type NodeVisualState = RuntimeNodeState;
export type NodeVisualModel = {
  kind: string;
  title: string;
  ports: CanvasPort[];
  errors: string[];
  /** 起点：画布上有执行线时自动定的那一个，左上角挂牌子。 */
  entry: boolean;
  /** 只给数据的组件：没有执行端口，画成平的。 */
  dataOnly: boolean;
  /** 只给数据、却没有做事的组件用它，这次不跑。 */
  unused: boolean;
  compact: boolean;
  state: NodeVisualState;
};
export type ComponentShape = 'message' | 'memory' | 'assemble' | 'model' | 'tool' | 'branch' | 'output';
export type ComponentTone = 'data' | 'tool' | 'control' | 'result';
/** Presentation metadata only. Capabilities remain the source of kinds and ports. */
const appearances: Record<string, { shape: ComponentShape; tone: ComponentTone; caption: string }> = {
  'input.current': { shape: 'message', tone: 'data', caption: '本轮的用户输入' },
  'input.history': { shape: 'memory', tone: 'data', caption: '已有的对话消息' },
  'system.prompt': { shape: 'message', tone: 'control', caption: '给模型的通用规则' },
  'messages.build': { shape: 'assemble', tone: 'data', caption: '按角色组织消息' },
  'llm.call': { shape: 'model', tone: 'control', caption: '把消息发给模型，拿回回答' },
  'tools.define': { shape: 'tool', tone: 'tool', caption: '工具用途与参数' },
  'tools.execute': { shape: 'tool', tone: 'tool', caption: '执行模型的工具请求' },
  // 这两样同一种颜色、同一张纸的图标，做事的那个多一个加号：看得出是谁在改谁。
  'round.context': { shape: 'memory', tone: 'result', caption: '这一圈新添的消息' },
  'round.append': { shape: 'memory', tone: 'result', caption: '加进本轮新增上下文' },
  'history.loop': { shape: 'memory', tone: 'result', caption: '每一圈把新的接在后面' },
  'history.read': { shape: 'memory', tone: 'result', caption: '每一圈送出最新的消息' },
  'branch.tools': { shape: 'branch', tone: 'tool', caption: '有请求 / 无请求' },
  output: { shape: 'output', tone: 'result', caption: '显示最后的结果' },
  'state.write': { shape: 'memory', tone: 'result', caption: '把消息存进循环' },
  'state.read': { shape: 'memory', tone: 'result', caption: '取出循环里存的消息' },
  'tools.requests': { shape: 'tool', tone: 'tool', caption: '取出模型的工具请求' },
  branch: { shape: 'branch', tone: 'tool', caption: '按条件选一个出口' },
  finish: { shape: 'output', tone: 'result', caption: '结束运行，交出结果' },
  'session.load': { shape: 'memory', tone: 'result', caption: '取出这个会话保存的对话' },
  'session.save': { shape: 'memory', tone: 'result', caption: '把这次的回答存进会话' },
  'session.readSupplements': { shape: 'message', tone: 'data', caption: '客人刚补了什么' },
  'session.nextTask': { shape: 'branch', tone: 'tool', caption: '看看有没有排队的下一任务' },
  'session.control': { shape: 'assemble', tone: 'result', caption: '你通过的会话方案' },
  'context.read': { shape: 'memory', tone: 'result', caption: '取出现在的上下文：摘要和后面的对话' },
  'context.split': { shape: 'branch', tone: 'data', caption: '分成要整理的和要留下的' },
  'context.update': { shape: 'memory', tone: 'result', caption: '用摘要换掉旧内容' },
  'context.check': { shape: 'branch', tone: 'tool', caption: '看上一次的用量超没超阈值' },
  'skills.list': { shape: 'message', tone: 'control', caption: '把可用 Skill 的名字和说明接在系统提示后面' },
  'memory.notes': { shape: 'message', tone: 'control', caption: '把站长交代过的习惯接在系统提示后面' },
  'tools.permissions': { shape: 'tool', tone: 'control', caption: '门上的规则和档位：哪些能做、哪些先问、哪些不行' },
  'agent.basic': { shape: 'assemble', tone: 'control', caption: '展开查看消息与模型调用' },
};
export function componentAppearance(kind: string) { return appearances[kind] ?? { shape: 'assemble' as const, tone: 'data' as const, caption: '教学组件' }; }
export function componentTitle(kind: string) { return TEACHING_COMPONENTS.find(c => c.kind === kind)?.title ?? kind; }
/** The level that first teaches a data port. Earlier levels hide it unless a wire already uses it,
 * so a learner meets each port when the level explains it. Unlisted ports show from level one. */
const portLevels: Record<string, Record<string, number>> = {
  'llm.call': { 'input:messages': 2, 'input:tools': 2.5, 'output:toolRequests': 3, 'output:response': 3.5 },
  output: { 'input:toolResults': 3 },
};
/** 执行端口从哪起看得见：第三关的数据端口都讲过以后、第四关的“原始响应”以前。第三关最后一个任务讲完执行线才到这里，
 * 见 levels/canvas/guide.ts 的 portLevel。 */
export const CONTROLS_TAUGHT = 3.25;
export function portTaught(kind: string, port: Pick<CanvasPort, 'direction' | 'name'>, level?: number) {
  return level === undefined || (portLevels[kind]?.[`${port.direction}:${port.name}`] ?? 1) <= level;
}
export const portNames: Record<string, string> = { text: '文本', messages: '消息列表', tools: '工具定义', response: '原始响应', toolRequests: '工具请求', results: '工具结果', toolResults: '工具结果', currentInput: '本轮输入', system: '系统提示', history: '历史消息', initial: '历史上下文', update: '新增上下文', enter: '进入', repeat: '再次执行', next: '继续', true: '有请求', false: '无请求' };
/** Level five's components and the inner parts of the level-four loop. Keyed by component kind. */
export const componentPortNames: Record<string, Record<string, string>> = {
  'session.load': { history: '会话历史', head: '历史详情' },
  'session.save': { acknowledgement: '保存回执', revision: '版本号' },
  'session.readSupplements': { supplements: '补充内容', inputs: '读到的补充', consumption: '读取记录', take: '有补充', empty: '无补充' },
  'session.nextTask': { intent: '下一任务', task: '有下一任务', empty: '没有下一任务' },
  'llm.call': { message: '助手消息' },
  'tools.requests': { requests: '工具请求' },
  'state.write': { value: '数据' },
  finish: { value: '结果', result: '结果', done: '结束' },
  'session.control': { result: '结果', done: '结束' },
  'context.read': { context: '上下文' },
  'context.split': { context: '上下文', old: '旧内容', recent: '近期内容' },
  'context.update': { summary: '摘要', recent: '近期内容', context: '新的上下文' },
  'context.check': { usage: '用量', over: '超过', under: '没超过' },
  'skills.list': { system: '系统提示' },
  'memory.notes': { system: '系统提示' },
  'tools.permissions': { permissions: '权限' },
  'tools.execute': { permissions: '权限' },
  'round.context': { messages: '新增上下文' },
  'round.append': { content: '新增内容', count: '现在有几条' },
};
export function portName(kind: string | undefined, port: string) { return (kind ? componentPortNames[kind]?.[port] : undefined) ?? portNames[port] ?? port; }
export function portTone(port: CanvasPort): ComponentTone { return port.type === 'control' ? 'control' : port.type === 'toolDefinitions' || port.type === 'toolRequests' ? 'tool' : port.type === 'toolResults' ? 'result' : 'data'; }
