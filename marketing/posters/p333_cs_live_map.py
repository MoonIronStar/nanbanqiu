import club_social  # 版式 v4，真实俱乐部（digest/club_social/live/）

META = dict(
    id=333, slug='cs-live-map', title='球场在哪，地图上看一眼', lines=['球场在哪，', '地图上看一眼'],
    style=['Club Social', '手机实屏', '象牙白', '真实俱乐部'], tone='浅色', demo=False, size='3:4',
    concept='地图实屏：Carlton Gardens TC 的图钉和场次卡（底图 © OpenStreetMap © CARTO）',
    use='Club Social 正式站开放、且这一场核对上线后发（小红书竖图）；发前对照俱乐部官网再核一遍',
)


def svg():
    return club_social.poster('live/map', META['lines'], '俱乐部和几点开始，直接标在图上', 785, live='2027-01-01')
