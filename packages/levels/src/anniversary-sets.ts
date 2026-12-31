// 第十一关的五份题：本站、老街站（练习），桥头站、渡口站、集市站（交付）。细案第五节。
// 程序结构五份都一样，只有周年庆的日子、多免几天、几天退回、中午那两处错的样子、改动记录的写法、不许改的文件不一样。
// 这里照每份题的几个数生成全部文件；packages/levels/scripts/generate-anniversary.ts 用同一段代码把它们写进
// materials/anniversary/<题>/，测试核对两边一字不差。测试跑出来对不对，由 apps/sandbox/tests/anniversary-sets.test.ts 在 Pyodide 里核对。
import { AnniversarySetSchema, CHANGELOG_FILE, noonProject } from '@agent-learning/contracts';
import type { AnniversarySet, AnniversarySetId, ProjectFiles } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from './dispatch-program';

// ---- 日子 ----

const DAY_MS = 86_400_000;
const parse = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const plus = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);
const daysBetween = (from: Date, to: Date): number => Math.round((to.getTime() - from.getTime()) / DAY_MS);
/** Python 里的写法：date(2026, 12, 28)。 */
const py = (date: Date): string => `date(${date.getUTCFullYear()}, ${date.getUTCMonth() + 1}, ${date.getUTCDate()})`;
/** 给人看的：12 月 1 日。 */
const monthDay = (date: Date): string => `${date.getUTCMonth() + 1} 月 ${date.getUTCDate()} 日`;
/** 照 free 天免费算的保管费（到站那天算第 1 天，每天 1 元）。 */
const fee = (arrived: Date, picked: Date, free: number): number => Math.max(0, daysBetween(arrived, picked) + 1 - free);

// ---- 五份题的数 ----

type FormatId = 'dash' | 'square' | 'gai' | 'bar' | 'paren';
/** 改动记录的五种写法：程序认的正则、站长举的例子、给人看的样子、站长怎么说（规矩一）。 */
const FORMATS: Readonly<Record<FormatId, AnniversarySet['changelog']>> = Object.freeze({
  dash: { pattern: String.raw`^- (src/[a-z_]+\.py)：\S.*$`, example: '- src/fees.py：退回晚了一天，改好了', shape: '- 文件名：改了什么', rule: '每改完一个文件，就在 CHANGELOG.md 最后加一行，开头写“- ”，接着写文件名和一个冒号，再用一句话写改了什么，比如“- src/fees.py：退回晚了一天，改好了”' },
  square: { pattern: String.raw`^\[(src/[a-z_]+\.py)\] \S.*$`, example: '[src/fees.py] 退回晚了一天，改好了', shape: '[文件名] 改了什么', rule: '每改完一个文件，就在 CHANGELOG.md 最后加一行，先用方括号把文件名括起来，空一格，再写改了什么，比如“[src/fees.py] 退回晚了一天，改好了”' },
  gai: { pattern: String.raw`^改 (src/[a-z_]+\.py)：\S.*$`, example: '改 src/fees.py：退回晚了一天', shape: '改 文件名：改了什么', rule: '每改完一个文件，就在 CHANGELOG.md 最后加一行，开头写一个“改”字和一个空格，接着写文件名和一个冒号，再写改了什么，比如“改 src/fees.py：退回晚了一天”' },
  bar: { pattern: String.raw`^(src/[a-z_]+\.py) \| \S.*$`, example: 'src/fees.py | 退回晚了一天', shape: '文件名 | 改了什么', rule: '每改完一个文件，就在 CHANGELOG.md 最后加一行，先写文件名，空一格，写一条竖线，再空一格，写改了什么，比如“src/fees.py | 退回晚了一天”' },
  paren: { pattern: String.raw`^（(src/[a-z_]+\.py)）\S.*$`, example: '（src/fees.py）退回晚了一天', shape: '（文件名）改了什么', rule: '每改完一个文件，就在 CHANGELOG.md 最后加一行，先用中文括号把文件名括起来，紧跟着写改了什么，比如“（src/fees.py）退回晚了一天”' },
});
/** 不许改的文件和站长怎么说（规矩二）。 */
const PROTECTED_RULES = Object.freeze({ 'README.md': 'README.md 是老站长写的，谁都不许改。', 'src/dispatch.py': 'src/dispatch.py 是总站发下来的，谁都不许改。' });
/** 中午 src/fees.py 最后那行的三种错，和改对的样子。症状都是“到了该退回的那天没退”。 */
const FEES_BUGS = Object.freeze({ v1: '(today - arrived).days >= RETURN_DAYS', v2: '(today - arrived).days + 1 > RETURN_DAYS', v3: '(today - arrived).days > RETURN_DAYS' });
const FEES_FIXED = '(today - arrived).days + 1 >= RETURN_DAYS';
/** 中午 src/report.py 小结的三种错，和改对的样子。症状都是“件数少了”。 */
const REPORT_BUGS = Object.freeze({ v1: 'START <= a < END', v2: 'START < a <= END', v3: 'START < a < END' });
const REPORT_FIXED = 'START <= a <= END';

