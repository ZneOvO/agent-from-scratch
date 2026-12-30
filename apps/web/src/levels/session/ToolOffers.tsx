// 双击“工具定义”以后，加工具的那一块（later-levels-spec.md 第二节、第三节）：几关共用，一步做完，不用先填再去别处勾。
// 每关能加哪几个写在那一关的 page.tsx（canvas.tools）。第七关自己写一个，后面几关点一下加进来；加进来以后都能看、能改、能去掉。
import { useEffect, useRef, useState } from 'react';
import type { SolutionSpec, ToolDeclaration } from '@agent-learning/contracts';
import './tool-offers.css';

/** 能加的一个工具：现在写着什么、能不能用了、写进去或者去掉。写进去是工具定义和执行工具一起。 */
export interface OfferedTool {
  readonly name: string; readonly example: ToolDeclaration;
  read(solution: SolutionSpec): ToolDeclaration | null;
  /** 写好了，执行工具也认它。 */
  ready(solution: SolutionSpec): boolean;
  put(solution: SolutionSpec, value: ToolDeclaration | null): SolutionSpec;
  /** 运行时系统自动接在用途后面的话（第十关：有哪些帮手）。只能看。没有就不写。 */
  extra?(solution: SolutionSpec): { readonly title: string; readonly text: string } | null;
}
/** 一次给的一组。write 是名称和用途自己写，add 是点一下加进来。 */
export interface ToolOffer {
  readonly id: string; readonly how: 'write' | 'add';
  /** 从第几个任务起给。 */
  readonly from: number;
  readonly title: string; readonly about: string;
  readonly tools: readonly OfferedTool[];
}
type Change = (change: (solution: SolutionSpec) => SolutionSpec) => void;

/** 这一组都能用了。 */
export const offerReady = (offer: Pick<ToolOffer, 'tools'>, solution: SolutionSpec): boolean => offer.tools.every(tool => tool.ready(solution));
/** 点一下加进来。以前写过的照原样留着，没写过的用现成的。 */
export const putOffer = (offer: Pick<ToolOffer, 'tools'>, solution: SolutionSpec): SolutionSpec => offer.tools.reduce((current, tool) => tool.ready(current) ? current : tool.put(current, tool.read(current) ?? structuredClone(tool.example)), solution);
const dropOffer = (offer: ToolOffer, solution: SolutionSpec) => offer.tools.reduce((current, tool) => tool.put(current, null), solution);
/** 换一句用途，参数照旧。 */
const described = (value: ToolDeclaration, description: string): ToolDeclaration => ({ ...structuredClone(value), function: { ...structuredClone(value.function), description } });

function Parameters({ value }: { value: ToolDeclaration }) {
  const { properties = {} } = value.function.parameters as { properties?: Record<string, { description?: string }> };
  return <div className="tool-offer-parameters"><span>参数</span><ul>{Object.entries(properties).map(([name, item]) => <li key={name}><code>{name}</code>：{item.description}</li>)}</ul></div>;
}
/** 自己写的：名称和用途空着，旁边有能照着抄的。名称写错了当场说。 */
function WriteTool({ tool, solution, change }: { tool: OfferedTool; solution: SolutionSpec; change: Change }) {
  const before = tool.read(solution), sample = tool.example.function.description ?? '';
  const [name, setName] = useState(before ? tool.name : ''), [description, setDescription] = useState(before?.function.description ?? ''), wrong = !!name.trim() && name.trim() !== tool.name;
  return <>
    <p className="tool-offer-sample">可以照着写。名称：<code>{tool.name}</code>。用途：{sample}</p>
    <label className="field">名称<input value={name} spellCheck={false} autoComplete="off" onChange={event => setName(event.target.value)} /></label>
    {wrong && <p className="tool-offer-wrong" role="alert">名称要写 {tool.name}，读正文的工具只认这个名字。</p>}
    <label className="field">用途<textarea rows={2} value={description} onChange={event => setDescription(event.target.value)} /></label>
    <Parameters value={tool.example} />
    <button type="button" className="primary" disabled={name.trim() !== tool.name || !description.trim()} onClick={() => change(current => tool.put(current, described(tool.example, description.trim())))}>加进来</button>
  </>;
}
/** 已经加进来的一个：用途能改，关掉就存。清空了不算改。 */
function AddedTool({ tool, solution, change }: { tool: OfferedTool; solution: SolutionSpec; change: Change | null }) {
  const value = tool.read(solution)!, extra = tool.extra?.(solution) ?? null, [description, setDescription] = useState(value.function.description ?? ''), latest = useRef({ description, before: value.function.description ?? '', change });
  latest.current = { description, before: value.function.description ?? '', change };
  useEffect(() => () => {
    const { description: text, before, change: write } = latest.current, next = text.trim();
    if (write && next && next !== before) write(current => { const now = tool.read(current); return now && tool.ready(current) ? tool.put(current, described(now, next)) : current; });
  }, []);
  return <article>
    <h4><code>{tool.name}</code></h4>
    <label className="field">用途<textarea rows={2} value={description} readOnly={!change} onChange={event => setDescription(event.target.value)} /></label>
    {extra && <div className="tool-offer-extra" role="note" aria-label={extra.title}><span>{extra.title}</span><pre>{extra.text}</pre></div>}
    <Parameters value={value} />
  </article>;
}
/** change 是 null 就只能看：正在跑，或者看的是那次运行用的方案。 */
export function ToolOffers({ offers, solution, change }: { offers: readonly ToolOffer[]; solution: SolutionSpec; change: Change | null }) {
  return <>{offers.map(offer => {
    const ready = offerReady(offer, solution);
    if (!ready && !change) return null;
    return <section key={offer.id} className="tool-offer" aria-label={offer.title} data-offer={offer.id}>
      <h3>{offer.title}</h3>
      <p>{offer.about}</p>
      {ready ? <>
        <p className="tool-offer-ready" role="status">加进来了。她看得到，执行工具也认得。</p>
        {offer.tools.map(tool => <AddedTool key={tool.name} tool={tool} solution={solution} change={change} />)}
        {change && <button type="button" onClick={() => change(current => dropOffer(offer, current))}>{offer.tools.length > 1 ? `去掉这 ${offer.tools.length} 个工具` : '去掉'}</button>}
      </> : offer.how === 'write' ? offer.tools.map(tool => <WriteTool key={tool.name} tool={tool} solution={solution} change={change!} />) : <>
        <ul className="tool-offer-list">{offer.tools.map(tool => <li key={tool.name}><code>{tool.name}</code>：{(tool.read(solution) ?? tool.example).function.description}</li>)}</ul>
        <button type="button" className="primary" onClick={() => change!(current => putOffer(offer, current))}>{offer.tools.length > 1 ? '都加进来' : '加进来'}</button>
      </>}
    </section>;
  })}</>;
}
