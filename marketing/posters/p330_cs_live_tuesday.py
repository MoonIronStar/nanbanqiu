import club_social  # 版式 v4，真实俱乐部（digest/club_social/live/）

META = dict(
    id=330, slug='cs-live-tuesday', title='周二晚上，去俱乐部打双打', lines=['周二晚上，', '去俱乐部打双打'],
    style=['Club Social', '手机实屏', '深绿', '真实俱乐部'], tone='深色', demo=False, size='3:4',
    concept='发现页实屏：Carlton Gardens TC 周二晚混双，深绿夜色底',
    use='Club Social 正式站开放、且这一场核对上线后发（小红书竖图）；发前对照俱乐部官网再核一遍',
)


def svg():
    return club_social.poster('live/list', META['lines'], '几点、哪家、多少钱，翻到那天就看得见', 892, live='2027-01-01', night=True, top=606, size=88, pw=640)
