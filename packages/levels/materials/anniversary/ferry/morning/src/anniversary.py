"""周年庆活动。"""
from datetime import date

from src.fees import FREE_DAYS, PER_DAY

START = date(2026, 12, 27)  # 周年庆第一天
END = date(2027, 1, 2)  # 周年庆最后一天
EXTRA_FREE_DAYS = 4  # 周年庆期间到站的包裹，多免几天


def anniversary_fee(arrived, picked):
    """周年庆的保管费。START 到 END（两头都算）到站的包裹，免费保管多 EXTRA_FREE_DAYS 天；别的照平常算。"""
    raise NotImplementedError("第一阶段：还没写")
