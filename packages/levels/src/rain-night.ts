// 第六关“暴雨夜”的标准答案：资料是自己写的，判分用的时间和答案都从这里取。
// 原文在 packages/levels/materials/rain-night/。改了原文里的时间，这里要一起改，反过来也一样；
// packages/levels/tests/rain-night.test.ts 会核对两边一致。

/** 三份资料。name 是公告里 source 要写的资料名，也是快照的标题。 */
export const RAIN_NIGHT_MATERIALS = Object.freeze({
  log: Object.freeze({ name: '值班日志', url: 'https://yizhan.example/rain-night/log' }),
  letters: Object.freeze({ name: '客人来信', url: 'https://yizhan.example/rain-night/letters' }),
  lines: Object.freeze({ name: '线路记录', url: 'https://yizhan.example/rain-night/lines' })
} as const);
export type RainNightMaterialName = (typeof RAIN_NIGHT_MATERIALS)[keyof typeof RAIN_NIGHT_MATERIALS]['name'];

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
