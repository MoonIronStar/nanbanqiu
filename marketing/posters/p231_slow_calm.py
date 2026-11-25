from lib import *
from mx import copy

META = dict(
    id=231, slug='slow-calm', title='不着急。', lines=['真正的高手，', '都有一种不着急。'],
    style=['慢球', '极简', '排版', '静物'], tone='亮色', demo=False,
    concept='奶油色的天，一道南伴绿的地平线，一颗球安静地停在线上，影子很淡。球是静的，字是慢的。',
    use='慢球系列 · 02；心态 / 发球前的深呼吸',
)


def svg():
    p = ['<defs><radialGradient id="s231" cx=".28" cy=".05" r=".9"><stop offset="0" stop-color="#FFF6DF"/><stop offset="1" stop-color="#F3EFE4"/></radialGradient>'
         '<linearGradient id="g231" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#s231)"/>',
         '<rect x="0" y="900" width="1080" height="450" fill="url(#g231)"/>',
         '<ellipse cx="560" cy="912" rx="150" ry="14" fill="#04120C" opacity=".35" filter="url(#bl14)"/>',
         ball('a', 540, 760, 140)]
    copy(p, 2, META['lines'], total=4, ink='#14231B', sub_c='#2B3A3A', mark_c='#F7EBD6')
    return page(''.join(p))
