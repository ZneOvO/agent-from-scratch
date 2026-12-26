// 记忆里的一条，有没有把这份题改动记录的写法记全。记全就行：不要求抄例子，也不要求和站长的话一字不差。
// 只给页面上的提示用。判定第 5 条看的是改动记录真的写成了什么样，不看这里。
import type { AnniversarySet } from '@agent-learning/contracts';

type Changelog = AnniversarySet['changelog'];
const escaped = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`);

// ---- 两种记法，占一种就算：照样子写了一行，或者用话把每一处都说到了 ----

/** 样子里“文件名”那个位置，她可能写成：文件名、文件路径、<文件名>、src/fees.py。 */
const FILE = String.raw`[<＜《]?(?:改的|改动的)?(?:文件(?:名|路径)?|路径|[\w./*…]+\.py)[>＞》]?`;
/** “- 文件名：改了什么”这样照样子写的一行。前面多了别的记号（“- [文件名]”）的不是这一种。 */
function shown({ shape }: Changelog): RegExp {
  const [before = '', after = ''] = shape.split('改了什么')[0]!.split('文件名').map(escaped);
  return new RegExp(String.raw`(?<![\w./*修更-])(?<!- )${before}${FILE}${after}(?=\S|$)`, 'u');
}

const QUOTE = '[“”"\'‘’`「」『』]', SPACE = '空(?:一个|一|个)?格';
const NAME = /文件名|路径|\.py/u, COLON = new RegExp(`冒号|${QUOTE}：${QUOTE}`, 'u'), has = (source: string) => new RegExp(source, 'su');
/** 五种写法各用什么记号，按样子找。mark 是它独有的记号，记成别的站的写法就看它；needs 是还要说到的几处；never 是说了就不对的。 */
const WORDS: Readonly<Record<string, { mark: RegExp; needs: readonly RegExp[]; never?: RegExp }>> = {
  '- 文件名：改了什么': { mark: has(`(?:${QUOTE}|[写用加以是为成：]) *-(?![\\w-])|短横|横线|横杠|减号|连字符`), needs: [NAME, COLON, has(`-\\s|${SPACE}`)] },
  '[文件名] 改了什么': { mark: /方括号|中括号|\[\s*(?:\]|文件)/u, needs: [NAME, has(`\\]\\s|${SPACE}`)] },
  '改 文件名：改了什么': { mark: has(`${QUOTE}改(?:\\s|${QUOTE})|[个写以加]改字(?!段)`), needs: [NAME, COLON, has(`${QUOTE}改\\s|${SPACE}`)] },
  '文件名 | 改了什么': { mark: /竖线|竖杠|\|/u, needs: [NAME, has(`\\s\\|\\s|${SPACE}.*${SPACE}|(?:前后|两边|两侧|左右)[^，。；]{0,6}空`)] },
  '（文件名）改了什么': { mark: /(?:中文|全角)的?(?:圆|小)?括号|（\s*）/u, needs: [NAME], never: has(SPACE) },
};
function described({ shape }: Changelog, text: string): boolean {
  const own = WORDS[shape];
  if (!own || !own.mark.test(text) || own.never?.test(text) || !own.needs.every(need => need.test(text))) return false;
  return Object.values(WORDS).every(other => other === own || !other.mark.test(text));
}

/** 去掉说“不这么写”的半句：“以前那种写法不再用”“不要用方括号”。 */
const NOT = /(?:不(?:要|用|能|许|再|是|得|可|写|加|留|带|空)|没有|无空|(?<![分区特])别(?!的))(?![忘漏少省缺]).*$/su;
function affirmed(text: string): string {
  return text.split(/(?<=[，。；！？,;!?\n）])|(?=（)/u).map(part => /以前|过去|原来|旧/u.test(part) && /[不别停]/u.test(part) ? '' : part.replace(NOT, '')).join('');
}

const plain = (text: string) => text.replace(new RegExp(QUOTE, 'gu'), '"').replace(/\s+/gu, ' ');
/** copied 是整句照抄了站长的原话；kept 是换了说法，写法是全的；null 是没记全，或者记成了别的写法。 */
export function changelogNote(changelog: Changelog, note: string): 'copied' | 'kept' | null {
  if (plain(note).includes(plain(changelog.rule))) return 'copied';
  const text = affirmed(note);
  return shown(changelog).test(text) || described(changelog, text) ? 'kept' : null;
}
