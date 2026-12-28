import club_social_art as art

META = dict(
    id=293, slug='club-social-week', title='周几想打球就翻到那一天', lines=['周几想打球', '就翻到那一天'],
    style=['Club Social', '图形版'], tone='浅色', demo=True, size='3:4',
    concept='一周七行的日程卡，当天一行深色带新球',
    use='Club Social 正式站开启、有场次后发（小红书竖图）',
)


def svg():
    return art.week()
