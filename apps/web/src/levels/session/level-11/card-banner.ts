// 作品卡的抬头。直接在卡里画，离线保存时不引用外部图片或字体。
const pine = (x: number, y: number, scale: number) => `<path transform="translate(${x} ${y}) scale(${scale})" d="M0-46 8-28H5L12-14H8L16 0H-16L-8-14H-12L-5-28H-8Z"/>`;
const windows = (x: number, y: number, count: number) => Array.from({ length: count }, (_, i) => `
  <g transform="translate(${x + i * 16} ${y})">
    <rect width="10" height="15" rx="1" fill="#273c6c"/>
    <path d="M1.5 2H8.5V13.5H1.5Z" fill="url(#glow)"/>
    <path d="M5 2v12M1 7h8" stroke="#a26246" stroke-width=".85"/>
  </g>`).join('');

function postOffice(): string {
  return `<g transform="translate(741 8)">
    <!-- 两翼与屋檐 -->
    <path d="M-57 59H99V100H-57Z" fill="#e19a60"/>
    <path d="M-57 61H92V100H-57Z" fill="#ffcf88"/>
    <path d="M-57 61H95V66H-57Z" fill="#ca754f"/>
    <path d="M-43 40H79L104 62H-68Z" fill="#273b72"/>
    <path d="M-44 40H78L88 49H-54Z" fill="#485994"/>
    <path d="M-68 61H103M-43 40H80" stroke="#ffa778" stroke-width="2"/>
    <path d="M-57 85H97V100H-57Z" fill="#c06c54"/>
    ${windows(-50, 68, 3)}${windows(40, 68, 3)}
    <!-- 钟楼与红旗 -->
    <path d="M17 3V22" stroke="#ffdf98" stroke-width="1.3"/>
    <path d="M17 3q7-4 16 0l-3 4 3 4q-7-4-16 0Z" fill="#ff644f"/>
    <path d="M1 31H34V77H1Z" fill="#ffcf8f"/>
    <path d="M29 31H34V75H29Z" fill="#d08357"/>
    <path d="M-4 33 17 15 39 33Z" fill="#182d5a"/>
    <path d="M-5 32 17 14 40 32M-3 34H38" fill="none" stroke="#ffb177" stroke-width="2"/>
    <circle cx="17" cy="46" r="9.3" fill="#25355c"/>
    <circle cx="17" cy="46" r="7.3" fill="#fff4be"/>
    <path d="M17 41v5l4 2" fill="none" stroke="#283967" stroke-width="1.4" stroke-linecap="round"/>
    <!-- 门廊 -->
    <path d="M-6 67H40V99H-6Z" fill="#ffde9a"/>
    <path d="M-12 70 17 55 47 70Z" fill="#293c6e" stroke="#ffb875" stroke-width="1.6"/>
    <path d="M11 62h12v7H11Z" fill="#ffdf98"/>
    <path d="m11 62 6 5 6-5" fill="none" stroke="#27396b"/>
    <path d="M-2 72H36V96H-2Z" fill="#bd6850"/>
    <path d="M6 95V83a11 11 0 0 1 22 0V95" fill="#233965"/>
    <path d="M9 95V83a8 8 0 0 1 16 0V95" fill="url(#glow)"/>
    <path d="M17 75V97M9 83H25" stroke="#6f4852" stroke-width="1.5"/>
    <path d="M-9 94H43L49 101H-15Z" fill="#384f7c"/>
    <path d="M-9 94H44M-12 98H47" stroke="#e09469" stroke-width="1.5"/>
  </g>`;
}

/** 黄昏的驿站。抬头左侧留给标题，中间的虚线把纸飞机引到钟楼。 */
export function stationSky(): string {
  return `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2=".12">
      <stop stop-color="#172d60"/><stop offset=".53" stop-color="#2a4d99"/><stop offset="1" stop-color="#8198e0"/>
    </linearGradient>
    <radialGradient id="sunset" cx=".78" cy="1" r=".39" gradientTransform="translate(0 -1.8) scale(1 2.8)">
      <stop stop-color="#ffb178"/><stop offset=".44" stop-color="#f79786" stop-opacity=".76"/><stop offset="1" stop-color="#e98ca9" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="glow" x2=".1" y2="1"><stop stop-color="#ffed9c"/><stop offset="1" stop-color="#ff994c"/></linearGradient>
  </defs>
  <svg width="960" height="108" overflow="hidden">
    <path fill="url(#sky)" d="M0 0H960V108H0Z"/>
    <path fill="url(#sunset)" d="M0 0H960V108H0Z"/>
    <g fill="#fff1bb">
      <path d="m582 20 1.5 4 4 1-4 1.5-1.5 4-1.5-4-4-1.5 4-1ZM872 22l1.5 4 4 1-4 1.5-1.5 4-1.5-4-4-1.5 4-1Z"/>
      ${[[403, 27], [352, 57], [473, 30], [505, 60], [539, 18], [675, 15], [699, 32], [844, 16], [909, 32], [945, 16], [622, 57], [308, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1"/>`).join('')}
    </g>
    <circle cx="666" cy="78" r="33" fill="#ffcc86" opacity=".18"/>
    <circle cx="666" cy="78" r="25" fill="#ffe1a1"/>
    <path d="M564 61h30q4-6 17-5c8-5 20-3 23 2h18l-39 3Zm226-17h27q9-5 20-3 8-6 20-1l19 1 15 3Z" fill="#ffdeb8" opacity=".7"/>
    <path d="M405 109Q459 75 498 85T582 79Q624 64 658 80T753 81L850 67Q877 46 915 61L960 50V108Z" fill="#5368a2"/>
    <path d="M483 109Q540 79 593 90T704 91L826 99Q893 61 960 68V108Z" fill="#354e87"/>
    <g fill="#2a4279">${pine(601, 105, .6)}${pine(625, 106, .8)}${pine(882, 104, .86)}${pine(956, 99, 1.25)}</g>
    <path d="M320 108Q414 82 516 98T645 97T873 92L960 79V108Z" fill="#213768"/>
    ${postOffice()}
    <g fill="#162b58">${pine(653, 105, .55)}${pine(673, 108, .81)}${pine(851, 106, 1.08)}${pine(875, 108, .7)}${pine(923, 101, 1.37)}${pine(942, 106, .98)}
      <path d="M515 108Q635 92 714 102T856 100L960 88V108Z"/>
    </g>
    <path d="M335 77C398 98 474 82 460 52S393 81 510 64Q556 58 610 33" fill="none" stroke="#ffefcf" stroke-width="1.45" stroke-dasharray="4 6" stroke-linecap="round" opacity=".85"/>
    <g transform="translate(627 27) rotate(12)">
      <path d="M-21-3 20-17 8 19l-9-13Z" fill="#fff7e4"/>
      <path d="M-8 2 20-17-1 6l-9 9Z" fill="#ffcb82"/>
      <path d="m-10 15 9-9 3 4Z" fill="#e98063"/>
    </g>
  </svg>`;
}
