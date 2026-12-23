// 新的“本轮新增上下文”和“更新本轮上下文”。细案见 docs/plans/learner-experience/session-canvas-spec.md 第二节、附录三。
// 规矩：只给数据的组件不参与循环里的变化；循环里会变的，都由做事的组件去改。
// “本轮新增上下文”（round.context）只放东西；“更新本轮上下文”（round.append）做事，一次加一样，要加几样就摆几张。
// 它和旧的同名组件 messages.appendToolResults 不是一回事：那个收两样、替人组装。画布上已经没有旧的了，登记还留着，和老形状一起在第 4 步删。
import { z } from 'zod';
import { CANVAS_VERSION, MessageSchema, ModelResponseSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { CapabilityExecutor, CapabilityRegistration, JsonValue, PortDefinition, TeachingComponent } from '@agent-learning/contracts';
import { StateConfig } from './schema';

const messages = z.array(MessageSchema);
/** 能加进去的三样：她这次的话、工具结果、客人的补充。来路由运行引擎查，这里只认样子。 */
const Addition = z.union([ModelResponseSchema, z.array(ToolResultSchema), messages]);

/** 画布上长什么样。放在 TEACHING_COMPONENTS 里，第四关的组件箱里有。 */
export const ROUND_COMPONENTS: readonly TeachingComponent[] = [
  { kind: 'round.context', version: CANVAS_VERSION, title: '本轮新增上下文', minimumLevel: 4, ports: [{ name: 'messages', direction: 'output', type: 'messages', required: false }] },
  {
    kind: 'round.append', version: CANVAS_VERSION, title: '更新本轮上下文', minimumLevel: 4,
    ports: [
      { name: 'content', direction: 'input', type: 'addition', required: true, accepts: ['response', 'toolResults', 'supplements'] },
      { name: 'enter', direction: 'input', type: 'control', required: false }, { name: 'next', direction: 'output', type: 'control', required: false },
    ],
  },
];

type Port = [string, PortDefinition['dataType'], boolean, z.ZodType];
type Primitive = (id: string, title: string, config: z.ZodType, inputs: Port[], outputs: Port[], execute: CapabilityExecutor) => CapabilityRegistration;
/**
 * 两个组件的设置都是同一份状态的名字（key）。编译时由循环历史带出来，学习者不填。
 * 清空不在这里：循环历史每次开工先把这份状态写成空的，见 packages/authoring/src/canvas.ts。
 */
export function roundRegistrations(primitive: Primitive): CapabilityRegistration[] {
  const context = primitive('round.context', '本轮新增上下文：放这一圈新添的消息', StateConfig, [['messages', 'messages', true, messages]], [['messages', 'messages', true, messages]], (_config, inputs) => ({ outputs: inputs, exit: 'next', stateChanges: [] }));
  // count：加完以后一共几条。画布上不露这个口，卡片上的“现在有几条”用它。
  const append = primitive('round.append', '更新本轮上下文：把收到的一样加在最后', StateConfig, [['content', 'addition', true, Addition]], [['count', 'number', true, z.number().int().nonnegative()]], (config, inputs, run) => {
    if (!run.tools.addToRound) throw new Error('ROUND_HANDLE');
    const { key } = StateConfig.parse(config), stored = run.readState(key);
    const value = JSON.parse(JSON.stringify(run.tools.addToRound(inputs.content!))) as JsonValue[];
    return { outputs: { count: (Array.isArray(stored) ? stored.length : 0) + value.length }, exit: 'next', stateChanges: [{ operation: 'append', key, value }] };
  });
  append.definition.inputs[0]!.accepts = ['modelResponse', 'toolResults', 'supplements'];
  for (const item of [context, append]) item.definition.version = CANVAS_VERSION;
  return [context, append];
}
