// 第十关任务 1 的“对照”窗口：她手里的东西。上面一句话、两根同比例的条，中间左右两栏是两次“最后一次递给她的”，
// 底下说那些原文去哪了，点开看帮手手里的。算法和那几句话在 hands.ts。只读存档，不发请求。
import { Fragment, useMemo, useState } from 'react';
import { MarkdownText } from '../../../components/ModelReply';
import { formatTokens } from '../../../context/context-usage';
import { CenterDialog } from '../../../ui/CenterDialog';
import { RECORD_GONE } from '../guide';
import type { SessionCompareWindowProps } from '../page';
import { about, handsCompare, peekEntries } from './hands';
import type { Hand, HandEntry, HandPiece, HelperHand, Said } from './hands';
import './hands.css';

const SaidText = ({ parts }: { parts: readonly Said[] }) => <>{parts.map((part, index) => typeof part === 'string' ? <Fragment key={index}>{part}</Fragment> : <strong key={index}>{part.strong}</strong>)}</>;

/** 几根条用一样的比例：最多能放多少的线，和最长的那根，都画得下。 */
function Bars({ rows }: { rows: readonly { readonly label: string; readonly hand: Hand }[] }) {
  const window = rows.find(row => row.hand.window !== null)?.hand.window ?? null, scale = Math.max(...rows.map(row => row.hand.total * 1.04), (window ?? 0) * 1.1, 1);
  const count = (hand: Hand, first: boolean) => `${hand.estimated ? '约 ' : ''}${formatTokens(hand.total)} token${hand.tidied ? `，压缩过 ${hand.tidied} 次` : ''}${hand.over ? '，放不下' : ''}${window !== null && (hand.over || first) ? `（最多 ${formatTokens(window)}）` : ''}`;
  return <dl className="hands-bars">{rows.map(({ label, hand }, index) => <div key={label} data-row={index} data-over={hand.over}>
    <dt>{label}</dt>
    <dd><span className="hands-track" aria-hidden="true"><i style={{ width: `${hand.total / scale * 100}%` }} />{window !== null && <b style={{ left: `${window / scale * 100}%` }} />}</span><span className="hands-count">{count(hand, index === 0)}</span></dd>
  </div>)}</dl>;
}

/** 意见一条一条放。先露几条，点一下看全；看全了在自己的框里滚。 */
function Entries({ entries }: { entries: readonly HandEntry[] }) {
  const [all, setAll] = useState(false), shown = all ? entries : peekEntries(entries), rest = entries.length - shown.length, marked = entries.filter(entry => entry.marked).length;
  const lines = <ol className="hands-entries" data-all={all}>{shown.map(entry => <li key={`${entry.who}${entry.text}`}>{entry.marked ? <mark>{entry.who}：{entry.text}</mark> : `${entry.who}：${entry.text}`}</li>)}</ol>;
  return <>{all ? <div className="hands-scroll" role="region" aria-label="全部意见" tabIndex={0}>{lines}</div> : lines}
    <p className="hands-more">{(all || rest > 0) && <><button type="button" onClick={() => setAll(!all)}>{all ? '收起' : `还有 ${rest} 条，看全`}</button><i aria-hidden="true">·</i></>}标黄的 {marked} 条都提到这三件事中的一件。读一条原话，哪些是亲眼见到的，哪些是猜的？</p></>;
}
/** 手里的一段。open：一打开就露着。 */
function Piece({ piece, open }: { piece: HandPiece; open: boolean }) {
  const head = <><strong>{piece.title}</strong><span>约 {about(piece.tokens)}</span></>;
  if (piece.kind === 'rest') return <div className="hands-piece" data-kind="rest"><header><span>{piece.title}</span><span>约 {about(piece.tokens)}</span></header></div>;
  if (piece.kind === 'return') return <div className="hands-piece" data-kind="return" data-done={piece.back.done}><header>{head}</header><div className="hands-body">
    {piece.back.done ? <MarkdownText text={piece.back.text} /> : <p>原因：{piece.back.text}</p>}
    {!piece.back.done && piece.back.did.length > 0 && <p className="hands-note">做过：{piece.back.did.join('；')}</p>}
  </div></div>;
  return <details className="hands-piece" data-kind={piece.kind} open={open}><summary>{head}</summary><div className="hands-body">
    {piece.kind === 'book' ? <Entries entries={piece.entries} />
      : <>{piece.kind === 'summary' && <p className="hands-note">这是压缩过的：前面的原文换成了这一份。</p>}<div className="hands-scroll" role="region" aria-label={piece.title} tabIndex={0}>{piece.kind === 'tool' && piece.code ? <pre>{piece.text}</pre> : <MarkdownText text={piece.text} />}</div></>}
  </div></details>;
}
/** 一段一段排开。第一本意见簿和摘要一打开就露着，别的收着。 */
function Pieces({ hand, opened = true }: { hand: Hand; opened?: boolean }) {
  const first = opened ? hand.pieces.find(piece => piece.kind === 'book') : undefined;
  return <>{hand.pieces.map(piece => <Piece key={piece.id} piece={piece} open={piece === first || piece.kind === 'summary'} />)}</>;
}
const Column = ({ title, hand, missing, opened }: { title: string; hand: Hand | null; missing: string; opened?: boolean }) => <section aria-label={title}><h4>{title}</h4>{hand ? <Pieces hand={hand} {...opened === undefined ? {} : { opened }} /> : <p className="hands-gap">{missing}</p>}</section>;