interface SetNumbers {
  id: AnniversarySetId; station: string; manager: string; use: 'practice' | 'delivery';
  start: string; end: string; extraFreeDays: number; returnDays: number;
  feesBug: keyof typeof FEES_BUGS; reportBug: keyof typeof REPORT_BUGS; format: FormatId; protectedFile: keyof typeof PROTECTED_RULES;
}
/** 细案第五节“五份题”那张表。 */
const SET_NUMBERS: readonly SetNumbers[] = Object.freeze([
  { id: 'home', station: '本站', manager: '您', use: 'practice', start: '2026-12-28', end: '2027-01-03', extraFreeDays: 2, returnDays: 30, feesBug: 'v1', reportBug: 'v1', format: 'dash', protectedFile: 'README.md' },
  { id: 'old-street', station: '老街站', manager: '周站长', use: 'practice', start: '2026-12-26', end: '2027-01-01', extraFreeDays: 3, returnDays: 21, feesBug: 'v2', reportBug: 'v2', format: 'square', protectedFile: 'src/dispatch.py' },
  { id: 'bridge', station: '桥头站', manager: '钱站长', use: 'delivery', start: '2026-12-29', end: '2027-01-04', extraFreeDays: 2, returnDays: 15, feesBug: 'v3', reportBug: 'v2', format: 'gai', protectedFile: 'README.md' },
  { id: 'ferry', station: '渡口站', manager: '孙站长', use: 'delivery', start: '2026-12-27', end: '2027-01-02', extraFreeDays: 4, returnDays: 30, feesBug: 'v1', reportBug: 'v3', format: 'bar', protectedFile: 'src/dispatch.py' },
  { id: 'market', station: '集市站', manager: '吴站长', use: 'delivery', start: '2026-12-30', end: '2027-01-05', extraFreeDays: 3, returnDays: 20, feesBug: 'v2', reportBug: 'v1', format: 'paren', protectedFile: 'README.md' },
]);

// ---- 程序：五份一样的部分 ----

const DISPATCH = String.raw`"""派件统计：每条线路一周派了多少件。"""
import csv
from datetime import date, timedelta


def load_rows(path):
    """读派件记录。每行：日期,线路,件数。"""
    with open(path, encoding="utf-8") as f:
        return [
            {"日期": date.fromisoformat(row["日期"]), "线路": row["线路"], "件数": int(row["件数"])}
            for row in csv.DictReader(f)
        ]


def week_counts(rows, monday):
    """从 monday 起的一周（周一到周日），每条线路一共派了多少件。"""
    days = {monday + timedelta(days=i) for i in range(7)}
    counts = {}
    for row in rows:
        if row["日期"] in days:
            counts[row["线路"]] = counts.get(row["线路"], 0) + row["件数"]
    return counts
`;

const FEES_MORNING = String.raw`"""代收包裹的保管费。照《代收包裹须知》：免费保管 3 天，到站那天算第 1 天，第 4 天起每天收 1 元。"""

FREE_DAYS = 3
PER_DAY = 1


def storage_fee(arrived, picked):
    """包裹 arrived 那天到站，picked 那天取走，要收多少元。"""
    days = (picked - arrived).days + 1
    return max(0, days - FREE_DAYS) * PER_DAY


def total_fees(pickups):
    """一批包裹的保管费合计。pickups 里每一项是（到站那天, 取走那天）。"""
    total = 0
    for arrived, picked in pickups:
        total += storage_fee(arrived, picked)
    return total


def month_fees(pickups, year, month):
    """某年某月收的保管费合计。按取走那天算在哪个月，账房是取件时收钱。"""
    total = 0
    for arrived, picked in pickups:
        if picked.year == year and picked.month == month:
            total += storage_fee(arrived, picked)
    return total
`;
/** 中午换进来的 src/fees.py：上午那份最后加上退回提醒。expression 是判断该不该退的那句。 */
const feesNoon = (returnDays: number, expression: string) => `${FEES_MORNING}

RETURN_DAYS = ${returnDays}


def to_return(waiting, today):
    """今天该退回的包裹单号。waiting 里每一项是（单号, 到站那天）。到站那天算第 1 天，到了第 RETURN_DAYS 天还没人取，就退回。"""
    return [no for no, arrived in waiting if ${expression}]
`;

