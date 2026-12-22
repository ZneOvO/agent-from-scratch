// 第一关任务 1 打招呼说的话，和打完以后的结果。文字照抄 docs/plans/browser-only/level-01-redesign-spec.md 第四节，要改先改那里。
import type { Diagnostic } from '@agent-learning/contracts';

/** 发给模型的就是这一句。演示的预设回复也认它。 */
export const GREETING = '你好，听得到吗？';
/** 收到的回复，和是哪个模型回的。演示里没有真的模型，model 是空的。 */
export interface Greeting { readonly reply: string; readonly model: string }
/** 写在回复下面的一句：是谁回的。 */
export const greetedBy = ({ model }: Greeting): string => model ? `这是 ${model} 回的。` : '演示不调用真模型，这句回复是预设好的。';
export type GreetingResult = { ok: true } & Greeting | { ok: false; diagnostics: Diagnostic[] };
