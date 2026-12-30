// 第十关导入第 1 步“打开一本意见簿看看”：三本意见簿的原文。她用读网页工具读到的课程网页，就是用这同一份原文生成的。只读，不发请求。
import { useMemo, useState } from 'react';
import { CODING_WINDOW_TOKENS } from '../../../../../../packages/levels/src/coding-level';
import { YEAR_END_MATERIALS, YEAR_END_SLUGS, yearEndMarkdown } from '../../../../../../packages/levels/src/year-end';
import type { YearEndSlug } from '../../../../../../packages/levels/src/year-end';
import { RawText } from '../../../components/ReadContent';
import { BOOK_TOKENS } from './records';
import './helpers.css';

const thousands = (value: number) => value.toLocaleString('en-US');

/** 三本意见簿，一次看一本。 */
export function YearEndBooks() {
  const [slug, setSlug] = useState<YearEndSlug>(YEAR_END_SLUGS[0]);
  const material = YEAR_END_MATERIALS[slug], text = useMemo(() => yearEndMarkdown(slug), [slug]);
  return <div className="year-end-books">
    <p>三本意见簿在课程网页库里，她用第六关的读网页工具一本一本读。照课程的估算，一本约 {thousands(BOOK_TOKENS)} token，她的窗口是 {thousands(CODING_WINDOW_TOKENS)}：一个人读着读着就摆不下了。token 是每个模型自己数的，读到第几本满，看这次真实的用量。</p>
    <div className="year-end-tabs ui-tabs" role="tablist" aria-label="三本意见簿">{YEAR_END_SLUGS.map(item => <button key={item} type="button" role="tab" aria-selected={item === slug} onClick={() => setSlug(item)}>《{YEAR_END_MATERIALS[item].name}》</button>)}</div>
    <section role="tabpanel" aria-label={`《${material.name}》`}>
      <p className="delegate-slip-note">{material.line} · <code>{material.url}</code> · {thousands([...text].length)} 字</p>
      <RawText key={slug} wrap text={text} label={`《${material.name}》原文`} />
    </section>
  </div>;
}