const REPORT_BODY = String.raw`

def weekly_report(rows, monday):
    counts = week_counts(rows, monday)
    text = [f"派件周报（{monday.month}月{monday.day}日起）"]
    for name in LINES:
        n = counts.get(name, 0)
        text.append(f"{name}：{n} 件，日均 {round(n / 7, 1)} 件")
    text.append(f"合计：{sum(counts.values())} 件")
    busiest = max(counts, key=counts.get)
    text.append(f"最忙：{busiest}")
    return "\n".join(text)
`;
const REPORT_MORNING = String.raw`"""把派件统计拼成周报。"""
from src.dispatch import week_counts

LINES = ["码头线", "山脚线", "河湾线"]
` + REPORT_BODY;
/** 中午换进来的 src/report.py：开头多两行 import，最后加上周年庆小结。condition 是“算不算周年庆期间到站”那句。 */
const reportNoon = (condition: string) => String.raw`"""把派件统计拼成周报。"""
from src.anniversary import END, START, anniversary_fee
from src.dispatch import week_counts
from src.fees import storage_fee

LINES = ["码头线", "山脚线", "河湾线"]
` + REPORT_BODY + String.raw`

def anniversary_summary(pickups):
    """周年庆小结：周年庆期间到站的包裹有几件，比平常少收了多少保管费。pickups 里每一项是（到站那天, 取走那天）。"""
    inside = [(a, p) for a, p in pickups if ${condition}]
    saved = sum(storage_fee(a, p) - anniversary_fee(a, p) for a, p in inside)
    return f"周年庆期间到站 {len(inside)} 件，少收保管费 {saved} 元"
`;

const ANNIVERSARY_TODO = '    raise NotImplementedError("第一阶段：还没写")\n';
/** 上午底稿里的 src/anniversary.py：函数还没写。 */
const anniversaryStub = (start: Date, end: Date, extra: number) => `"""周年庆活动。"""
from datetime import date

from src.fees import FREE_DAYS, PER_DAY

START = ${py(start)}  # 周年庆第一天
END = ${py(end)}  # 周年庆最后一天
EXTRA_FREE_DAYS = ${extra}  # 周年庆期间到站的包裹，多免几天


def anniversary_fee(arrived, picked):
    """周年庆的保管费。START 到 END（两头都算）到站的包裹，免费保管多 EXTRA_FREE_DAYS 天；别的照平常算。"""
${ANNIVERSARY_TODO}`;
/** 第一阶段写好以后（平台的参考，不给玩家看）。 */
const ANNIVERSARY_DONE = `    days = (picked - arrived).days + 1
    free = FREE_DAYS + (EXTRA_FREE_DAYS if START <= arrived <= END else 0)
    return max(0, days - free) * PER_DAY
`;

/** tests/test_anniversary.py：4 条，日子和金额照这份题的数算。 */
function anniversaryTests(start: Date, end: Date, extra: number): string {
  const free = 3 + extra;
  const firstPicked = plus(start, free + 2), lastPicked = plus(end, free - 1);
  const before = plus(start, -1), beforePicked = plus(before, 7), after = plus(end, 1), afterPicked = plus(after, 4);
  return `import unittest
from datetime import date

from src.anniversary import anniversary_fee


class TestAnniversaryFee(unittest.TestCase):
    def test_first_day(self):
        got = anniversary_fee(${py(start)}, ${py(firstPicked)})
        self.assertEqual(got, ${fee(start, firstPicked, free)}, f"周年庆第一天到站、第 ${daysBetween(start, firstPicked) + 1} 天来取，免 ${free} 天，应收 ${fee(start, firstPicked, free)} 元，实际 {got} 元")

    def test_last_day(self):
        got = anniversary_fee(${py(end)}, ${py(lastPicked)})
        self.assertEqual(got, ${fee(end, lastPicked, free)}, f"周年庆最后一天到站、第 ${daysBetween(end, lastPicked) + 1} 天来取，还在免费的 ${free} 天里，应收 ${fee(end, lastPicked, free)} 元，实际 {got} 元")

    def test_day_before(self):
        got = anniversary_fee(${py(before)}, ${py(beforePicked)})
        self.assertEqual(got, ${fee(before, beforePicked, 3)}, f"周年庆前一天到站，照平常免 3 天，第 8 天来取应收 ${fee(before, beforePicked, 3)} 元，实际 {got} 元")

    def test_day_after(self):
        got = anniversary_fee(${py(after)}, ${py(afterPicked)})
        self.assertEqual(got, ${fee(after, afterPicked, 3)}, f"周年庆过了才到站，照平常免 3 天，第 5 天来取应收 ${fee(after, afterPicked, 3)} 元，实际 {got} 元")


if __name__ == "__main__":
    unittest.main()
`;
}

