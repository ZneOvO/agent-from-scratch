// 第六关的交付规则：一份公告。公共的检查在 delivery-check.ts，公告本身的要求在 packages/levels/src/rain-notice.ts。
// 不检查有没有压缩过，也不评价文笔。
import { contextManagementDefinition } from '../../levels/src/context-management';
import { normalizeTaskUrl } from '../../levels/src/call-tools';
import { RAIN_NIGHT_MATERIALS } from '../../levels/src/rain-night';
import { checkRainNotice, parseRainNotice, RAIN_NOTICE_PROMPT } from '../../levels/src/rain-notice';
import type { DeliveryRule } from './delivery-check';
import { pagesRead } from './pages-read';

export const contextManagementRule: DeliveryRule = {
  definition: contextManagementDefinition,
  texts: {
    missingRuns: '请选好公告。',
    missingRequest: '找不到写公告时发给模型的消息记录。',
    mixedConfiguration: '公告要用现在的方案写。',
    passed: '公告通过了：最新的要求都还在，事实也和资料一致。',
    notPassed: '公告还有地方不对，看下面的说明。',
  },
  check(inspection) {
    const { work, final, verifiedGroup, incomplete, reject, add } = inspection, ofRun = work.history.groups.filter(group => group.runId === final.runId);
    const answer = ofRun.find(group => group.callId === final.callId && group.kind === 'answer');
    if (!answer || !verifiedGroup(answer)) incomplete('公告没有存进会话。检查“保存会话”的接线，再重做第 5 轮。');
    // 任务在这次运行存下的第一段里。再读一遍资料也可以，那时它跟着工具请求一起存。
    const task = ofRun[0]?.messages.find(message => message.role === 'user')?.content ?? '';
    if (task.replace(/\r\n?/g, '\n').trim() !== RAIN_NOTICE_PROMPT) reject('NOTICE_PROMPT', '最后一次任务要用给定的原文，不然看不出它还记不记得。到“会话”点“使用示例文字”，不要改。');
    const pages = new Set(pagesRead(inspection, work.history.groups)), unread = Object.values(RAIN_NIGHT_MATERIALS).filter(item => !pages.has(normalizeTaskUrl(item.url)!));
    if (unread.length) reject('NOTICE_MATERIALS', `这个会话里还没读过：${unread.map(item => `《${item.name}》`).join('、')}。`);
    const notice = parseRainNotice(final.output); add(notice.ok ? checkRainNotice(notice.value, final.output) : notice.diagnostics);
  },
};
