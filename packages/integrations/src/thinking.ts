// 思考模式：Chat Completions 接口上各家的开关写法、思考内容怎么传回去。OpenAI 走 Responses 接口，在 ./responses.ts。依据见 docs/research/thinking-mode.md。
// 学习者不选就什么都不发，按服务商的默认来。这里不拦请求：型号支不支持，由服务商说了算。
import { reasoningText, toWireMessages, type JsonObject, type JsonValue, type Message, type ModelBinding, type WireMessage } from '@agent-learning/contracts';

/** 开关写在哪个参数里。'effort' 是没有单独的开关，只有强度。 */
type Switch = 'thinking' | 'enable_thinking' | 'reasoning' | 'effort';
const SWITCHES: Readonly<Record<string, Switch>> = {
  'https://api.deepseek.com': 'thinking',
  'https://api.moonshot.cn': 'thinking', 'https://api.moonshot.ai': 'thinking',
  'https://api.minimax.cn': 'thinking', 'https://api.minimax.io': 'thinking',
  'https://qianfan.baidubce.com': 'thinking',
  'https://api.xiaomimimo.com': 'thinking',
  'https://dashscope.aliyuncs.com': 'enable_thinking', 'https://dashscope-intl.aliyuncs.com': 'enable_thinking',
  'https://api.siliconflow.cn': 'enable_thinking', 'https://api.siliconflow.com': 'enable_thinking',
  'https://api-inference.modelscope.cn': 'enable_thinking',
  'https://openrouter.ai': 'reasoning', 'https://api.together.ai': 'reasoning',
  'https://api.commandcode.ai': 'effort', 'https://api.stepfun.com': 'effort',
  'https://generativelanguage.googleapis.com': 'effort', 'https://api.x.ai': 'effort', 'https://api.groq.com': 'effort',
  // 它也收 thinking，但两样一起发会报错，所以只用强度。
  'https://api.fireworks.ai': 'effort',
};
/** 关闭思考时强度填什么。Command Code 的型号登记里写的是 off，别家是 none。 */
const OFF: Readonly<Record<string, string>> = { 'https://api.commandcode.ai': 'off' };

/** 学习者选的思考模式和强度，换成这家服务认识的参数。没听过的服务按最常见的写法 thinking.type。 */
export function thinkingParameters(binding: ModelBinding): JsonObject {
  const { thinking, reasoningEffort } = binding.options;
  if (thinking === undefined && reasoningEffort === undefined) return {};
  const { origin } = new URL(binding.endpoint), off = thinking === 'disabled';
  const effort: JsonObject = off || !reasoningEffort ? {} : { reasoning_effort: reasoningEffort };
  switch (SWITCHES[origin] ?? 'thinking') {
    case 'thinking': return { ...(thinking ? { thinking: { type: thinking } } : {}), ...effort };
    case 'enable_thinking': return { ...(thinking ? { enable_thinking: !off } : {}), ...effort };
    // 选了强度就是开启，不再另外发开关。
    case 'reasoning': return reasoningEffort && !off ? effort : { reasoning: { enabled: !off } };
    case 'effort': return { reasoning_effort: off ? OFF[origin] ?? 'none' : reasoningEffort ?? 'medium' };
  }
}

/** 请求带工具时，它要求之前每一条模型消息都有 reasoning_content，少一条就报 400。 */
const NEEDS_REASONING_CONTENT: readonly string[] = ['https://api.deepseek.com'];
/** 从不返回思考，也不认识这些字段。对话中途从别的服务换过来时，不能把别家的思考发给它。 */
const WITHOUT_REASONING: readonly string[] = ['https://generativelanguage.googleapis.com'];

/** 真正发出去的消息。思考原样传回去，字段名和收到时一样；几家有特别要求的在这里处理。 */
export function chatMessages(binding: ModelBinding, messages: readonly Message[]): WireMessage[] {
  const { origin } = new URL(binding.endpoint);
  return toWireMessages(messages).map((message): WireMessage => {
    if (message.role !== 'assistant') return message;
    const { reasoning_content: _content, reasoning: _reasoning, reasoning_details: _details, ...plain } = message;
    if (binding.options.thinking === 'disabled' || WITHOUT_REASONING.includes(origin)) return plain;
    // 中途才打开思考，或者从别的服务换过来，以前的消息就没有这个字段，补成空的。
    if (NEEDS_REASONING_CONTENT.includes(origin)) return { ...plain, reasoning_content: reasoningText(message) };
    return message;
  });
}

/** reasoning_details 是分段到达的：同一段（index 和 type 相同）的文字接起来，其余字段以后到的为准。 */
export function mergeDetails(list: JsonObject[], parts: readonly JsonValue[]): void {
  for (const part of parts) {
    if (!part || typeof part !== 'object' || Array.isArray(part)) continue;
    const same = list.findLast(item => item.type === part.type && item.index === part.index);
    if (!same) { list.push({ ...part }); continue; }
    for (const [key, value] of Object.entries(part)) {
      const before = same[key];
      if (['text', 'summary', 'data'].includes(key) && typeof before === 'string' && typeof value === 'string') same[key] = before + value;
      else if (value !== null) same[key] = value;
    }
  }
}

const OPEN = '<think>', CLOSE = '</think>';
/** 有的服务把思考写在正文最前面的 <think> 里。分出来，不然判分会把它当成回答的一部分。只认开头的那一段。 */
export function createThinkSplitter() {
  let place: 'start' | 'think' | 'gap' | 'text' = 'start', held = '';
  return {
    push(chunk: string): { reasoning: string; text: string } {
      held += chunk; let reasoning = '';
      if (place === 'start') {
        const head = held.trimStart();
        if (head.startsWith(OPEN)) { place = 'think'; held = head.slice(OPEN.length); }
        else if (OPEN.startsWith(head)) return { reasoning, text: '' };
        else place = 'text';
      }
      if (place === 'think') {
        const end = held.indexOf(CLOSE);
        if (end < 0) {
          // 结尾可能是半个 </think>，留着等下一片。
          let keep = Math.min(CLOSE.length - 1, held.length); while (keep > 0 && !CLOSE.startsWith(held.slice(-keep))) keep--;
          reasoning = held.slice(0, held.length - keep); held = held.slice(held.length - keep);
          return { reasoning, text: '' };
        }
        reasoning = held.slice(0, end); held = held.slice(end + CLOSE.length); place = 'gap';
      }
      if (place === 'gap') { held = held.trimStart(); if (!held) return { reasoning, text: '' }; place = 'text'; }
      const text = held; held = ''; return { reasoning, text };
    },
    finish(): { reasoning: string; text: string } { const rest = held; held = ''; return place === 'think' ? { reasoning: rest, text: '' } : { reasoning: '', text: rest }; }
  };
}
