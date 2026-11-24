from lib import *
from mx import copy
from moment import racket
from assets.scenery import dots as _dots, dotted_arc

META = dict(
    id=236, slug='slow-swing', title='挥出去。', lines=['球拍挥出去。', '有些事情，', '也跟着放下。'],
    style=['慢球', '插画', '动势', '排版'], tone='深色', demo=False,
    concept='一支球拍斜斜挥过，拍头划出一道浅弧，球飞向右上；弧线上散开的小圆点是被一起放下的事。',
    use='慢球系列 · 07；解压 / 情绪出口',
)


def svg():
    random.seed(236)
    dots = _dots(((690, 760, 9, .7), (740, 700, 7, .55), (780, 660, 11, .45), (700, 640, 6, .4), (820, 740, 5, .35), (640, 700, 5, .3))).svg
    p = ['<defs><linearGradient id="g236" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D7A57"/><stop offset="1" stop-color="#0E5139"/></linearGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#g236)"/>',
         '<path d="M300 1010 Q420 700 640 760" stroke="#F7EBD6" stroke-width="22" fill="none" opacity=".16" stroke-linecap="round"/>',
         '<path d="M300 1010 Q420 700 640 760" stroke="#F7EBD6" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>',
         dots,
         dotted_arc('M700 640 Q820 520 950 470', col='#F4EED8', op=.7).svg,
         ball('a', 930, 480, 40),
         racket(250, 1230, 52, frame='#F4F1E8', grip='#1E2A22', s=1.15, sid='a')]
    copy(p, 7, META['lines'], y=200, size=64, lh=98)
    return page(''.join(p))
