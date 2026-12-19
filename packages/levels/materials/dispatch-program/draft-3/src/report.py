"""把派件统计拼成周报。"""
from src.dispatch import week_counts

LINES = ["码头线", "山脚线", "河湾线"]


def weekly_report(rows, monday):
    counts = week_counts(rows, monday)
    text = [f"派件周报（{monday.month}月{monday.day}日起）"]
    for name in LINES:
        text.append(f"{name}：{counts.get(name, 0)} 件")
    text.append(f"合计：{sum(counts.values())} 件")
    busiest = min(counts, key=counts.get)
    text.append(f"最忙：{busiest}")
    return "\n".join(text)
