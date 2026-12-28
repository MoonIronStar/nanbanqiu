import club_social_art as art

META = dict(
    id=295, slug='club-social-dusk', title='你下班了球场刚上班', lines=['你下班了', '球场刚上班'],
    style=['Club Social', '图形版'], tone='彩色', demo=True, size='3:4',
    concept='傍晚暖灯球场，靛蓝天加暖地平线',
    use='Club Social 正式站开启、有场次后发（小红书竖图）',
)


def svg():
    return art.dusk()
