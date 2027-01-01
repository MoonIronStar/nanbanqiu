import club_social  # 版式 v4，真实俱乐部（digest/club_social/live/）

META = dict(
    id=332, slug='cs-live-next', title='这周没空，还有下周二', lines=['这周没空，', '还有下周二'],
    style=['Club Social', '手机实屏', '象牙白', '真实俱乐部'], tone='浅色', demo=False, size='3:4',
    concept='详情实屏：往后几个周二的日期，公共假期会标出来',
    use='Club Social 正式站开放、且这一场核对上线后发（小红书竖图）；发前对照俱乐部官网再核一遍',
)


def svg():
    return club_social.poster('live/detail_next', META['lines'], '往后几场的日期，也一起列着', 748, live='2027-01-01')
