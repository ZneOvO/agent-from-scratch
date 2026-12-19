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
