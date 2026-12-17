/** 模型回答之前写的思考。平时收起；正在想、还没开始回答时展开。 */
export function Reasoning({ text, thinking = false }: { text: string; thinking?: boolean }) {
  if (!text) return null;
  return <details className="model-reasoning" open={thinking}><summary>{thinking ? '正在思考…' : '思考过程'}</summary><div className="model-reasoning-text" role="region" aria-label="思考过程" tabIndex={0}>{text.trim()}</div></details>;
}