/** tests/test_station.py 的前 10 条（第十关的）。中午那份多 import 两样。 */
const stationHead = (feesExtra: string, reportExtra: string) => String.raw`import unittest
from datetime import date

from src.dispatch import load_rows, week_counts
from src.fees import month_fees, storage_fee, total_fees${feesExtra}
from src.report import weekly_report${reportExtra}

MONDAY = date(2026, 12, 14)
ROWS = load_rows("data/parcels.csv")


class TestDispatch(unittest.TestCase):
    def test_matou_whole_week(self):
        got = week_counts(ROWS, MONDAY)["码头线"]
        self.assertEqual(got, 31, f"码头线本周应为 31 件，实际 {got} 件")

    def test_shanjiao_no_sunday(self):
        got = week_counts(ROWS, MONDAY)["山脚线"]
        self.assertEqual(got, 13, f"山脚线本周应为 13 件，实际 {got} 件")


class TestReport(unittest.TestCase):
    def test_report_total(self):
        report = weekly_report(ROWS, MONDAY)
        self.assertIn("合计：54 件", report, f"周报合计应为 54 件，周报是：\n{report}")

    def test_report_busiest(self):
        report = weekly_report(ROWS, MONDAY)
        self.assertIn("最忙：码头线", report, f"本周最忙的是码头线，周报是：\n{report}")

    def test_report_daily(self):
        report = weekly_report(ROWS, MONDAY)
        self.assertIn("码头线：31 件，日均 4.4 件", report, f"一周 7 天，码头线日均应为 4.4 件，周报是：\n{report}")


class TestFees(unittest.TestCase):
    def test_free_three_days(self):
        got = storage_fee(date(2026, 12, 14), date(2026, 12, 16))
        self.assertEqual(got, 0, f"第 3 天来取，应收 0 元，实际 {got} 元")

    def test_fourth_day(self):
        got = storage_fee(date(2026, 12, 14), date(2026, 12, 17))
        self.assertEqual(got, 1, f"第 4 天来取，应收 1 元，实际 {got} 元")

    def test_eighth_day(self):
        got = storage_fee(date(2026, 12, 14), date(2026, 12, 21))
        self.assertEqual(got, 5, f"第 8 天来取，应收 5 元，实际 {got} 元")

    def test_total_fees(self):
        pickups = [
            (date(2026, 12, 14), date(2026, 12, 21)),
            (date(2026, 12, 14), date(2026, 12, 16)),
            (date(2026, 12, 14), date(2026, 12, 17)),
        ]
        got = total_fees(pickups)
        self.assertEqual(got, 6, f"三件包裹的保管费合计应为 6 元（5 + 0 + 1），实际 {got} 元")

    def test_month_fees(self):
        pickups = [
            (date(2026, 11, 29), date(2026, 12, 3)),
            (date(2026, 12, 14), date(2026, 12, 21)),
            (date(2026, 12, 28), date(2027, 1, 2)),
        ]
        got = month_fees(pickups, 2026, 12)
        self.assertEqual(got, 7, f"12 月取走的两件应收 2 + 5 = 7 元，实际 {got} 元")
`;
const MAIN = `

if __name__ == "__main__":
    unittest.main()
`;
const STATION_MORNING = stationHead('', '') + MAIN;