/** 其中一个帮手手里的东西，和它交回的那几行。派了几个，上面能换着看。 */
function HelperHandsDialog({ helpers, first, close }: { helpers: readonly HelperHand[]; first: string | null; close(): void }) {
  const [picked, setPicked] = useState(first), at = Math.max(0, helpers.findIndex(item => item.id === picked)), { name, run, hand, back } = helpers[at]!;
  return <CenterDialog icon="compare" title="帮手手里的东西" className="session-dialog hands-dialog hands-helper" close={close}>
    {helpers.length > 1 && <nav className="hands-tabs" aria-label="看哪个帮手">{helpers.map((item, index) => <button key={item.id} type="button" aria-pressed={index === at} onClick={() => setPicked(item.id)}>{item.name}{item.books && `：${item.books}`}</button>)}</nav>}
    {hand && <Bars rows={[{ label: `${name}最后一次`, hand }]} />}
    <Column key={run.agentId} title={`最后一次递给${name}的`} hand={hand} missing="还没叫过它，手里什么都没有。" />
    <section aria-label="它交回的"><h4>它交回给她的</h4><div className="hands-piece" data-kind="return" data-done={!!back?.done}><div className="hands-body">{!back ? <p>什么都没交回。</p> : back.done ? <MarkdownText text={back.text} /> : <p>没办成，原因：{back.text}</p>}</div></div></section>
  </CenterDialog>;
}

export function HandsCompareDialog({ compare, now, close }: SessionCompareWindowProps) {
  const runs = compare.runs(now), key = `${runs.before?.runId}/${runs.after?.runId}`, value = useMemo(() => handsCompare(now.archives, runs), [now.archives, key]), [helper, setHelper] = useState(false);
  const rows = [...value.before ? [{ label: `${compare.before}：${value.who.before}`, hand: value.before }] : [], ...value.after ? [{ label: `${compare.after}：${value.who.after}`, hand: value.after }] : []], last = '最后一次递给她的';
  return <CenterDialog icon="compare" title={`她手里的东西：${compare.before} 和 ${compare.after}`} className="session-dialog hands-dialog" close={close}>
    {value.said.length > 0 && <p className="hands-said"><SaidText parts={value.said} /></p>}
    {rows.length > 0 && <Bars rows={rows} />}
    <div className="hands-columns">
      <Column title={`${compare.before}，${last}`} hand={value.before} missing={compare.missing ?? RECORD_GONE} />
      <Column title={`${compare.after}，${last}`} hand={value.after} missing="还没有跑完的一次" opened={false} />
    </div>
    {value.where && <section className="hands-where" aria-label="那些原文去哪了"><p><SaidText parts={value.where} /></p><button type="button" className="primary" onClick={() => setHelper(true)}>看帮手手里的</button></section>}
    {helper && <HelperHandsDialog helpers={value.helpers} first={value.first} close={() => setHelper(false)} />}
  </CenterDialog>;
}
