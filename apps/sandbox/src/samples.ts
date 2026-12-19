// 技术验证用的几个小项目：沙箱自检页、Node 里的单元测试和端到端测试都用它们。
// 照第九关的样子写：根目录一个程序、一份 CSV、tests 下面的 unittest。正式的派件程序在关卡内容里。

const REPORT = `import csv


def count_by_route(path):
    """按线路数派件记录的条数。"""
    counts = {}
    with open(path, encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            route = row["线路"].strip()
            counts[route] = counts.get(route, 0) + 1
    return counts
`;

const RECORDS = `日期,线路,件数
2026-12-14,码头线,1
2026-12-14,码头线 ,1
2026-12-15,北门线,1
`;

const testFile = (expected: number) => `import unittest

from report import count_by_route


class CountTest(unittest.TestCase):
    def test_dock_route(self):
        counts = count_by_route("data/records.csv")
        self.assertEqual(counts.get("码头线", 0), ${expected}, "码头线应为 ${expected} 件")

    def test_north_route(self):
        self.assertEqual(count_by_route("data/records.csv").get("北门线", 0), 1)
`;

export const SAMPLE_PROJECTS = Object.freeze({
  /** 两条测试都过。 */
  passing: { 'report.py': REPORT, 'data/records.csv': RECORDS, 'tests/test_report.py': testFile(2) },
  /** 一条断言没过：“2 != 3 : 码头线应为 3 件”。 */
  failing: { 'report.py': REPORT, 'data/records.csv': RECORDS, 'tests/test_report.py': testFile(3) },
  /** 测试文件导入不了。 */
  loadError: { 'report.py': REPORT, 'tests/test_report.py': 'import unittest\n\nfrom missing_module import thing\n' },
  /** 死循环，只能靠超时停下。 */
  endless: { 'tests/test_loop.py': 'import unittest\n\n\nclass LoopTest(unittest.TestCase):\n    def test_forever(self):\n        while True:\n            pass\n' },
} satisfies Record<string, Record<string, string>>);
