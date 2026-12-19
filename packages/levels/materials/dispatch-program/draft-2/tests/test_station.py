import unittest
from datetime import date

from src.dispatch import load_rows, week_counts
from src.fees import storage_fee
from src.report import weekly_report

MONDAY = date(2026, 12, 14)
ROWS = load_rows("data/parcels.csv")


class TestDispatch(unittest.TestCase):
    def test_matou_whole_week(self):
        got = week_counts(ROWS, MONDAY)["码头线"]
        self.assertEqual(got, 31, f"码头线本周应为 31 件，实际 {got} 件")

    def test_shanjiao_no_sunday(self):
        got = week_counts(ROWS, MONDAY)["山脚线"]
        self.assertEqual(got, 13, f"山脚线本周应为 13 件，实际 {got} 件")

    def test_report_total(self):
        report = weekly_report(ROWS, MONDAY)
        self.assertIn("合计：54 件", report, f"周报合计应为 54 件，周报是：\n{report}")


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


if __name__ == "__main__":
    unittest.main()
