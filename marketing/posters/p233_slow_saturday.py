from lib import *
from mx import copy

META = dict(
    id=233, slug='slow-saturday', title='星期六上午。', lines=['有的人收藏球拍。', '有的人收藏', '星期六上午。'],
    style=['慢球', '极简', '排版', '静物', '暖光'], tone='亮色', demo=False,
    concept='一张撕历的星期六：南伴绿抬头、一个大大的 8:00，旁边落着一颗球。收藏的不是东西，是一个固定的上午。',
    use='慢球系列 · 04；周末固定球局 / 找固定球友',
)


def svg():
    p = ['<defs><radialGradient id="s233" cx=".25" cy=".05" r=".95"><stop offset="0" stop-color="#FFF1CC"/><stop offset="1" stop-color="#F7EBD6"/></radialGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#s233)"/>',
         '<rect x="0" y="1080" width="1080" height="270" fill="#176B4D"/>',
         '<ellipse cx="560" cy="1090" rx="250" ry="22" fill="#5A3E22" opacity=".28" filter="url(#bl14)"/>',
         '<rect x="350" y="590" width="420" height="500" rx="26" fill="#FFFDF6"/>',
         '<path d="M350 616 a26 26 0 0 1 26 -26 H744 a26 26 0 0 1 26 26 V690 H350Z" fill="#176B4D"/>',
         f'<text x="560" y="662" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="34" letter-spacing="10" fill="#F7EBD6">SATURDAY</text>',
         f'<text x="560" y="880" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="150" letter-spacing="2" fill="#14231B">8:00</text>',
         f'<text x="560" y="960" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="30" letter-spacing="14" fill="#6A7A70">AM</text>',
         '<rect x="440" y="1000" width="240" height="4" rx="2" fill="#176B4D" opacity=".5"/>',
         ball('a', 790, 1030, 56)]
    copy(p, 4, META['lines'], total=4, ink='#14231B', sub_c='#2B3A3A', mark_c='#F7EBD6', y=200, size=62, lh=96)
    return page(''.join(p))
