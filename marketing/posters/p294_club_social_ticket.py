import club_social_art as art

META = dict(
    id=294, slug='club-social-ticket', title='出门之前先看清楚', lines=['出门之前', '先看清楚'],
    style=['Club Social', '图形版'], tone='深色', demo=True, size='3:4',
    concept='一张撕线球票：时间、能不能去、费用、水平、场地',
    use='Club Social 正式站开启、有场次后发（小红书竖图）',
)


def svg():
    return art.ticket()
