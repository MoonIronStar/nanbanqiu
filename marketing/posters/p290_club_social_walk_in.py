import club_social  # 版式 v5

META = dict(
    id=290, slug='club-social-walk-in', title='非会员能不能去', lines=['非会员能不能去，', '点开就写着'],
    style=['Club Social', '手机实屏', '象牙白'], tone='浅色', demo=True, size='3:4',
    concept='详情页实屏：能去，不用报名',
    use='Club Social 正式站开启后发（小红书竖图）',
)


def svg():
    return club_social.poster('detail_go', META['lines'], '费用、水平、场地，也在同一页', 746)
