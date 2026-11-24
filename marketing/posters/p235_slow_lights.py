from lib import *
from mx import copy

META = dict(
    id=235, slug='slow-lights', title='灯亮起来以后。', lines=['球场的灯亮起来以后，', '一天才慢慢结束。'],
    style=['慢球', '插画', '暖光', '排版'], tone='深色', demo=False,
    concept='靛蓝的傍晚天，一根灯杆的暖黄灯光打下来，把球场罩成一锥金绿，一颗球停在光里。天黑了，场上是暖的。',
    use='慢球系列 · 06；夜场 / 傍晚球局',
)


def svg():
    random.seed(235)
    stars = ''.join(f'<circle cx="{random.randint(60, 1020)}" cy="{random.randint(40, 600)}" r="{random.choice([1.2, 1.8, 2.4])}" fill="#FFF3D6" opacity="{random.uniform(.3, .8):.2f}"/>' for _ in range(36))
    p = ['<defs><linearGradient id="s235" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262B74"/><stop offset=".7" stop-color="#5A4A8E"/><stop offset="1" stop-color="#C77A72"/></linearGradient>'
         '<linearGradient id="g235" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A8A5F"/><stop offset="1" stop-color="#14603F"/></linearGradient>'
         '<linearGradient id="c235" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7B0" stop-opacity=".6"/><stop offset="1" stop-color="#FFE7B0" stop-opacity=".12"/></linearGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#s235)"/>', stars,
         '<rect x="0" y="900" width="1080" height="450" fill="url(#g235)"/>',
         '<path d="M830 440 L330 1250 L1010 1250Z" fill="url(#c235)"/>',
         '<ellipse cx="660" cy="1190" rx="330" ry="54" fill="#FFE7B0" opacity=".28" filter="url(#bl28)"/>',
         '<rect x="822" y="420" width="16" height="500" fill="#EADFC6"/>',
         '<rect x="774" y="396" width="112" height="34" rx="8" fill="#F4EED8"/><circle cx="830" cy="416" r="90" fill="#FFE7B0" opacity=".35" filter="url(#bl28)"/>'
         '<rect x="790" y="410" width="80" height="14" rx="6" fill="#FFF3C8"/>',
         '<ellipse cx="620" cy="1150" rx="70" ry="12" fill="#04120C" opacity=".35" filter="url(#bl14)"/>',
         ball('a', 620, 1106, 46)]
    copy(p, 6, META['lines'], y=210, size=64, lh=100)
    return page(''.join(p))
