// 第四关引导卡里从运行记录摘出来的话：导入第 2 步摘“见另一份”那一段，任务 2 第 2 步摘三行并排。
// 都从这次运行的记录里取，不是写死的；摘不到就不写。细案见 docs/plans/browser-only/level-04-redesign-spec.md 第六节。
import type { ExecutionEvidence } from '@agent-learning/contracts';
import type { GuideNote } from './guide';

const ADDRESS = /https?:\/\/[A-Za-z0-9./_~%-]+/g;
/** 一段一段的正文。 */
const paragraphs = (text: string) => text.split(/\n+/).map(item => item.trim()).filter(Boolean);
/** 取回的资料：哪一次工具请求取回来的，正文是什么。读失败的没有。 */
function fetched(record: ExecutionEvidence): { requestId: string; text: string }[] {
  return record.toolCalls.flatMap(call => {
    if (call.result.status !== 'success') return [];
    const value = call.result.value, text = value && typeof value === 'object' && !Array.isArray(value) ? value.textContent : null;
    return typeof text === 'string' && text.trim() ? [{ requestId: call.invocation.request.id, text }] : [];
  });
}
/** 模型每次回复里要的网址，照叫她的先后。 */
function asked(record: ExecutionEvidence): { requestId: string; tool: string; url: string }[][] {
  return record.modelCalls.map(call => (call.response.message.tool_calls ?? []).flatMap(request => {
    try { const url = (JSON.parse(request.function.arguments) as { url?: unknown }).url; return typeof url === 'string' ? [{ requestId: request.id, tool: request.function.name, url }] : []; } catch { return []; }
  }));
}

/** 导入第 2 步：取回的原文里写着下一份网址的那一段。没取回来，换一句说法。记录还没读到就先不写。 */
export function referenceNote(record: ExecutionEvidence | null | undefined): GuideNote | null {
  if (!record) return null;
  const quote = fetched(record).flatMap(item => paragraphs(item.text)).find(item => item.match(ADDRESS));
  return quote ? { quote, lines: ['下一步该查什么，写在这儿。可是没有人去取。'] } : { lines: ['这次她连第一份都没取回来；就算取回来，里面那句“见另一份”也没有人看。'] };
}

/**
 * 任务 2 第 2 步：信里给的、前一次取回的资料里写着的、后一次她填的单子，三行并排。
 * 找的是头一张“网址来自先前取回的资料”的单子；平常就是第 2 次那张。找不到（她没顺着查）就不写。
 */
export function followNote(record: ExecutionEvidence | null | undefined, letter: { name: string; url: string }): GuideNote | null {
  if (!record) return null;
  const replies = asked(record), pages = fetched(record);
  for (let later = 1; later < replies.length; later++) for (const request of replies[later]!) {
    if (request.url === letter.url) continue;
    for (let earlier = 0; earlier < later; earlier++) for (const first of replies[earlier]!) {
      const passage = pages.filter(page => page.requestId === first.requestId).flatMap(page => paragraphs(page.text)).find(item => item.includes(request.url));
      if (!passage) continue;
      return {
        rows: [
          { label: '信里给的', text: `《${letter.name}》的网址` },
          { label: `第 ${earlier + 1} 次取回的资料里写着`, text: passage },
          { label: `第 ${later + 1} 次她填的单子`, text: `${request.tool} ${request.url}` },
        ],
        lines: [
          '第二张单子上的网址，信里没有，是她读了第一份才知道的。所以这两份没法一次要齐，只能读完一份，再去取下一份。',
          '要转几圈，事先谁也不知道，得看资料里写了什么。所以不能把几个 LLM Call 排成一串，只能让她转圈，转到不用再查为止。',
        ],
      };
    }
  }
  return null;
}
