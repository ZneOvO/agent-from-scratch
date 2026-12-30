// 第十一关毕业页和毕业作品卡。细案第十三节。
import { useMemo, useState, useSyncExternalStore } from 'react';
import { CenterDialog } from '../../../ui/CenterDialog';
import { Icon } from '../../../ui/Icon';
import { CARD_SIZE, PNG_SCALE, cardSource, diagramDetailSvg, saveCard, workCardLayout, workCardPng, workCardSvg } from './work-card';
import type { WorkCardFacts } from './work-card';
import { Postmark, stampLines } from '../../guide/Postmark';
import './graduation.css';

export const GRADUATION_LINE = '从一通电话开始，到能自己干完一整天的活。谢谢站长。';
export const CARD_NOTE = '作品卡在本机生成，不含 key、服务地址、记忆内容和站长说的话。图片仅供展示，无法还原方案。';

/** 一关的通关章：章上的字，和这一关通关了没有。 */
export interface LevelStamp { level: number; title: string; stamp: string; passed: boolean }

/** demo：演示走到这儿。演示不记成绩，不盖章、不列通关章，也不说毕业了。 */
export function GraduationPage({ stamps, demo = false, onCard, onFreeRun, onLevels }: { stamps: readonly LevelStamp[]; demo?: boolean; onCard: () => void; onFreeRun: () => void; onLevels: () => void }) {
  return <section className="graduation" aria-label={demo ? '演示走完了' : '毕业'}>
    {!demo && <span className="graduation-stamp" aria-hidden="true"><Postmark lines={['毕业']} level /></span>}
    <h2>{demo ? '演示走完了' : '毕业了'}</h2>
    {demo && <p className="graduation-line">接上自己的 key 再走，才记成绩。</p>}
    <p className="graduation-line">员工说：“{GRADUATION_LINE}”</p>
    {!demo && <ol className="graduation-stamps" aria-label="十一关的通关章">
      {stamps.map(item => <li key={item.level} data-passed={item.passed} title={`第 ${item.level} 关 ${item.title}`}>
        <span className="level-stamp" aria-hidden="true">{item.passed ? <Postmark lines={stampLines(item.stamp)} level /> : <span>{item.level}</span>}</span>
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

export function WorkCard({ facts, onBack, toPng = workCardPng, save = saveCard }: { facts: WorkCardFacts; onBack: () => void; toPng?: (svg: string) => Promise<Blob>; save?: (blob: Blob, name?: string) => void }) {
  const svg = useMemo(() => workCardSvg(facts), [facts]);
  const src = useMemo(() => cardSource(svg), [svg]);
  const title = facts.demo ? '演示作品卡' : '毕业作品卡';
  const alt = facts.demo ? '演示作品卡，展示预设回复的交付结果，不计入正式成绩' : '毕业作品卡，展示接线图、工具、帮手、权限、记忆、十一关的通关日期、交付结果和使用的模型';
  const [preview, setPreview] = useState<'card' | 'diagram' | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | { error: string }>('idle');
  async function savePng() {
    setState('saving');
    try { save(await toPng(svg), `${title}.png`); setState('saved'); } catch (error) { setState({ error: error instanceof Error ? error.message : '存不成图片。' }); }
  }
  return <section className="work-card" aria-label={title}>
    <div className="work-card-sheet">
      <div className="work-card-toolbar">
        <button type="button" className="work-card-back" onClick={onBack}><Icon name="arrowLeft" />回毕业页</button>
        {state === 'saved' ? <span className="work-card-message" role="status">存好了，在浏览器的下载里。</span>
          : <span className="work-card-format">PNG · {CARD_SIZE.width * PNG_SCALE} × {CARD_SIZE.height * PNG_SCALE}</span>}
        {facts.diagram.nodes.length > 0 && <button type="button" onClick={() => setPreview('diagram')} aria-haspopup="dialog"><Icon name="component" />查看接线图</button>}
        <button type="button" onClick={() => setPreview('card')} aria-haspopup="dialog"><Icon name="fit" />放大查看</button>
        <button type="button" className="primary" disabled={state === 'saving'} onClick={() => void savePng()}>
          <Icon name={state === 'saved' ? 'check' : 'download'} />{state === 'saving' ? '正在存' : '存成图片'}
        </button>
      </div>
      {typeof state === 'object' && <p className="work-card-message" role="alert">{state.error}</p>}
      <img className="work-card-print" src={src} alt={alt} width={CARD_SIZE.width} height={CARD_SIZE.height} />
      <p className="work-card-note"><Icon name="lock" size={14} />{CARD_NOTE}</p>
    </div>
    {preview === 'diagram' && <DiagramPreview diagram={facts.diagram} close={() => setPreview(null)} />}
    {preview === 'card' && <CenterDialog title={title} icon="fit" className="work-card-lightbox" close={() => setPreview(null)}>
      <img src={src} alt={alt} width={CARD_SIZE.width} height={CARD_SIZE.height} />
    </CenterDialog>}
  </section>;
}

function listenForResize(update: () => void) {
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}

/** 简图把同向连线合画，选中后仍按接线页上的真实条数说明。 */
function wiringDescription(diagram: WorkCardFacts['diagram'], selected: string) {
  const incoming = diagram.edges.filter(edge => edge.to.nodeId === selected);
  const outgoing = diagram.edges.filter(edge => edge.from.nodeId === selected);
  const notes: string[] = [];
  for (const node of diagram.nodes) {
    for (const [where, lines] of [
      [`从“${node.name}”接入`, incoming.filter(edge => edge.from.nodeId === node.id)],
      [`接到“${node.name}”`, outgoing.filter(edge => edge.to.nodeId === node.id)],
    ] as const) {
      if (lines.length < 2) continue;
      const data = lines.filter(edge => edge.kind === 'data').length, control = lines.length - data;
      const types = [data && `${data} 条数据线`, control && `${control} 条执行线`].filter(Boolean).join('和 ');
      notes.push(`${where}的 ${types}合画成一条。`);
    }
  }
  return `接入 ${incoming.length} 条，接出 ${outgoing.length} 条` + (notes.length ? '。' + notes.join('') : '');
}

/** 透明按钮与图中的组件共用坐标，触屏、鼠标和键盘都能选中一张卡。 */
function DiagramPreview({ diagram, close }: { diagram: WorkCardFacts['diagram']; close(): void }) {
  const portrait = useSyncExternalStore(listenForResize, () => window.innerWidth < 616);
  const map = useMemo(() => {
    const layout = workCardLayout(diagram, portrait);
    return { ...layout, x: layout.x - 4, y: layout.y - 4, width: layout.width + 8, height: layout.height + 8 };
  }, [diagram, portrait]);
  const [selected, select] = useState<string | null>(null);
  const focus = map.boxes.find(box => box.id === selected);
  const description = focus
    ? `${focus.lines.join('')} · ${wiringDescription(diagram, focus.id)}`
    : '点选组件，查看相关连线。同一对组件之间，同方向的线合画成一条。';
  return <CenterDialog icon="component" title="接线图" className="work-wiring" close={close}
    actions={<><p role="status">{description}</p><button type="button" disabled={!focus} onClick={() => select(null)}>显示全部</button></>}>
    <div className="work-wiring-scroll" data-portrait={portrait && map.height > map.width}>
      <div className="work-wiring-key"><span>数据线</span><span>执行线</span></div>
      <div className="work-wiring-map">
        <img src={cardSource(diagramDetailSvg(map, selected))} alt="" />
        {map.boxes.map(box => <button key={box.id} type="button" aria-label={box.lines.join('')} aria-pressed={selected === box.id}
          onClick={() => select(selected === box.id ? null : box.id)} style={{
            left: `${(box.x - map.x) * 100 / map.width}%`, top: `${(box.y - map.y) * 100 / map.height}%`,
            width: `${box.width * 100 / map.width}%`, height: `${box.height * 100 / map.height}%`,
          }} />)}
      </div>
    </div>
  </CenterDialog>;
}
