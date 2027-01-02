import club_social  # 版式 v5

META = dict(
    id=289, slug='club-social-tonight', title='今晚哪家俱乐部有 Social', lines=['今晚，哪家俱乐部', '有 Social'],
    style=['Club Social', '手机实屏', '象牙白'], tone='浅色', demo=True, size='3:4',
    concept='发现页的 Club Social 列表实屏：几点、哪家、多远、多少钱',
    use='Club Social 正式站开启后发（小红书竖图）',
)


def svg():
    return club_social.poster('list', META['lines'], '几点、哪家、多远、多少钱，排在一起', 728)
