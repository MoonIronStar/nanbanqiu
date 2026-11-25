from lib import *
from mx import copy
from assets.scenery import net

META = dict(
    id=232, slug='slow-dusk', title='黄昏落在球网上。', lines=['黄昏落在球网上，', '像一段旧日子', '没有走远。'],
    style=['慢球', '插画', '暖光', '排版'], tone='深色', demo=False,
    concept='靛蓝渐变到暖橘的黄昏天，一轮低低的落日被球网切成一格一格，南伴绿的场地上有一颗球。天黑也是暖的。',
    use='慢球系列 · 03；夜场 / 傍晚球局',
)


def svg():
    random.seed(232)
    stars = ''.join(f'<circle cx="{random.randint(60, 1020)}" cy="{random.randint(40, 520)}" r="{random.choice([1.2, 1.6, 2.2])}" fill="#FFF3D6" opacity="{random.uniform(.35, .85):.2f}"/>' for _ in range(40))
    p = ['<defs><linearGradient id="s232" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A2F78"/><stop offset=".55" stop-color="#8A4F8C"/><stop offset=".85" stop-color="#F0925A"/><stop offset="1" stop-color="#F7C27A"/></linearGradient>'
         '<linearGradient id="g232" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F7A56"/><stop offset="1" stop-color="#0E5139"/></linearGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#s232)"/>', stars,
         '<circle cx="540" cy="880" r="250" fill="#FFD9A0" opacity=".4" filter="url(#bl60)"/>',
         '<circle cx="540" cy="860" r="120" fill="#FFE7B0"/>',
         '<rect x="0" y="920" width="1080" height="430" fill="url(#g232)"/>',
         net(150, 950, 700, 938).svg,
         '<ellipse cx="400" cy="1110" rx="70" ry="12" fill="#04120C" opacity=".35" filter="url(#bl14)"/>',
         ball('a', 400, 1070, 42)]
    copy(p, 3, META['lines'], total=4, y=200, size=62, lh=96, mark_c='#F7EBD6')
    return page(''.join(p))
