// 第十一关毕业页和毕业作品卡。细案第十三节。
import { useMemo, useState } from 'react';
import { cardSource, saveCard, workCardPng, workCardSvg } from './work-card';
import type { WorkCardFacts } from './work-card';
import './graduation.css';

export const GRADUATION_LINE = '从一通电话开始，到能自己干完一整天的活。谢谢站长。';
export const CARD_NOTE = '平台照您毕业时的方案画的，只用来展示，方案不能从图片里读回来。卡上没有 key、服务地址、记忆的内容和站长说的话。';

/** 一关的通关章：章上的字，和这一关通关了没有。 */
export interface LevelStamp { level: number; title: string; stamp: string; passed: boolean }

/** 章上的字太长就拆两行。 */
const stampLines = (text: string) => [...text].length <= 4 ? [text] : [[...text].slice(0, Math.ceil([...text].length / 2)).join(''), [...text].slice(Math.ceil([...text].length / 2)).join('')];

/** demo：演示走到这儿。演示不记成绩，不盖章、不列通关章，也不说毕业了。 */
export function GraduationPage({ stamps, demo = false, onCard, onFreeRun, onLevels }: { stamps: readonly LevelStamp[]; demo?: boolean; onCard: () => void; onFreeRun: () => void; onLevels: () => void }) {
  return <section className="graduation" aria-label={demo ? '演示走完了' : '毕业'}>
    {!demo && <span className="graduation-stamp" aria-hidden="true"><span>毕业</span></span>}
    <h2>{demo ? '演示走完了' : '毕业了'}</h2>
    {demo && <p className="graduation-line">接上自己的 key 再走，才记成绩。</p>}
    <p className="graduation-line">员工说：“{GRADUATION_LINE}”</p>
    {!demo && <ol className="graduation-stamps" aria-label="十一关的通关章">
      {stamps.map(item => <li key={item.level} data-passed={item.passed} title={`第 ${item.level} 关 ${item.title}`}>
        <span className="level-stamp" aria-hidden="true">{item.passed ? stampLines(item.stamp).map(part => <span key={part}>{part}</span>) : <span>{item.level}</span>}</span>
        <small>第 {item.level} 关{item.passed ? '' : ' · 没通关'}</small>
      </li>)}
    </ol>}
    <div className="graduation-actions">
      <button type="button" className="primary" onClick={onCard}>看毕业作品卡</button>
      <span className="graduation-free"><button type="button" onClick={onFreeRun}>去自由试运行</button>{demo && <small>要接上自己的 key，演示里用不了</small>}</span>
      <button type="button" onClick={onLevels}>回关卡列表</button>
    </div>
  </section>;
}

export function WorkCard({ facts, onBack, toPng = workCardPng, save = saveCard }: { facts: WorkCardFacts; onBack: () => void; toPng?: (svg: string) => Promise<Blob>; save?: (blob: Blob) => void }) {
  const svg = useMemo(() => workCardSvg(facts), [facts]);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | { error: string }>('idle');
  async function savePng() {
    setState('saving');
    try { save(await toPng(svg)); setState('saved'); } catch (error) { setState({ error: error instanceof Error ? error.message : '存不成图片。' }); }
  }
  return <section className="work-card" aria-label="毕业作品卡">
    <img src={cardSource(svg)} alt="毕业作品卡：接线图、工具、帮手、权限、记忆、十一关的通关日期、交付三份的结果和用的模型" />
    <p className="work-card-note">{CARD_NOTE}</p>
    <div className="graduation-actions">
      <button type="button" className="primary" disabled={state === 'saving'} onClick={() => void savePng()}>{state === 'saving' ? '正在存' : '存成图片'}</button>
      <button type="button" onClick={onBack}>回毕业页</button>
    </div>
    {state === 'saved' && <p role="status">存好了，在浏览器的下载里。</p>}
    {typeof state === 'object' && <p role="alert">{state.error}</p>}
  </section>;
}
