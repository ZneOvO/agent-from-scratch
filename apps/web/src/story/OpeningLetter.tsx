/** 第一关的第一封信。纸飞机沿用驿站的站标，正文由旁边的信纸来读。 */
export function OpeningLetter() {
  return <svg className="opening-letter" viewBox="0 0 220 220" aria-hidden="true" focusable="false">
    <path d="M25 138C-2 97 17 55 47 56c23 1 12 31-5 13C24 50 66 19 107 23" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 5" strokeLinecap="round" opacity=".45" />
    <g transform="rotate(-9 110 110)">
      <path fill="var(--accent-hover)" d="M32 100q0-6 6-11l62-48q10-8 20 0l62 48q6 5 6 11v74q0 10-10 10H42q-10 0-10-10Z" />
      <path fill="var(--accent-ink)" d="m32 97 78 48 78-48v77q0 10-10 10H42q-10 0-10-10Z" />
      <g className="opening-note">
        <rect x="49" y="55" width="122" height="81" rx="8" fill="var(--bg-surface)" />
        <path stroke="var(--line-strong)" strokeWidth="4" strokeLinecap="round" d="M65 77h28M65 90h64M65 103h86M65 116h71" />
        <g transform="translate(135 62) scale(.72)">
          <rect width="36" height="36" rx="6" fill="var(--accent-soft)" />
          <path fill="currentColor" d="m5 17 26-10-10 24-5-10Z" />
          <path fill="var(--tone-data)" d="M16 21 31 7 19 24l-4 4Z" />
        </g>
      </g>
      <path fill="currentColor" d="M32 96l85 52 71-52v78q0 10-10 10H42q-10 0-10-10Z" />
      <path fill="var(--bg-surface)" opacity=".34" d="M32 96l85 52-81 34q-4-3-4-8Z" />
      <path fill="var(--bg-surface)" opacity=".22" d="m188 96-85 52 81 34q4-3 4-8Z" />
      <path fill="currentColor" d="m35 181 65-47q10-7 20 0l65 47q-3 3-7 3H42q-4 0-7-3Z" />
      <path fill="none" stroke="var(--bg-surface)" strokeWidth="2" opacity=".6" d="m36 180 64-46q10-7 20 0l64 46" />
      <circle cx="110" cy="144" r="15" fill="var(--accent-ink)" />
      <circle cx="110" cy="142" r="14" fill="var(--bg-surface)" />
      <path fill="currentColor" d="M110 132q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10Z" />
    </g>
  </svg>;
}
