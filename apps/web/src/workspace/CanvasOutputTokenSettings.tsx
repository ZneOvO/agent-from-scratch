import { useId } from 'react';
import { canvasOutputBudget, type CanvasBudgetPolicy, type CanvasGraph } from '@agent-learning/contracts';

/** Missing policy is the original published per-level cap, just as on the server. */
export function canvasOutputTokenLimit(levelId: string, budgetPolicy?: CanvasBudgetPolicy): number {
  return canvasOutputBudget(levelId, budgetPolicy);
}
export function invalidOutputTokenNodes(graph: CanvasGraph, limit: number) {
  return graph.nodes.filter(node => node.kind === 'llm.call' &&
    (typeof node.config.maxOutputTokens !== 'number' || !Number.isInteger(node.config.maxOutputTokens) || node.config.maxOutputTokens < 1 || node.config.maxOutputTokens > limit));
}

export function CanvasOutputTokenSettings({ graph, limit, locked, onChange }: {
  graph: CanvasGraph; limit: number; locked: boolean; onChange(graph: CanvasGraph): void;
}) {
  const id = useId(), invalid = invalidOutputTokenNodes(graph, limit);
  const values = graph.nodes.filter(n => n.kind === 'llm.call').map(n => n.config.maxOutputTokens);
  const mixed = new Set(values).size > 1;
  const value = values.length ? values[0] : limit;
  return <div>
    <label>单次输出 token 上限<input type="number" aria-label="单次输出 token 上限" disabled={locked} min={1} max={limit} step={1}
      value={mixed || typeof value !== 'number' ? '' : value} placeholder={mixed ? '各模型不同，输入后统一设置' : undefined}
      aria-invalid={invalid.length > 0} aria-describedby={`${id}-help${invalid.length ? ` ${id}-errors` : ''}`}
      onChange={event => onChange({ ...graph, nodes: graph.nodes.map(node => node.kind === 'llm.call' ? { ...node, config: { ...node.config, maxOutputTokens: Number(event.target.value) } } : node) })} /></label>
    <p id={`${id}-help`}>本关每次模型输出允许 1–{limit} tokens（整数）。输入后应用到所有 LLM Call；已有配置保留，直到你主动修改。{mixed && '当前各模型设置不同。'}</p>
    {invalid.length > 0 && <div id={`${id}-errors`} data-testid="output-token-errors" role="alert">
      <p>请将以下模型的输出上限调整到 1–{limit}，再运行：</p>
      <ul>{invalid.map(node => <li key={node.id}>LLM Call · {node.id}：当前 {String(node.config.maxOutputTokens ?? '未设置')}，本关上限 {limit} tokens。</li>)}</ul>
    </div>}
  </div>;
}
