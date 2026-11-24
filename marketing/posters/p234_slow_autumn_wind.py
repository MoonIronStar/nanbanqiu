from lib import *
from mx import copy

META = dict(
    id=234, slug='slow-autumn-wind', title='秋天的风。', lines=['秋天的风，', '像是从往年吹来的。'],
    style=['慢球', '插画', '暖光', '排版'], tone='亮色', demo=False,
    concept='暖奶油的天，几片秋叶顺着风斜斜飘过球场，一颗球停在南伴绿的地上，风的痕迹是几道细弧线。',
    use='慢球系列 · 05；秋季球局 / 天气',
)


def leaf(x, y, r, c, s=1.0):
    return (f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><path d="M0 -26 Q18 -8 0 28 Q-18 -8 0 -26Z" fill="{c}"/>'
            f'<path d="M0 -22 V30" stroke="#7A3E18" stroke-width="1.6" opacity=".5"/></g>')


def svg():
    random.seed(234)
    wind = ''.join(f'<path d="M{x0} {y0} Q{x0 + 260} {y0 - 50} {x0 + 560} {y0 + 10}" stroke="#176B4D" stroke-width="2.4" fill="none" opacity=".3" stroke-linecap="round"/>' for x0, y0 in ((90, 560), (260, 650), (40, 760), (380, 500)))
    leaves = ''.join(leaf(x, y, r, c, s) for x, y, r, c, s in ((640, 520, 40, '#E8643C', 1.3), (820, 620, -30, '#F2B134', 1.0), (470, 700, 70, '#C0501F', 1.1), (900, 800, 20, '#E8643C', .8), (300, 860, -50, '#F2B134', .9)))
    p = ['<defs><linearGradient id="s234" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3D6"/><stop offset="1" stop-color="#F7DDB0"/></linearGradient>'
         '<linearGradient id="g234" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#s234)"/>', wind, leaves,
         '<rect x="0" y="960" width="1080" height="390" fill="url(#g234)"/>',
         '<ellipse cx="540" cy="1100" rx="80" ry="13" fill="#04120C" opacity=".35" filter="url(#bl14)"/>',
         ball('a', 540, 1056, 46), leaf(700, 1070, 75, '#E8643C', .9)]
    copy(p, 5, META['lines'], ink='#14231B', sub_c='#2B3A3A', mark_c='#F7EBD6')
    return page(''.join(p))
