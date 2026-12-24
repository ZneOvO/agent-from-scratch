import type { Diagnostic } from '@agent-learning/contracts';

/** 没有运行记录可看的中断：页面刷新或关掉过。 */
export const PAGE_GONE: readonly Diagnostic[] = [{ code: 'RUN_INTERRUPTED', message: '', path: [], source: 'platform', severity: 'error', retryable: true }];
/** 运行为什么停下、接着怎么办。运行引擎的说明是英文的，这里换成学习者看得懂的话；模型服务的报错本来就是中文，直接用。 */
const REWIRE = '到“接线”改好，再运行一次。';
const KNOWN: Record<string, readonly [reason: string, next: string]> = {
  TOOL_REQUEST_LIMIT: ['这次运行用工具的次数到上限了。', '把任务拆小一点，再运行一次。'],
  MODEL_CALL_LIMIT: ['调用模型的次数用完了，事情还没做完。', '到“接线”的“运行设置”里调高次数，或者把任务拆小一点。'],
  MODEL_OUTPUT_LENGTH: ['模型写到一半就到了单次回复的上限，思考也算在里面。', '到“接线”里打开 LLM Call，把单次回复上限调大，或者把思考强度调低。'],
  MODEL_OUTPUT_CAP: ['这个型号不接受现在的“单次回复上限”，多半是它一次写不了这么长。', '到“接线”里打开 LLM Call，把单次回复上限改小一些，例如 8192，再运行一次。'],
  MODEL_CONTEXT_FULL: ['这个型号装不下了：对话加上“单次回复上限”太长。', '到“接线”里打开 LLM Call，把单次回复上限改小；对话很长时，先压缩，或者新建一个会话。'],
  CONTEXT_LIMIT: ['要发给模型的内容太长，超过了这一关的上限。', '新建一个会话，或者把任务拆小一点。'],
  CALL_TIMEOUT: ['模型服务太久没有回应，超时了。', '过一会儿再运行一次。'],
  DURATION_LIMIT: ['这次运行花的时间太长，超时了。', '过一会儿再运行一次，或者把任务拆小一点。'],
  NETWORK_INTERRUPTED: ['网络断了一下，没有收到完整的回答。', '检查网络，再运行一次。'],
  MODEL_RESPONSE_INCOMPLETE: ['没有收到模型完整的回答。', '再运行一次。'],
  RUN_INTERRUPTED: ['页面刷新或关掉过，这次运行停在了半路。', '已经存下的都还在，再运行一次。'],
  // 接线接错了，跑到一半才断：引擎说得清是哪里不对，这里只说接着怎么办。
  ROUND_DUPLICATE: ['', REWIRE], ROUND_ORDER: ['', REWIRE], ROUND_RESULTS_MISSING: ['', REWIRE],
  SESSION_GROUP_INVALID: ['', REWIRE], SESSION_NOT_SAVED: ['', REWIRE], SESSION_PENDING_SUPPLEMENTS: ['', REWIRE], SESSION_NEXT_TASK_TAKEN: ['', REWIRE],
  // 页面上另外有怎么压缩的提示。
  CONTEXT_WINDOW_EXCEEDED: ['', ''],
};
/** toolCalls：这一关每次运行最多用几次工具，每关不一样。不知道就不写数。 */
export function runFailure(diagnostics: readonly Diagnostic[], { toolCalls }: { readonly toolCalls?: number | undefined } = {}): { code: string; reason: string; next: string; /** 线接错了才断的：停在方案里的哪一块。别的原因是 null。 */ wiring: string | null } {
  const main = diagnostics.find(item => KNOWN[item.code]) ?? diagnostics.find(item => item.severity === 'error') ?? diagnostics[0], code = main?.code ?? 'UNKNOWN', [known, next] = KNOWN[code] ?? ['', '再运行一次。还是不行的话，到“接线”看看哪张卡出了错。'];
  const reason = code === 'TOOL_REQUEST_LIMIT' && toolCalls ? `这次运行用工具的次数到上限了，每次运行最多 ${toolCalls} 次。` : known;
  return { code, reason: reason || (main && /[一-鿿]/.test(main.message) ? main.message : '这次运行没有走完。'), next, wiring: next === REWIRE ? main?.nodeId ?? null : null };
}
