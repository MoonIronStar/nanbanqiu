import club_social_art as art

META = dict(
    id=293, slug='club-social-week', title='这一周球落在哪一天', lines=['这一周', '球落在哪一天'],
    style=['Club Social', '图形版'], tone='浅色', demo=True, size='3:4',
    concept='一颗球弹过一周七天，落点高低是时间',
    use='Club Social 正式站开启、有场次后发（小红书竖图）',
)


def svg():
    return art.week()
