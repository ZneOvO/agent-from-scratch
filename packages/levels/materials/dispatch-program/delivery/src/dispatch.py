"""派件统计：每条线路一周派了多少件。"""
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
