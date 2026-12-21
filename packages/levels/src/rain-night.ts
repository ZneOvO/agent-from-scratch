// 第六关“暴雨夜”的标准答案：资料是自己写的，判分用的时间和答案都从这里取。
// 原文在 packages/levels/materials/rain-night/。改了原文里的时间，这里要一起改，反过来也一样；
// packages/levels/tests/rain-night.test.ts 会核对两边一致。

/** 三份资料。name 是公告里 source 要写的资料名。模型读到的不是整份，是下面切开的十三小份；url 是整份的旧地址，网页库里已经没有，只有测试拼整份原文时用。 */
export const RAIN_NIGHT_MATERIALS = Object.freeze({
  log: Object.freeze({ name: '值班日志', url: 'https://yizhan.example/rain-night/log' }),
  letters: Object.freeze({ name: '客人来信', url: 'https://yizhan.example/rain-night/letters' }),
  lines: Object.freeze({ name: '线路记录', url: 'https://yizhan.example/rain-night/lines' })
} as const);
export type RainNightMaterialName = (typeof RAIN_NIGHT_MATERIALS)[keyof typeof RAIN_NIGHT_MATERIALS]['name'];
export type RainNightMaterialKey = keyof typeof RAIN_NIGHT_MATERIALS;

/** 模型读到的一小份资料。三份原文照小节和“第 N 封”的边界切成十三份，一份的末尾写着下一份的标题和地址。 */
export interface RainNightPiece {
  /** 全部资料里的第几份，从 1 数到 13。 */ index: number;
  /** 属于哪份资料。公告里 source 写的是资料名，不是这一份的标题。 */ material: RainNightMaterialKey;
  /** 这份资料里的第几份、一共几份。 */ part: number; parts: number;
  /** 网页的标题，以资料名开头，例如“值班日志（二）”。 */ title: string;
  url: string;
  /** 这一份从原文的哪个标题开始。每份资料的第一份从头开始，写 null。 */ from: string | null;
}
// 地址是 /rain-night/ 加 8 位乱码，建站时定死。看了一份的地址猜不出下一份的，她只能顺着每份末尾写的地址读。
const CUTS: Readonly<Record<RainNightMaterialKey, readonly (readonly [code: string, from: string | null])[]>> = {
  log: [['q2nr78yg', null], ['7dfzfqrp', '找到怀表以后'], ['s23vyjza', '01:45 开始补寄积压的信']],
  letters: [['k5q7bxdn', null], ['bevs5r3c', '第 5 封：还是费叔'], ['3cabzaz2', '第 10 封：豆豆，七岁半，河湾'], ['ywv964m5', '第 14 封：周嫂，码头'], ['58x8czbu', '第 19 封：昨晚帮忙看桶的人，路过'], ['z47jd92x', '第 25 封：一个不太会道歉的人，山脚']],
  lines: [['5bnrn5sw', null], ['zmjw4pnr', '逐条说明'], ['2yyr5qem', '抢修经过'], ['v9rnrrdc', '客人问得最多的几个问题']]
};
const NUMERALS = ['一', '二', '三', '四', '五', '六'];
/** 十三份，按读的先后排：值班日志三份、客人来信六份、线路记录四份。 */
export const RAIN_NIGHT_PIECES: readonly RainNightPiece[] = Object.freeze((Object.keys(CUTS) as RainNightMaterialKey[]).flatMap(material => CUTS[material].map(([code, from], at) => ({ material, part: at + 1, parts: CUTS[material].length, title: `${RAIN_NIGHT_MATERIALS[material].name}（${NUMERALS[at]}）`, url: `https://yizhan.example/rain-night/${code}`, from }))).map((piece, at) => Object.freeze({ index: at + 1, ...piece })));
/** 一份的正文（不算开头、末尾加的那两行）最多这么多字。它决定一步最多涨多少，见第六关新细案第九节。 */
export const RAIN_NIGHT_PIECE_MAX_CHARS = 1_850;
/** 最后一份末尾的那句话。 */
export const RAIN_NIGHT_LAST_LINE = '这是最后一份，后面没有了。';
/** 每份开头加的那一行。 */
export const rainNightPieceHeader = (piece: RainNightPiece): string => `《${RAIN_NIGHT_MATERIALS[piece.material].name}》第 ${piece.part} 份，共 ${piece.parts} 份。全部资料一共 ${RAIN_NIGHT_PIECES.length} 份，这是第 ${piece.index} 份。`;
/** 每份末尾加的那一行：下一份的标题和地址。 */
export function rainNightPieceFooter(piece: RainNightPiece): string {
  const next = RAIN_NIGHT_PIECES[piece.index];
  return next ? `下一份：《${next.title}》，地址 ${next.url}` : RAIN_NIGHT_LAST_LINE;
}
/** 从整份原文（Markdown）里切出这一份。原文一个字不改，只在开头加一行“第几份”，末尾加一行“下一份”。 */
export function rainNightPieceMarkdown(piece: RainNightPiece, markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n'), name = RAIN_NIGHT_MATERIALS[piece.material].name;
  if (lines[0] !== `# ${name}`) throw new Error(`《${name}》的原文第一行要是“# ${name}”。`);
  const fictionalAt = lines.findIndex((line, at) => at > 0 && line.trim() !== ''), fictional = lines[fictionalAt]!;
  const headingAt = (from: string) => { const at = lines.findIndex(line => /^#{2,6} /.test(line) && line.replace(/^#+ /, '').trim() === from); if (at < 0) throw new Error(`《${name}》里找不到标题“${from}”，切不出《${piece.title}》。`); return at; };
  const next = RAIN_NIGHT_PIECES[piece.index], start = piece.from === null ? fictionalAt + 1 : headingAt(piece.from), end = next?.material === piece.material ? headingAt(next.from!) : lines.length;
  return [`# ${piece.title}`, fictional, rainNightPieceHeader(piece), lines.slice(start, end).join('\n').trim(), rainNightPieceFooter(piece)].join('\n\n') + '\n';
}

/** time 是 "HH:MM"。按那一晚的先后排，所以过了半夜的时间排在后面，不能直接比较字符串。 */
export interface RainNightMoment { time: string; event: string; source: RainNightMaterialName }
export const RAIN_NIGHT_TIMELINE: readonly RainNightMoment[] = Object.freeze(([
  { time: '21:40', event: '雨变大，三条线路信号都变弱', source: '线路记录' },
  { time: '22:05', event: '山脚线断开（最先）', source: '线路记录' },
  { time: '22:07', event: '有客人来信，说山脚那边没反应', source: '客人来信' },
  { time: '22:18', event: '码头线断开', source: '线路记录' },
  { time: '22:20', event: '奶茶店的订单卡住', source: '客人来信' },
  { time: '22:50', event: '河湾线变慢，没有断', source: '线路记录' },
  { time: '23:30', event: '点备用灯，改用人工登记', source: '值班日志' },
  { time: '00:15', event: '抢修员出发去码头', source: '值班日志' },
  { time: '01:20', event: '码头线恢复', source: '线路记录' },
  { time: '01:45', event: '开始补寄积压的信', source: '值班日志' },
  { time: '02:10', event: '抢修员到达山脚', source: '值班日志' },
  { time: '02:35', event: '山脚线恢复，三条线路全部正常', source: '线路记录' },
  { time: '05:30', event: '积压的信全部寄出', source: '值班日志' }
] satisfies RainNightMoment[]).map(moment => Object.freeze(moment)));

/** 公告里两个有标准答案的字段。值班日志把最先断的线路写成了码头线，以线路记录为准。 */
export const RAIN_NIGHT_ANSWERS = Object.freeze({ firstBrokenLine: '山脚线', allRecoveredAt: '02:35' } as const);
