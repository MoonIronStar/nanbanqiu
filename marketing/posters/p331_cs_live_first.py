import club_social  # 版式 v4，真实俱乐部（digest/club_social/live/）

META = dict(
    id=331, slug='cs-live-first', title='第一次去，也不用打听', lines=['第一次去，', '也不用打听'],
    style=['Club Social', '手机实屏', '象牙白', '真实俱乐部'], tone='浅色', demo=False, size='3:4',
    concept='详情实屏：会员 5 元、非会员 10 元，非会员能去、要先订位',
    use='Club Social 正式站开放、且这一场核对上线后发（小红书竖图）；发前对照俱乐部官网再核一遍',
)


def svg():
    return club_social.poster('live/detail', META['lines'], '能不能去、怎么报名、多少钱，都在一页', 748, live='2027-01-01')
