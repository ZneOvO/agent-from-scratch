// 运行没成的时候怎么说。按错误代码分，不看文字。只有规则，界面在 GuideRail。
import type { Diagnostic } from '@agent-learning/contracts';
import { spaced } from './lookup';

/** limit：一次运行的次数用完了（模型调用或者工具）。只有写了自己那张卡片的关卡才会说它，见 GuidedLevel.failures。 */
export type TroubleKind = 'credential' | 'balance' | 'busy' | 'address' | 'network' | 'other' | 'rejected' | 'unchecked' | 'limit';
export interface Trouble {
  readonly kind: TroubleKind;
  readonly title: string; readonly text: string;
  readonly steps: readonly string[];
  /** 卡片上的按钮：打开 LLM Call 的设置，再核对一次，或者打开“运行设置”。 */
  readonly fix?: 'connection' | 'check' | 'limits';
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
/** 运行失败了。`service` 是正在用的模型服务，`again` 表示同样的毛病又来了一次。 */
export function runTrouble(diagnostics: readonly Diagnostic[], service: string, again: boolean, explain: (diagnostic: Diagnostic) => string, own: Readonly<Record<string, FailureCard>> = {}): Trouble {
  const known = diagnostics.find(item => KINDS[item.code]), kind = known ? KINDS[known.code]! : 'other';
  // 这一关自己认得的失败（次数用完了）：照它写的卡片说。打不通电话的那几种还是先说。
  const card = known ? undefined : diagnostics.map(item => own[item.code]).find(Boolean);
  if (card) return { kind: 'limit', title: card.title, short: card.short, text: card.text, steps: [], ...(card.fix ? { fix: card.fix } : {}) };
  switch (kind) {
    case 'credential': return {
      kind, title: '这通没打通：401，API key 不对', short: '401：API key 不对，重新粘贴一次', note: '401 · key 不对', fix: 'connection',
      text: '刚才连接时，只是把 key 收下，没有试过。这是第一次真的用它，服务商不认。没打通的电话不收钱。',
      steps: ['打开 LLM Call 的设置。', '重新粘贴 key，看看有没有少复制一截、多带空格。', '点“保存并连接”，再点“运行”。', ...(again ? [`还不行，就去${spaced(service)}平台重新建一个 key。`] : [])],
    };
    case 'balance': return { kind, title: '这通没打通：402，没有余额了', short: `402：去${spaced(service)}平台充值`, note: '402 · 没有余额', text: 'key 是对的，只是账户里没有余额。', steps: [`去${spaced(service)}平台充值。`, '回来再点“运行”。key 不用重新填。'] };
    case 'busy': return { kind, title: '这通没打通：429，太频繁了，或者额度用完', short: '429：等一会儿再点“运行”', note: '429 · 占线', text: '服务商说现在不能接。', steps: ['等一会儿，再点“运行”。', `还不行，就去${spaced(service)}平台看账单和额度。`] };
    case 'address': return { kind, title: '找不到这个模型，或者地址不对', short: '核对模型名称和服务地址', note: '找不到这个模型', fix: 'connection', text: '电话打到了，可是没有这个号码。', steps: ['打开 LLM Call 的设置。', `照${spaced(service)}的 API 文档，核对模型名称和服务地址。`, '点“保存并连接”，再点“运行”。'] };
    case 'network': return { kind, title: '网络断了', short: '检查网络，再点“运行”', note: '网络断了', text: '信没有送出去。', steps: ['检查网络。', '再点“运行”。'] };
    default: if (diagnostics.some(item => TOO_LONG.includes(item.code))) return {
      kind, title: '这个型号写不了这么长', short: '把“单次回复上限”改小', note: '单次回复上限太大', fix: 'connection',
      text: '“单次回复上限”是允许它一次写多长。有的型号没有这么大的本事，服务商就不接。',
      steps: ['打开 LLM Call 的设置。', '把“单次回复上限”改小，例如 8192。', '点“保存修改”，再点“运行”。'],
    };
    return { kind, title: '这通没打成', short: '看看哪里卡住了', text: diagnostics[0] ? explain(diagnostics[0]) : '这次运行没有正常结束。', steps: ['照上面说的改好，再点“运行”。'] };
  }
}
/** 运行完了，可是没送到。 */
export const rejectedTrouble = (reason: string, stuck?: string): Trouble => ({ kind: 'rejected', title: '这封信没有送到', short: '看看是哪段没接好', text: reason, steps: [...(stuck ? [stuck] : []), '改好以后，再点“运行”。'] });
export const uncheckedTrouble: Trouble = { kind: 'unchecked', title: '没核对成', short: '再核对一次', text: '这次运行的记录没有读全，还不知道算不算通过。核对不会再调用模型，不花钱。', steps: [], fix: 'check' };
