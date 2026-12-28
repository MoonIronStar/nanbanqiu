import club_social  # 版式 v5

META = dict(
    id=291, slug='club-social-booking', title='要订位的先知道', lines=['要先订位的，', '出门前就知道'],
    style=['Club Social', '手机实屏', '象牙白'], tone='浅色', demo=True, size='3:4',
    concept='详情页实屏：能去，要先订位',
    use='Club Social 正式站开启后发（小红书竖图）',
)


def svg():
    return club_social.poster('detail_book', META['lines'], '要不要报名、要不要订位，详情里写清楚', 788)
