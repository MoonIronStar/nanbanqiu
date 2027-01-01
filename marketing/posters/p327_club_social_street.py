import club_social_evening as art

META = dict(
    id=327, slug='club-social-street', title='出门往有灯的地方走', lines=['出门', '往有灯的地方走'],
    style=['Club Social', '一个晚上'], tone='彩色', demo=True, size='3:4',
    concept='夜里一条街，家家有人背着拍子出门，往街尽头亮灯的俱乐部走',
    use='Club Social 正式站有场次后发（小红书竖图，三张连发）；草稿，待所有者挑',
)


def svg():
    return art.street()