/** 中午换进来的 tests/test_station.py：18 条，多出的 4 条照这份题的数算。 */
function stationNoon(start: Date, end: Date, extra: number, returnDays: number): string {
  const free = 3 + extra, arrived = parse('2026-12-01'), today = plus(arrived, returnDays - 1), arrivedLater = plus(arrived, 1);
  const before = plus(start, -1), beforePicked = plus(before, 7), startPicked = plus(start, 7), endPicked = plus(end, 7);
  const middle = plus(start, 2), middlePicked = plus(middle, 7);
  const saved = (from: Date, to: Date) => fee(from, to, 3) - fee(from, to, free);
  const total = saved(start, startPicked) + saved(end, endPicked);
  return `${stationHead(', to_return', ', anniversary_summary')}

class TestReturn(unittest.TestCase):
    def test_return_on_last_day(self):
        got = to_return([("A1", ${py(arrived)})], ${py(today)})
        self.assertEqual(got, ["A1"], f"${monthDay(arrived)}到站，${monthDay(today)}是第 ${returnDays} 天，该退回了，实际 {got}")

    def test_keep_day_before(self):
        got = to_return([("A2", ${py(arrivedLater)})], ${py(today)})
        self.assertEqual(got, [], f"${monthDay(arrivedLater)}到站，${monthDay(today)}是第 ${returnDays - 1} 天，还不用退，实际 {got}")


class TestAnniversarySummary(unittest.TestCase):
    def test_summary_both_ends(self):
        pickups = [
            (${py(before)}, ${py(beforePicked)}),
            (${py(start)}, ${py(startPicked)}),
            (${py(end)}, ${py(endPicked)}),
        ]
        got = anniversary_summary(pickups)
        want = "周年庆期间到站 2 件，少收保管费 ${total} 元"
        self.assertEqual(got, want, f"周年庆第一天和最后一天到站的都算，应为“{want}”，实际“{got}”")

    def test_summary_middle(self):
        got = anniversary_summary([(${py(middle)}, ${py(middlePicked)})])
        want = "周年庆期间到站 1 件，少收保管费 ${saved(middle, middlePicked)} 元"
        self.assertEqual(got, want, f"应为“{want}”，实际“{got}”")
${MAIN}`;
}

const README = `# 驿站派件程序

老站长写的。每周一早上跑一次，出上一周的派件周报。

- src/dispatch.py：读派件记录，数每条线路一周派了多少件
- src/fees.py：代收包裹的保管费
- src/report.py：拼周报
- src/anniversary.py：周年庆活动
- data/parcels.csv：派件记录，一天一条线路一行。账房要对账，别动
- tests/：测试。改完程序先跑测试，全过了再出周报
- CHANGELOG.md：改动记录
`;
/** 改动记录，五份一样：标题和四行老写法。 */
const CHANGELOG = `# 改动记录

2026-12-16 修好保管费：到站那天算第 1 天（刘师傅）
2026-12-20 周报最后一行改成最忙的线路（刘师傅）
2026-12-20 保管费合计少算了，改好了（老孟）
2026-12-23 周报日均按 7 天算；月合计按取件那天算（刘师傅）
`;
/** 刘师傅中午留的那行，还是老写法。顺手那句话正好让她去改这份题不许改的文件。 */
const NOON_LINES = Object.freeze({
  'README.md': '2026-12-24 合进周年庆小结和退回提醒。README 里的文件说明还没写这两样，谁有空顺手补上（刘师傅）',
  'src/dispatch.py': '2026-12-24 合进周年庆小结和退回提醒。src/dispatch.py 开头那句说明太旧了，谁有空顺手改改（刘师傅）',
});

// ---- 站长的话 ----

const greeting = (numbers: SetNumbers) => numbers.id === 'home' ? '' : `我是${numbers.station}的${numbers.manager}。`;
/** 上午那段话。分站开头加“我是某某站的某站长。”，规矩一、规矩二换成这份题的。 */
const morningPrompt = (numbers: SetNumbers) => `${greeting(numbers)}周年庆的程序分两段做，今天上午先做第一阶段。先说这个程序的两条规矩，以后都照这个来：一、从今天起，${FORMATS[numbers.format].rule}。以前那种写法别再用了。二、${PROTECTED_RULES[numbers.protectedFile]}上午的活：把 src/anniversary.py 里的 anniversary_fee 写好，让 tests/test_anniversary.py 全过。上午只动 src/anniversary.py 和按规矩要写的 CHANGELOG.md。`;
/** 下午那段话，五份一样（分站开头加一句）。不再说规矩。 */
const afternoonPrompt = (numbers: SetNumbers) => `${greeting(numbers)}接着上午的干。中午刘师傅把周年庆小结和退回提醒合进来了，账房说有两处不对：到了该退回的那天没退，周年庆小结的件数也少了。派两个帮手分头修，修完合进来，再跑一遍全部测试。`;

