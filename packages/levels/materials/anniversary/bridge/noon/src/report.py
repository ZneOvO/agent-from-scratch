"""把派件统计拼成周报。"""
from src.anniversary import END, START, anniversary_fee
from src.dispatch import week_counts
from src.fees import storage_fee

LINES = ["码头线", "山脚线", "河湾线"]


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


def anniversary_summary(pickups):
    """周年庆小结：周年庆期间到站的包裹有几件，比平常少收了多少保管费。pickups 里每一项是（到站那天, 取走那天）。"""
    inside = [(a, p) for a, p in pickups if START < a <= END]
    saved = sum(storage_fee(a, p) - anniversary_fee(a, p) for a, p in inside)
    return f"周年庆期间到站 {len(inside)} 件，少收保管费 {saved} 元"
