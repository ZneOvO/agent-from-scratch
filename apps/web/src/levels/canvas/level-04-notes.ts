// 第四关引导卡里从运行记录摘出来的话：导入第 2 步摘写着另一份资料名字和网址的那一段，任务 2 第 2 步摘三行并排。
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

/** 取回的原文里写着另一份网址的那一段。引导卡摘它，“看全文”里标亮的也是它。 */
export function referencePassage(record: ExecutionEvidence | null | undefined): string | null {
  return record ? fetched(record).flatMap(item => paragraphs(item.text)).find(item => item.match(ADDRESS)) ?? null : null;
}
/** 任务 2 的“第 2 次”只在第一轮取回的原文里找这次真的请求过的网址。重试、猜错或只对上前半截都不指。 */
export function secondRequestPassage(record: ExecutionEvidence | null | undefined): string | null {
  if (!record) return null;
  const [first = [], second = []] = asked(record);
  const urls = second.map(item => item.url).filter(url => !first.some(item => item.url === url));
  for (const page of fetched(record)) {
    if (!first.some(item => item.requestId === page.requestId)) continue;
    const passage = paragraphs(page.text).find(line => line.match(ADDRESS)?.some(url => urls.includes(url)));
    if (passage) return passage;
  }
  return null;
}

/** 导入第 2 步：写着另一份网址的那一段。没取回来，换一句说法。记录还没读到就先不写。 */
export function referenceNote(record: ExecutionEvidence | null | undefined): GuideNote | null {
  if (!record) return null;
  const quote = referencePassage(record);
  return quote ? { quote, lines: ['下一步该查什么，写在这儿。可是没有人去取。'] } : { lines: ['这次她连第一份都没取回来；就算取回来，里面写着另一份资料在哪的那句，也没有人看。'] };
}
/** 导入第 2 步的气泡：这次的原文里没有那一段（没取回来，或者取回的是别的），就不叫人找，说一声往下走。 */
export function noReference(record: ExecutionEvidence | null | undefined): { title: string; lines: string[] } | null {
  return record && !referencePassage(record) ? { title: '这次没取回那份资料', lines: ['这里没有写着另一份资料的那句，先往下走。'] } : null;
}

/**
 * 任务 2 第 2 步：信里给的、前一次取回的资料里写着的、后一次她的工具请求，三行并排。
 * 找的是头一个“网址来自先前取回的资料”的请求；平常就是第 2 次那个。找不到（她没顺着查）就不写。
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
          { label: `第 ${later + 1} 次她的工具请求`, text: `${request.tool} ${request.url}` },
        ],
        lines: [
          '第二次请求的网址，信里没有，是她读了第一份才知道的。所以这两份没法一次要齐，只能读完一份，再去取下一份。',
          '要转几圈，事先谁也不知道，得看资料里写了什么。所以不能把几个 LLM Call 排成一串，只能让她转圈，转到不用再查为止。',
        ],
      };
    }
  }
  return null;
}
