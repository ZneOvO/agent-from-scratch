import './postmark.css';

/** 短印文保持一行，五六字印文排成两行，奇数时下行多一个字。 */
export function stampLines(text: string): string[] {
  const chars = Array.from(text);
  if (!chars.length) return [];
  if (chars.length <= 4) return [text];
  const half = Math.floor(chars.length / 2);
  return [chars.slice(0, half).join(''), chars.slice(half).join('')];
}

/** 和首页信封上同一架纸飞机，改用印泥的深浅表现折面。 */
function Plane() {
  return <g fill="currentColor">
    <path d="m-32-6 64-29-17 61-16-22Z" />
    <path d="m-1 4 33-39-40 35-5 27Z" opacity=".47" />
    <path d="m-13 27 12-23 7 10Z" />
  </g>;
}

function Stars() {
  return <g fill="currentColor">
    <path d="M0-6 1.8-2 6-1.6 2.9 1.2 3.7 5.5 0 3.4-3.7 5.5-2.9 1.2-6-1.6-1.8-2Z" />
    <path d="m-13-2 1.3 2.7L-9 2l-2.7 1.3L-13 6l-1.3-2.7L-17 2l2.7-1.3ZM13-2l1.3 2.7L17 2l-2.7 1.3L13 6l-1.3-2.7L9 2l2.7-1.3Z" />
  </g>;
}

function TaskRim({ paired }: { paired: boolean }) {
  return <>
    <circle cx="50" cy="50" r="47" fill="var(--stamp-paper)" stroke="currentColor" strokeWidth="3.4" />
    <circle cx="50" cy="50" r="41.8" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <g transform={paired ? 'translate(50 18) scale(.23)' : 'translate(50 22) scale(.31)'}><Plane /></g>
    <g transform={paired ? 'translate(50 81) scale(.78)' : 'translate(50 76)'}><Stars /></g>
    <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none">
      {paired
        ? <path d="M18 33q-9 17 0 34M82 33q9 17 0 34" strokeDasharray="1 4" />
        : <path d="M15 35h70M15 65h70M25 24h10m-6-4h6m30 4h10m-10-4h6M26 75h5m38 0h5" />}
    </g>
  </>;
}

function Laurel() {
  return <g fill="currentColor">
    <path d="M31 80Q12 69 17 39" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M17 41q-2-8 7-14 0 8-7 14m-1 10q-6-7-3-14 5 6 3 14m0 2q0-8 7-12-1 8-7 12m3 11q-8-4-7-12 6 4 7 12m1 1q-3-7 2-13 3 6-2 13m7 12q-9-2-11-10 8 2 11 10m0-2q-6-5-3-12 5 5 3 12" />
  </g>;
}

function LevelRim({ paired, wide }: { paired: boolean; wide: boolean }) {
  return <>
    <circle cx="50" cy="50" r="45" stroke="currentColor" fill="currentColor" strokeWidth="8.8" strokeDasharray=".01 .99" pathLength="36" strokeLinecap="round" />
    <circle cx="50" cy="50" r="44" stroke="var(--stamp-foil)" fill="none" strokeWidth="1.35" />
    <circle cx="50" cy="50" r="40.5" fill="var(--stamp-paper)" />
    <g color="var(--stamp-gold)">
      {/* 三字宽的印文需要更宽的留白，月桂叶沿金边向两侧收拢。 */}
      <g transform={wide ? 'translate(4 6) scale(.66 .88)' : undefined}><Laurel /></g>
      <g transform={wide ? 'translate(96 6) scale(-.66 .88)' : 'translate(100 0) scale(-1 1)'}><Laurel /></g>
      <g transform={paired ? 'translate(50 18) scale(.84)' : 'translate(50 24) scale(1.12)'}><Stars /></g>
    </g>
    <g transform={paired ? 'translate(50 81) scale(.23)' : 'translate(50 76) scale(.31)'}><Plane /></g>
  </>;
}

/** 字和图案共用同一坐标系，缩成毕业页的小章时也不会换行或越过印框。 */
export function Postmark({ lines, level = false }: { lines: readonly string[]; level?: boolean }) {
  const chars = Array.from(lines.join(''));
  const rows = level && chars.length === 4 ? [chars.slice(0, 2).join(''), chars.slice(2).join('')]
    : lines.length === 1 ? stampLines(lines[0]!) : lines;
  const paired = rows.length > 1;
  const longest = Math.max(...rows.map(row => Array.from(row).length));
  const wide = longest >= 3;
  // 单行邮戳的横栏可用满三字，月桂和两行印文的空间更窄。
  const compact = longest >= 4 || (wide && (paired || level));
  const size = compact ? 17.5 : level && !paired ? 26 : 22;
  return <svg className="postmark" data-level={level} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    {level ? <LevelRim paired={paired} wide={wide} /> : <TaskRim paired={paired} />}
    <g className="postmark-type" textAnchor="middle" fontSize={size}>
      {rows.map((row, index) => <text key={index} x="50" y={paired ? 38.5 + index * 23 : 50} dominantBaseline="central">{row}</text>)}
    </g>
  </svg>;
}
