from lib import *
from mx import copy
from assets.scenery import leaf as _leaf, wind_lines, sky_ground


def leaf(*a):
    return _leaf(*a).svg

META = dict(
    id=234, slug='slow-autumn-wind', title='秋天的风。', lines=['秋天的风，', '像是从往年吹来的。'],
    style=['慢球', '插画', '暖光', '排版'], tone='亮色', demo=False,
    concept='暖奶油的天，几片秋叶顺着风斜斜飘过球场，一颗球停在南伴绿的地上，风的痕迹是几道细弧线。',
    use='慢球系列 · 05；秋季球局 / 天气',
)


def svg():
    random.seed(234)
    wind = wind_lines(((90, 560), (260, 650), (40, 760), (380, 500))).svg
    leaves = ''.join(leaf(x, y, r, c, s) for x, y, r, c, s in ((640, 520, 40, '#E8643C', 1.3), (820, 620, -30, '#F2B134', 1.0), (470, 700, 70, '#C0501F', 1.1), (900, 800, 20, '#E8643C', .8), (300, 860, -50, '#F2B134', .9)))
    p = [sky_ground(234, part='sky').svg, wind, leaves,
         sky_ground(234, part='ground').svg,
         '<ellipse cx="540" cy="1100" rx="80" ry="13" fill="#04120C" opacity=".35" filter="url(#bl14)"/>',
         ball('a', 540, 1056, 46), leaf(700, 1070, 75, '#E8643C', .9)]
    copy(p, 5, META['lines'], ink='#14231B', sub_c='#2B3A3A', mark_c='#F7EBD6')
    return page(''.join(p))
