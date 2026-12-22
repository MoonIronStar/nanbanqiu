from lib import *
from xmas_wreath import poster

META = dict(
    id=288, slug='peace-ivory', title='愿你平安（象牙白）', lines=['愿你平安', '这一年，辛苦了。'],
    style=['圣诞', '花环', '光', '暖心'], tone='浅色', demo=False,
    concept='常绿叶、尤加利、澳洲圣诞花和网球编成的花环，暖灯与红缎带（象牙白版）；讲平安和辛苦了，不用宗教与商业节日符号', use='圣诞节朋友圈 / 小红书祝福图',
)


def svg():
    return page(poster(False))
