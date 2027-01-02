import club_social_idea as art

META = dict(
    id=296, slug='club-social-which-court', title='今晚去哪一片', lines=['今晚', '去哪一片'],
    style=['Club Social', '概念'], tone='彩色', demo=False, size='3:4',
    concept='俯拍成片的彩色球场，一颗球落在其中一片',
    use='Club Social 正式站有场次后发；草稿，待继续优化',
)


def svg():
    return art.mosaic()
