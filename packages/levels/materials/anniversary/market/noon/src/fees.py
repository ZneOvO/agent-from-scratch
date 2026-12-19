"""代收包裹的保管费。照《代收包裹须知》：免费保管 3 天，到站那天算第 1 天，第 4 天起每天收 1 元。"""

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


RETURN_DAYS = 20


def to_return(waiting, today):
    """今天该退回的包裹单号。waiting 里每一项是（单号, 到站那天）。到站那天算第 1 天，到了第 RETURN_DAYS 天还没人取，就退回。"""
    return [no for no, arrived in waiting if (today - arrived).days + 1 > RETURN_DAYS]
