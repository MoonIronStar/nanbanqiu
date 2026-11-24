from lib import *
from mx import copy

META = dict(
    id=237, slug='slow-wind', title='交给风。', lines=['球打出去以后，', '剩下的交给风。'],
    style=['慢球', '极简', '排版'], tone='亮色', demo=False,
    concept='很大的一片淡青天，几道长长的风线，一颗小小的球飞得很远，下面是一线绿地。人小天地大。',
    use='慢球系列 · 08；发球 / 放下结果',
)


def svg():
    wind = ''.join(f'<path d="M{x} {y} Q{x + 320} {y - 70} {x + 700} {y + 20}" stroke="#176B4D" stroke-width="2.4" fill="none" opacity=".28" stroke-linecap="round"/>' for x, y in ((-40, 520), (120, 640), (-80, 760), (260, 470), (40, 880)))
    p = ['<defs><linearGradient id="s237" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6F2E6"/><stop offset="1" stop-color="#F7F1DD"/></linearGradient>'
         '<linearGradient id="g237" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#s237)"/>', wind,
         '<path d="M260 960 Q540 600 840 560" stroke="#176B4D" stroke-width="3" stroke-dasharray="3 16" stroke-linecap="round" fill="none" opacity=".6"/>',
         ball('a', 856, 556, 30),
         '<rect x="0" y="1010" width="1080" height="340" fill="url(#g237)"/>']
    copy(p, 8, META['lines'], ink='#14231B', sub_c='#2B3A3A', mark_c='#F7EBD6')
    return page(''.join(p))
