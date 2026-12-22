// 一段剧情怎么分页：只在站长要回话的地方翻，其余的话都放在一页上。关卡文件只管写台词，不管分页。
import type { Step } from './lines';

type Choose = Extract<Step, { kind: 'choose' }>;
export type Line = Exclude<Step, Choose>;
export interface Page {
  /** 上一页末尾问的那句。选了哪句，这一页就从哪句的回话说起。 */
  asked?: Choose;
  lines: Line[];
  /** 这一页末尾要站长回话，选完才往下。 */
  ask?: Choose;
}

/** 台词一句不少，先后不变。 */
export function pagesOf(steps: readonly Step[]): Page[] {
  let page: Page = { lines: [] };
  const pages = [page];
  for (const step of steps) {
    if (step.kind !== 'choose') { page.lines.push(step); continue; }
    page.ask = step; page = { asked: step, lines: [] }; pages.push(page);
  }
  return pages;
}
