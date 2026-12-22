// 运行没成的时候怎么说。按错误代码分，不看文字。只有规则，界面在 GuideRail。
import type { Diagnostic } from '@agent-learning/contracts';
import { spaced } from './lookup';

/** limit：一次运行的次数用完了（模型调用或者工具）。只有写了自己那张卡片的关卡才会说它，见 GuidedLevel.failures。 */
export type TroubleKind = 'credential' | 'balance' | 'busy' | 'address' | 'network' | 'other' | 'rejected' | 'unchecked' | 'limit';
export interface Trouble {
  readonly kind: TroubleKind;
  readonly title: string; readonly text: string;
  readonly steps: readonly string[];
  /** 卡片上的按钮：打开 LLM Call 的设置，打开出问题的那个组件，再核对一次，或者打开“运行设置”。 */
  readonly fix?: 'connection' | 'component' | 'check' | 'limits';
  /** 出问题的那个组件在画布上的名字。画布上它是红的。 */
  readonly where?: string;
  /** 缩成顶条时的一句话。 */
  readonly short: string;
  /** 写在画布的 LLM Call 上。 */
  readonly note?: string;
}

/** 一关自己写的失败卡片：标题、说明、缩成顶条时的一句话，要不要带打开“运行设置”的按钮。 */
export interface FailureCard { readonly title: string; readonly text: string; readonly short: string; readonly fix?: 'limits' }

const KINDS: Record<string, TroubleKind> = {
  CREDENTIAL_INVALID: 'credential', BALANCE_INSUFFICIENT: 'balance', PROVIDER_RATE_LIMIT: 'busy', MODEL_NOT_FOUND: 'address', PROVIDER_NOT_FOUND: 'address', NETWORK_INTERRUPTED: 'network',
};
/** 单次回复上限对这个型号来说太大。这一关只发一句话，装不下也只会是因为它。 */
const TOO_LONG: readonly string[] = ['MODEL_OUTPUT_CAP', 'MODEL_CONTEXT_FULL'];
/** 运行引擎自己叫停的几种情况：停在哪件事上、为什么、怎么办。第 5 关起的说法在 api/run-failure.ts，那边讲的是“接线”页，这里讲画布。
 * 一次回复里工具请求太多（TOOL_BATCH_LIMIT）不在这里：这个上限要去掉（experience-interview.md 第五节第 20 条）。 */
const STOPS: Record<string, readonly [title: string, reason: string, next: string]> = {
  MODEL_CALL_LIMIT: ['调用模型的次数用完了', '每次运行能调用模型的次数有上限。这次用完了，事情还没做完。', '看看执行线是不是一直在转圈、停不下来；真的不够用，就打开 LLM Call，点“运行设置”把次数调高。'],
  TOOL_CALL_LIMIT: ['用工具的次数用完了', '每次运行能用工具的次数有上限。这次用完了，事情还没做完。', '看看她是不是在反复取同一份资料；真的不够用，就打开 Tool Use，点“运行设置”看上限。'],
  TOOL_REQUEST_LIMIT: ['用工具的次数用完了', '每次运行能用工具的次数有上限。这次模型要的加起来超过了。', '看看她是不是在反复取同一份资料；真的不够用，就打开 Tool Use，点“运行设置”看上限。'],
  MODEL_OUTPUT_LENGTH: ['回复写到一半就到上限了', '模型写到一半，就到了“单次回复上限”。思考也算在里面。', '打开 LLM Call 的设置，把“单次回复上限”调大。'],
  CONTEXT_LIMIT: ['要发给模型的内容太长', '这次要发给模型的消息加起来，超过了这一关能发的长度。', '看看消息列表里是不是接进了太多东西，或者资料是不是被重复放进去了。'],
  CALL_TIMEOUT: ['等得太久，超时了', '模型服务或者工具太久没有回应。', '过一会儿再点“运行”。'],
  DURATION_LIMIT: ['这次运行太久，超时了', '从开始到现在超过了一次运行能用的时间。', '过一会儿再点“运行”；老是这样，看看执行线是不是一直在转圈。'],
  MODEL_RESPONSE_INCOMPLETE: ['没有收到完整的回答', '模型的回答只收到一半就断了。', '再点“运行”。'],
};
/** 运行失败了。`service` 是正在用的模型服务，`again` 表示同样的毛病又来了一次，`where` 是出问题的那个组件的名字（找得到的话），
 * `own` 是这一关自己写的失败卡片（次数用完了），有的话先照它说。 */
