// 跑着的时候：她正在做什么、她说的哪些字该画在对话里（session-page-spec.md 第三节）。纯函数，只读这次运行的事件。
import type { DisplayEvent } from '@agent-learning/contracts';
import { modelCallTexts } from '../../../components/ModelReply';
import { liveHelpers } from '../level-10/helper-runs';
import type { CallText } from './chat-items';

const read = (event: DisplayEvent, key: string): string | undefined => {
  const payload = event.payload, value = payload && typeof payload === 'object' && !Array.isArray(payload) ? (payload as Record<string, unknown>)[key] : undefined;
  return typeof value === 'string' ? value : undefined;
};
/** 从划分历史到应用摘要，中间那次是叫她写摘要。node.completed 不带是什么组件，照开始时记下的认。 */
interface Reading { readonly summaries: ReadonlySet<string>; /** 现在正在写摘要。 */ readonly summarizing: boolean; /** 现在正在动手。 */ readonly acting: boolean }
function readEvents(events: readonly DisplayEvent[]): Reading {
  const kinds = new Map<string, string>(), summaries = new Set<string>(); let summarizing = false, acting = 0;
  for (const event of events) {
    if (event.parentAgentId) continue;
    const at = event.activationId ?? event.nodeId ?? '';
    if (event.type === 'node.started') { const kind = read(event, 'kind') ?? ''; kinds.set(at, kind); if (kind === 'context.split') summarizing = true; if (kind === 'tools.execute') acting += 1; }
    else if (event.type === 'node.completed') { const kind = kinds.get(at); if (kind === 'context.update') summarizing = false; if (kind === 'tools.execute') acting -= 1; }
    else if (event.type === 'model.delta' && summarizing) { const callId = read(event, 'callId'); if (callId) summaries.add(callId); }
  }
  return { summaries, summarizing, acting: acting > 0 };
}
/** 她说的每一段，不算写摘要的那几次：摘要不是说给您听的。手动压缩那种运行，整个都是在写摘要。 */
export function herTexts(events: readonly DisplayEvent[], compacting = false): CallText[] {
  if (compacting) return [];
  const { summaries } = readEvents(events);
  return modelCallTexts(events).filter(call => !summaries.has(call.identity.slice(call.identity.lastIndexOf('/') + 1)));
}
/** 对话底下那行：她现在在做什么。 */
export function doingNow({ events, asking = false, stopping = false, saving = false, compacting = false, writing = null }: {
  events: readonly DisplayEvent[]; asking?: boolean; stopping?: boolean; saving?: boolean;
  /** 您点的“压缩”或者“试一次”，不是她自己压缩。 */ compacting?: boolean; writing?: string | null;
}): string {
  if (stopping) return '正在停下，等她把手上这一句说完';
  if (saving) return '正在把这次的对话存好';
  if (asking) return '她在等您决定';
  if (compacting) return '正在把前面的写成摘要';
  const now = readEvents(events);
  if (now.summarizing) return '快满了，正在把前面的写成摘要';
  if (now.acting) return liveHelpers(events).some(helper => !helper.endedAt) ? '她在等帮手办完' : '她在用工具';
  return writing ? `正在写${writing}` : '她在想';
}
