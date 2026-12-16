// 第七关的交付规则：一份问答。公共的检查在 delivery-check.ts，问答本身的要求在 packages/levels/src/parcels-faq.ts。
// 只看第 3 轮那次运行，不调用模型。不检查读了哪一份 Skill，也不检查调没调 read_skill。
import { normalizeTaskUrl } from '../../levels/src/call-tools';
import { checkParcelsFaq, parseParcelsFaq, PARCELS_FAQ_PROMPT } from '../../levels/src/parcels-faq';
import { skillsDefinition } from '../../levels/src/skills-level';
import { STATION_CABINET } from '../../levels/src/station-cabinet';
import type { DeliveryRule } from './delivery-check';
import { pageReads } from './pages-read';

export const skillsRule: DeliveryRule = {
  definition: skillsDefinition,
  texts: {
    missingRuns: '请选好问答。',
    missingRequest: '找不到写问答时发给模型的消息记录。',
    mixedConfiguration: '问答要用现在的方案写。',
    passed: '问答通过了：格式照着 Skill，三道都和资料对得上。',
    notPassed: '问答还有地方不对，看下面的说明。',
  },
  check(inspection) {
    const { work, final, verifiedGroup, incomplete, reject, add } = inspection, ofRun = work.history.groups.filter(group => group.runId === final.runId);
    const answer = ofRun.find(group => group.callId === final.callId && group.kind === 'answer');
    if (!answer || !verifiedGroup(answer)) incomplete('问答没有存进会话。检查“保存会话”的接线，再重做第 3 轮。');
    const task = ofRun[0]?.messages.find(message => message.role === 'user')?.content ?? '';
    if (task.replace(/\r\n?/g, '\n').trim() !== PARCELS_FAQ_PROMPT) reject('FAQ_PROMPT', '最后一次任务要用给定的原文。格式写在 Skill 里，不在任务里。');
    if (work.history.groups.some(group => group.runId !== final.runId)) reject('FAQ_FRESH_SESSION', '换任务要开一个新对话，不然上一份正文还在。');
    const wanted = normalizeTaskUrl(STATION_CABINET.parcels.url), materials = pageReads(inspection, ofRun).filter(page => page.url === wanted).map(page => page.textContent);
    const faq = parseParcelsFaq(final.output); add(faq.ok ? checkParcelsFaq(faq.value, materials) : faq.diagnostics);
  },
};
