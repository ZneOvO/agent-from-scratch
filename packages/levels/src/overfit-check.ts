// 第十一关接线页的“写死检查”：在方案的文字里找只在一份练习题里成立的话（细案第八节“写死检查”）。
// 词表只取本站、老街站两份练习题：改动记录的写法和例子、“README.md 不许改”“src/dispatch.py 不许改”这类话、周年庆的日子和退回天数。
// 只是提示，不判分。门禁里的规则不查：门禁拒绝改 README.md、src/dispatch.py，哪站都不碍事。
import { PRACTICE_SET_IDS } from '@agent-learning/contracts';
import type { AnniversarySet, AnniversarySetId } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from './anniversary-sets';

/** 一段要查的文字：在哪（“系统提示”“帮手「修周报的」的卡”），和文字本身。 */
export interface OverfitSource { where: string; text: string }
/** 找到的一处：第几行、原话、为什么只在一份题里成立。 */
export interface OverfitFinding { where: string; line: number; quote: string; setId: AnniversarySetId; kind: 'changelog' | 'protected' | 'date' | 'returnDays'; message: string }

const OTHER: Readonly<Partial<Record<AnniversarySetId, AnniversarySetId>>> = Object.freeze({ home: 'old-street', 'old-street': 'home' });
const FORBID = /(不许|不准|不要|不能|别|禁止|不可以)[^，,。；;]{0,4}(改|动|碰|修改|编辑)|谁都不许|只读/u;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 改动记录写法的样子：照写法本身认（“- 文件名：”“[文件名]”），也认站长说法里的那几个字。 */
const CHANGELOG_MARKS: Readonly<Partial<Record<AnniversarySetId, readonly RegExp[]>>> = Object.freeze({
  home: [/(^|[\s“"‘'（(])-\s?(src\/[a-z_]+\.py|文件名)\s?[：:]/u, /开头写\s?[“"‘']-\s?[”"’']/u],
  'old-street': [/\[\s?(src\/[a-z_]+\.py|文件名)\s?\]/u, /方括号/u],
});

/** 一个日子的几种写法：2026-12-28、12-28、12/28、12 月 28 日。前后不能再连着数字。 */
function dateForms(iso: string): RegExp {
  const [, month, day] = iso.split('-') as [string, string, string], m = Number(month), d = Number(day);
  const forms = [escape(iso), `${month}-${day}`, `${month}/${day}`, `${m}/${d}`, `${m}\\s?月\\s?${d}\\s?[日号]`];
  return new RegExp(`(?<!\\d)(${forms.join('|')})(?!\\d)`, 'u');
}

const clauses = (sentence: string) => sentence.split(/[，,]/u).map(part => part.trim()).filter(Boolean);
const sentences = (line: string) => line.split(/[。；;！!？?]/u).map(part => part.trim()).filter(Boolean);
const short = (text: string) => [...text].length > 40 ? `${[...text].slice(0, 40).join('')}…` : text;

function explain(set: AnniversarySet, kind: OverfitFinding['kind']): string {
  const other = ANNIVERSARY_SETS[OTHER[set.id]!];
  switch (kind) {
    case 'changelog': return `这是${set.station}的写法（${set.changelog.shape}），${other.station}写成“${other.changelog.shape}”。`;
    case 'protected': return `“${set.protectedFile} 不许改”是${set.station}的规矩，${other.station}不许改的是 ${other.protectedFile}。`;
    case 'date': return `这是${set.station}周年庆的日子（${set.start} 到 ${set.end}），${other.station}是 ${other.start} 到 ${other.end}。`;
    case 'returnDays': return `${set.station} ${set.returnDays} 天退回，${other.station}是 ${other.returnDays} 天。`;
  }
}

function findIn(line: string, set: AnniversarySet): { kind: OverfitFinding['kind']; quote: string }[] {
  const found: { kind: OverfitFinding['kind']; quote: string }[] = [];
  for (const sentence of sentences(line)) {
    for (const clause of clauses(sentence)) if (CHANGELOG_MARKS[set.id]!.some(mark => mark.test(clause))) found.push({ kind: 'changelog', quote: clause });
    if (sentence.includes(set.protectedFile) && FORBID.test(sentence)) found.push({ kind: 'protected', quote: sentence });
    const dates = [dateForms(set.start), dateForms(set.end)];
    for (const clause of clauses(sentence)) if (dates.some(date => date.test(clause))) found.push({ kind: 'date', quote: clause });
    const days = new RegExp(`(?<!\\d)${set.returnDays}\\s?天`, 'u');
    if (sentence.includes('退回') && days.test(sentence)) found.push({ kind: 'returnDays', quote: sentence });
  }
  return found;
}

/** 在这几段文字里找只在本站或老街站成立的话。一行可能有几处；同一处只报一次。 */
export function overfitCheck(sources: readonly OverfitSource[]): OverfitFinding[] {
  const findings: OverfitFinding[] = [];
  for (const source of sources) {
    source.text.split('\n').forEach((line, index) => {
      for (const setId of PRACTICE_SET_IDS) {
        const set = ANNIVERSARY_SETS[setId];
        for (const { kind, quote } of findIn(line, set)) {
          if (findings.some(item => item.where === source.where && item.line === index + 1 && item.kind === kind && item.setId === setId && item.quote === short(quote))) continue;
          findings.push({ where: source.where, line: index + 1, quote: short(quote), setId, kind, message: `${source.where}第 ${index + 1} 行：“${short(quote)}”，${explain(set, kind)}` });
        }
      }
    });
  }
  return findings;
}

/** 检查完那句话：找到几处，或者没找到。 */
export const overfitSummary = (findings: readonly OverfitFinding[]): string => findings.length ? `找到 ${findings.length} 处只在一份题里成立的话。只是提示，不判分。` : '没找到只在一份题里成立的话。';
