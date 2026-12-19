import unittest
from datetime import date

from src.dispatch import load_rows, week_counts
from src.fees import month_fees, storage_fee, total_fees, to_return
from src.report import weekly_report, anniversary_summary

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


class TestReturn(unittest.TestCase):
    def test_return_on_last_day(self):
        got = to_return([("A1", date(2026, 12, 1))], date(2026, 12, 30))
        self.assertEqual(got, ["A1"], f"12 月 1 日到站，12 月 30 日是第 30 天，该退回了，实际 {got}")

    def test_keep_day_before(self):
        got = to_return([("A2", date(2026, 12, 2))], date(2026, 12, 30))
        self.assertEqual(got, [], f"12 月 2 日到站，12 月 30 日是第 29 天，还不用退，实际 {got}")


class TestAnniversarySummary(unittest.TestCase):
    def test_summary_both_ends(self):
        pickups = [
            (date(2026, 12, 27), date(2027, 1, 3)),
            (date(2026, 12, 28), date(2027, 1, 4)),
            (date(2027, 1, 3), date(2027, 1, 10)),
        ]
        got = anniversary_summary(pickups)
        want = "周年庆期间到站 2 件，少收保管费 4 元"
        self.assertEqual(got, want, f"周年庆第一天和最后一天到站的都算，应为“{want}”，实际“{got}”")

    def test_summary_middle(self):
        got = anniversary_summary([(date(2026, 12, 30), date(2027, 1, 6))])
        want = "周年庆期间到站 1 件，少收保管费 2 元"
        self.assertEqual(got, want, f"应为“{want}”，实际“{got}”")


if __name__ == "__main__":
    unittest.main()
