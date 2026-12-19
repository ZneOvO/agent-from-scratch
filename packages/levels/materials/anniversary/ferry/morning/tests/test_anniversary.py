import unittest
from datetime import date

from src.anniversary import anniversary_fee


class TestAnniversaryFee(unittest.TestCase):
    def test_first_day(self):
        got = anniversary_fee(date(2026, 12, 27), date(2027, 1, 5))
        self.assertEqual(got, 3, f"周年庆第一天到站、第 10 天来取，免 7 天，应收 3 元，实际 {got} 元")

    def test_last_day(self):
        got = anniversary_fee(date(2027, 1, 2), date(2027, 1, 8))
        self.assertEqual(got, 0, f"周年庆最后一天到站、第 7 天来取，还在免费的 7 天里，应收 0 元，实际 {got} 元")

    def test_day_before(self):
        got = anniversary_fee(date(2026, 12, 26), date(2027, 1, 2))
        self.assertEqual(got, 5, f"周年庆前一天到站，照平常免 3 天，第 8 天来取应收 5 元，实际 {got} 元")

    def test_day_after(self):
        got = anniversary_fee(date(2027, 1, 3), date(2027, 1, 7))
        self.assertEqual(got, 2, f"周年庆过了才到站，照平常免 3 天，第 5 天来取应收 2 元，实际 {got} 元")


if __name__ == "__main__":
    unittest.main()
