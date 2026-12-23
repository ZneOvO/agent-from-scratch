/** 只给数据的组件画成一张右上角折下来的纸，和做事的矩形不一样（experience-interview.md 第十节第 12 条，2026-12-22 选定）。
 * 外形占的地方和矩形一样大，左右两边都是直的，端口还在原来的位置上。 */
export const PAPER_FOLD = 32, PAPER_ROUND = 6;
export function paperPaths(width: number, height: number, fold = PAPER_FOLD, round = PAPER_ROUND): { outline: string; flap: string } {
  const w = width, h = height, f = fold, r = round;
  return {
    outline: `M${r} 0H${w - f}L${w} ${f}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`,
    flap: `M${w - f} 0V${f - 5}Q${w - f} ${f} ${w - f + 5} ${f}H${w}Z`,
  };
}
/** 选中、出错、执行中的那一圈都沿着折角的外形走：颜色和粗细由 canvas.css 里的 --paper-… 定。 */
export function PaperSheet({ width, height }: { width: number; height: number }) {
  const { outline, flap } = paperPaths(width, height);
  return <svg className="paper-sheet" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    <path className="paper-ring" d={outline} /><path className="paper-halo" d={outline} /><path className="paper-face" d={outline} /><path className="paper-flap" d={flap} /><path className="paper-rim" d={outline} />
  </svg>;
}
