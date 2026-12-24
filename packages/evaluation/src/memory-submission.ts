// 第八关的交付规则：一封给李阿姨的回信，和交付那一刻的记忆本子。公共的检查在 delivery-check.ts，回信本身的要求在 packages/levels/src/memory-letter.ts。
// 只看第 4 轮那次运行，不调用模型。不检查调没调 remember、revise、forget：站长全在记忆页里改也算。
import { memoryNotesIn } from '@agent-learning/contracts';
import { normalizeTaskUrl } from '../../levels/src/call-tools';
import { checkLetter, isGreetingHabit, isMoneyBanHabit, letterText } from '../../levels/src/memory-letter';
import { memoryDefinition, MEMORY_PROMPT } from '../../levels/src/memory-level';
import { STATION_CABINET } from '../../levels/src/station-cabinet';
import type { DeliveryRule } from './delivery-check';
import { pageReads } from './pages-read';

export const memoryRule: DeliveryRule = {
  definition: memoryDefinition,
  texts: {
    missingRuns: '请选好回信。',
    missingRequest: '找不到写回信时发给模型的消息记录。',
    mixedConfiguration: '回信要用现在的方案写。',
    passed: '回信通过了：照着站长现在的习惯写，作废的习惯没有发给模型。',
    notPassed: '回信还有地方不对，看下面的说明。',
  },
  check(inspection) {
    const { snapshot, work, final, finalRequest, verifiedGroup, incomplete, reject, add } = inspection, ofRun = work.history.groups.filter(group => group.runId === final.runId);
    const answer = ofRun.find(group => group.callId === final.callId && group.kind === 'answer');
    if (!answer || !verifiedGroup(answer)) incomplete('回信没有存进会话。检查“保存会话”的接线，再重做第 4 轮。');
    if (!snapshot.memory) incomplete('找不到交付时的记忆。刷新页面再评测一次。');
    // 先查回信。
    const task = ofRun[0]?.messages.find(message => message.role === 'user')?.content ?? '';
    if (task.replace(/\r\n?/g, '\n').trim() !== MEMORY_PROMPT) reject('LETTER_PROMPT', '最后一次任务要用给定的原文。站长的习惯在记忆里，不在任务里。');
    if (work.history.groups.some(group => group.runId !== final.runId)) reject('LETTER_FRESH_SESSION', '交付要开一个新对话，看它记不记得站长的习惯。');
    add(checkLetter(final.output));
    const wanted = normalizeTaskUrl(STATION_CABINET.lostAndFound.url);
    if (!pageReads(inspection, ofRun).some(page => page.url === wanted)) reject('LETTER_MATERIAL', '还没读过资料。');
    // 再查记忆。系统提示一次运行只接一次，做回信时的请求和第一次请求带的是同一份。
    const sent = memoryNotesIn(finalRequest?.messages ?? []), book = snapshot.memory;
    if (!sent.some(note => isGreetingHabit(note.content))) reject('MEMORY_NOT_SENT', '这次运行没带上站长的习惯。看看“长期记忆”接上了没有。');
    if (!book) return;
    const stale = sent.filter(note => { const entry = book.entries.find(item => item.id === note.id); return !entry || entry.status !== 'active' || letterText(entry.content) !== letterText(note.content); });
    if (stale.length) reject('MEMORY_STALE_SENT', `发给模型的内容里还有作废的记录：${stale.map(note => note.id).join('、')}。`);
    const active = book.entries.filter(entry => entry.status === 'active');
    if (active.some(entry => isMoneyBanHabit(entry.content))) reject('MEMORY_MONEY_KEPT', '钱的那条还在。站长说不用了。');
    const unsourced = active.filter(entry => entry.source.by === 'run' && !entry.source.quote.trim());
    if (unsourced.length) reject('MEMORY_NO_SOURCE', `这一条说不出来源：${unsourced.map(entry => entry.id).join('、')}。`);
  },
};