export function runTrouble(diagnostics: readonly Diagnostic[], service: string, again: boolean, explain: (diagnostic: Diagnostic) => string, where = '', own: Readonly<Record<string, FailureCard>> = {}): Trouble {
  const known = diagnostics.find(item => KINDS[item.code]), kind = known ? KINDS[known.code]! : 'other';
  // 这一关自己认得的失败（次数用完了）：照它写的卡片说。打不通电话的那几种还是先说。
  const card = known ? undefined : diagnostics.map(item => own[item.code]).find(Boolean);
  if (card) return { kind: 'limit', title: card.title, short: card.short, text: card.text, steps: [], ...(card.fix ? { fix: card.fix } : {}) };
  switch (kind) {
    case 'credential': return {
      kind, title: '这通没打通：401，API key 不对', short: '401：API key 不对，重新粘贴一次', note: '401 · key 不对', fix: 'connection',
      text: '服务商不认这个 key。可能是粘贴时少了一截，也可能是它在平台上被停用、删掉了。没打通的电话不收钱。',
      steps: ['打开 LLM Call 的设置。', '重新粘贴 key，看看有没有少复制一截、多带空格。', '点“保存并连接”，再点“运行”。', ...(again ? [`还不行，就去${spaced(service)}平台重新建一个 key。`] : [])],
    };
    case 'balance': return { kind, title: '这通没打通：402，没有余额了', short: `402：去${spaced(service)}平台充值`, note: '402 · 没有余额', text: 'key 是对的，只是账户里没有余额。', steps: [`去${spaced(service)}平台充值。`, '回来再点“运行”。key 不用重新填。'] };
    case 'busy': return { kind, title: '这通没打通：429，太频繁了，或者额度用完', short: '429：等一会儿再点“运行”', note: '429 · 占线', text: '服务商说现在不能接。', steps: ['等一会儿，再点“运行”。', `还不行，就去${spaced(service)}平台看账单和额度。`] };
    case 'address': return { kind, title: '找不到这个模型，或者地址不对', short: '核对模型名称和服务地址', note: '找不到这个模型', fix: 'connection', text: '电话打到了，可是没有这个号码。', steps: ['打开 LLM Call 的设置。', `照${spaced(service)}的 API 文档，核对模型名称和服务地址。`, '点“保存并连接”，再点“运行”。'] };
    case 'network': return { kind, title: '网络断了', short: '检查网络，再点“运行”', note: '网络断了', text: '信没有送出去。', steps: ['检查网络。', '再点“运行”。'] };
    default: {
      if (diagnostics.some(item => TOO_LONG.includes(item.code))) return {
        kind, title: '这个型号写不了这么长', short: '把“单次回复上限”改小', note: '单次回复上限太大', fix: 'connection',
        text: '“单次回复上限”是允许它一次写多长。有的型号没有这么大的本事，服务商就不接。',
        steps: ['打开 LLM Call 的设置。', '把“单次回复上限”改小，例如 8192。', '改好直接点“运行”。'],
      };
      // 别的毛病：说清楚停在哪个组件、为什么停，让学习者去那个组件里查（第 14 条）。
      const main = diagnostics.find(item => STOPS[item.code]) ?? diagnostics.find(item => item.severity === 'error') ?? diagnostics[0], stop = main && STOPS[main.code];
      const reason = stop ? stop[1] : main ? explain(main) : '运行中途停了，没有留下原因。';
      return {
        kind, title: stop ? `这次没跑完：${stop[0]}` : where ? `这次没跑完，停在了“${where}”` : '这次没跑完', short: where ? `停在了“${where}”，打开它看看` : stop ? stop[0] : '这次没跑完，再运行一次试试',
        text: stop && where ? `停在了“${where}”。${reason}` : reason,
        steps: [...(where ? [`画布上标红的“${where}”就是停下的地方。双击它，在“本轮详情”里看它收到了什么、做到了哪一步。`] : []), stop ? stop[2] : where ? '照上面说的改好，再点“运行”。' : '再点“运行”试一次。还是这样，就在课程目录底部打开“显示开发信息”，看原始说明。'],
        ...(where ? { fix: 'component' as const, where } : {}),
      };
    }
  }
}
/** 第一关任务 1 打招呼没打通（level-01-redesign-spec.md 第八节）。标题和运行时的一样，怎么改换成“再点一次‘保存并连接’”。 */
export function greetingTrouble(diagnostics: readonly Diagnostic[], service: string, again: boolean, explain: (diagnostic: Diagnostic) => string): Trouble {
  const trouble = runTrouble(diagnostics, service, again, explain), fix = 'connection' as const, open = '打开 LLM Call 的设置。', redial = '再点一次“保存并连接”，会再打一次招呼。', kept = 'key 不用重新填。';
  switch (trouble.kind) {
    case 'credential': return { ...trouble, text: '服务商不认这个 key。没打通的电话不收钱。', steps: [open, '重新粘贴 key，看看有没有少复制一截、多带空格。', redial, ...(again ? [`还不行，就去${spaced(service)}平台重新建一个 key。`] : [])] };
    case 'balance': return { ...trouble, fix, steps: [`去${spaced(service)}平台充值。`, `回来${redial}${kept}`] };
    case 'busy': return { ...trouble, fix, short: '429：等一会儿再点“保存并连接”', steps: ['等一会儿。', `${redial}${kept}`, `还不行，就去${spaced(service)}平台看账单和额度。`] };
    case 'address': return { ...trouble, steps: [open, `照${spaced(service)}的 API 文档，核对模型名称和服务地址。`, redial] };
    case 'network': return { ...trouble, fix, short: '检查网络，再点“保存并连接”', text: '招呼没有送出去。', steps: ['检查网络。', `${redial}${kept}`] };
    default: {
      const main = diagnostics.find(item => STOPS[item.code]) ?? diagnostics[0], stop = main && STOPS[main.code];
      return { kind: 'other', title: stop ? `招呼没打通：${stop[0]}` : '招呼没打通', short: '再点一次“保存并连接”试试', note: '没打通', fix, text: main ? stop ? stop[1] : explain(main) : '没有留下原因。', steps: ['打开 LLM Call 的设置，核对模型名称和模型参数。', redial] };
    }
  }
}
/** 运行完了，可是没送到。 */
export const rejectedTrouble = (reason: string, stuck?: string): Trouble => ({ kind: 'rejected', title: '这封信没有送到', short: '看看是哪段没接好', text: reason, steps: [...(stuck ? [stuck] : []), '改好以后，再点“运行”。'] });
export const uncheckedTrouble: Trouble = { kind: 'unchecked', title: '没核对成', short: '再核对一次', text: '这次运行的记录没有读全，还不知道算不算通过。核对不会再调用模型，不花钱。', steps: [], fix: 'check' };
