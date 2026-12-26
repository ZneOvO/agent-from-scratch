// 第七关任务 3：她这次读没读问答那份手册，没读是为什么、去哪弄好。只看运行记录，给引导用。
// 后端第 3 轮只管“新会话里用原文跑了一次”，评测只看交出来的，两处都不看读了哪一份，这里也不替它们改。
import { ModelRequestSchema, READ_SKILL_TOOL } from '@agent-learning/contracts';
import type { Message, SessionArchive } from '@agent-learning/contracts';
import { PARCELS_FAQ_PROMPT } from '../../../../../../packages/levels/src/parcels-faq';
import { modelRequests, onlyRun, runCalls, skillBodyIn, skillListItems, skillsInContext } from '../../../../../../packages/levels/src/skills-level';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import { lastRun, usedLetter } from '../guide';
import { skillReads } from './progress';

const FAQ = 'faq-card', NOTICE = 'notice-card', FIELDS = ['question', 'answer', 'basis'];
/** 问答那份的正文。改过名称的、自己导入的也算：正文里写着问答要的几栏。 */
const isFaqBody = (message: Message) => { const name = skillBodyIn(message); return name !== null && (name === FAQ || FIELDS.every(field => message.content?.includes(field))); };

/** 交付那次：新会话里用给定原文只跑了这一次。读没读手册另看 readFaq。 */
export const faqRun = (archive: SessionArchive, runId: string): boolean => usedLetter(archive, runId, PARCELS_FAQ_PROMPT) && onlyRun(archive, runId);
/** 交付那次，而且问答那份的正文进了发给她的消息。先读了别的再读它，也算。 */
const readFaq = (archive: SessionArchive, runId: string): boolean => faqRun(archive, runId) && modelRequests(archive, runId).some(messages => messages.some(isFaqBody));
/** 最近一次读过问答那份的交付。没有是 null。 */
export const faqReadRun = (now: Pick<SessionGuideNow, 'archives'>): SessionRunRef | null => lastRun(now, readFaq);

const declares = (archive: SessionArchive, runId: string) => runCalls(archive, runId, 'model').some(({ request }) => {
  const parsed = ModelRequestSchema.safeParse(request && typeof request === 'object' ? Reflect.get(request, 'request') : undefined);
  return parsed.success && parsed.data.tools.some(tool => tool.function.name === READ_SKILL_TOOL);
});

/** listed：那次递过去的目录里有没有问答那份。size：那次目录里有几份。why：读了什么、为什么没读它。fix：去哪弄好。 */
export interface FaqUnread { readonly listed: boolean; readonly size: number; readonly why: string; readonly fix: string }
/** 跑过了，可是一次都没读问答那份：照最近那次的记录说。没跑过、读过了，都是 null。 */
export function faqUnread(now: Pick<SessionGuideNow, 'archives'>): FaqUnread | null {
  const run = lastRun(now, faqRun), archive = run && now.archives.find(item => item.session.agentSessionId === run.agentSessionId);
  if (!run || !archive || faqReadRun(now)) return null;
  const { runId } = run, list = modelRequests(archive, runId).map(skillListItems).find(items => items.length) ?? [];
  // 改过名称的，看用途里写没写问答。
  const faq = (list.find(item => item.name === FAQ) ?? list.find(item => item.name !== NOTICE && item.description.includes('问答')))?.name;
  const read = skillsInContext(archive, runId).map(item => item.name).join('、'), missed = skillReads(archive, runId).filter(item => !item.ok).map(item => item.name || '一个空名称').join('、');
  const said = (why: string, fix: string): FaqUnread => ({ listed: !!faq, size: list.length, why: `${read ? `她这次读的是 ${read}，没读问答那份。` : '她这次没读手册。'}${why}`, fix });
  if (!faq) return said(list.length ? `递给她的目录里只有 ${list.map(item => item.name).join('、')}，没有 ${FAQ}。` : '递给她的东西里没有目录。', `“Skill”的可用列表里有${list.length ? '它' : ` ${FAQ} `}了，就`);
  if (!declares(archive, runId)) return said(`目录里有 ${faq}，可她手上没有 read_skill，要不到正文。`, '双击“工具定义”看它在不在，');
  if (missed) return said(`目录里有 ${faq}，她要的是 ${missed}，没读到。`, '');
  return said(`目录里有 ${faq}，她没去要它的正文。`, read ? '到“Skill”把两份的用途分清楚，' : '双击“工具定义”，把 read_skill 的用途写清楚，');
}
