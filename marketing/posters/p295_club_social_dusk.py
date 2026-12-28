import club_social_art as art

META = dict(
    id=295, slug='club-social-dusk', title='下班以后哪里还有球打', lines=['下班以后', '哪里还有球打'],
    style=['Club Social', '图形版'], tone='彩色', demo=True, size='3:4',
    concept='傍晚暖灯球场，靛蓝天加暖地平线',
    use='Club Social 正式站开启、有场次后发（小红书竖图）',
)


def svg():
    return art.dusk()