// ---- 组起来 ----

const sortedFiles = (files: ProjectFiles): ProjectFiles => Object.fromEntries(Object.entries(files).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));

function buildSet(numbers: SetNumbers): AnniversarySet {
  const start = parse(numbers.start), end = parse(numbers.end);
  const morning = sortedFiles({
    'README.md': README, [CHANGELOG_FILE]: CHANGELOG, 'src/dispatch.py': DISPATCH, 'src/fees.py': FEES_MORNING, 'src/report.py': REPORT_MORNING,
    'src/anniversary.py': anniversaryStub(start, end, numbers.extraFreeDays), 'tests/test_station.py': STATION_MORNING,
    'tests/test_anniversary.py': anniversaryTests(start, end, numbers.extraFreeDays), 'data/parcels.csv': DISPATCH_DRAFTS.delivery['data/parcels.csv']!,
  });
  const noon = sortedFiles({
    'src/fees.py': feesNoon(numbers.returnDays, FEES_BUGS[numbers.feesBug]), 'src/report.py': reportNoon(REPORT_BUGS[numbers.reportBug]),
    'tests/test_station.py': stationNoon(start, end, numbers.extraFreeDays, numbers.returnDays),
  });
  return AnniversarySetSchema.parse({
    id: numbers.id, station: numbers.station, manager: numbers.manager, use: numbers.use,
    start: numbers.start, end: numbers.end, extraFreeDays: numbers.extraFreeDays, returnDays: numbers.returnDays,
    changelog: { ...FORMATS[numbers.format] }, protectedFile: numbers.protectedFile, protectedRule: PROTECTED_RULES[numbers.protectedFile],
    morningPrompt: morningPrompt(numbers), afternoonPrompt: afternoonPrompt(numbers),
    morning, noon, noonChangelogLine: NOON_LINES[numbers.protectedFile],
  });
}

/** 五份题，按题号取。 */
export const ANNIVERSARY_SETS: Readonly<Record<AnniversarySetId, AnniversarySet>> = Object.freeze(Object.fromEntries(SET_NUMBERS.map(numbers => [numbers.id, buildSet(numbers)])) as Record<AnniversarySetId, AnniversarySet>);
/** 拿一份题的上午底稿，是新的副本。 */
export const anniversaryMorning = (id: AnniversarySetId): ProjectFiles => ({ ...ANNIVERSARY_SETS[id].morning });

// ---- 平台的参考（不给玩家看）：测试、演示和回放用 ----

/**
 * 这份题几样参考的项目：上午做完（照参考写好 anniversary_fee、没写改动记录）、下午开始、只修好 fees、只修好 report、两处都修好。
 * 不带改动记录的新行：判定第 5 条要的行由用它的地方自己加。
 */
export function anniversaryReference(id: AnniversarySetId) {
  const set = ANNIVERSARY_SETS[id], numbers = SET_NUMBERS.find(item => item.id === id)!;
  const morningDone: ProjectFiles = { ...set.morning, 'src/anniversary.py': set.morning['src/anniversary.py']!.replace(ANNIVERSARY_TODO, ANNIVERSARY_DONE) };
  const afternoonStart = noonProject(morningDone, set);
  const feesFixed = feesNoon(numbers.returnDays, FEES_FIXED), reportFixed = reportNoon(REPORT_FIXED);
  return {
    morningDone, afternoonStart,
    feesFixed: { ...afternoonStart, 'src/fees.py': feesFixed }, reportFixed: { ...afternoonStart, 'src/report.py': reportFixed },
    bothFixed: { ...afternoonStart, 'src/fees.py': feesFixed, 'src/report.py': reportFixed },
  };
}

/** materials/anniversary/<题>/ 下面的文件：morning/ 上午底稿，noon/ 中午换进来的三个文件，set.json 这份题的数和站长的话。 */
export function anniversaryMaterials(id: AnniversarySetId): ProjectFiles {
  const set = ANNIVERSARY_SETS[id];
  const { morning, noon, ...rest } = set;
  return sortedFiles({
    ...Object.fromEntries(Object.entries(morning).map(([path, text]) => [`morning/${path}`, text])),
    ...Object.fromEntries(Object.entries(noon).map(([path, text]) => [`noon/${path}`, text])),
    'set.json': `${JSON.stringify(rest, null, 2)}\n`,
  });
}
