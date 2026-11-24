from lib import *
from mx import copy

META = dict(
    id=230, slug='slow-out', title='球不会一直进。', lines=['球不会一直进，', '人会一直成长。'],
    style=['慢球', '极简', '排版', '静物'], tone='深色', demo=False,
    concept='俯拍的南伴绿场地，一条白色底线，一颗球刚落在线外、留下一道轻轻的弧线。出界不是结局，字交代了后半句。',
    use='慢球系列 · 01；新手心态 / 输球后的第二天',
)


def svg():
    random.seed(230)
    p = ['<defs><linearGradient id="g230" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D7A57"/><stop offset="1" stop-color="#14603F"/></linearGradient>'
         '<linearGradient id="o230" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E5139"/><stop offset="1" stop-color="#0B3B2A"/></linearGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#g230)"/>',
         '<rect x="0" y="930" width="1080" height="420" fill="url(#o230)"/>',
         '<rect x="0" y="924" width="1080" height="14" fill="#F4EED8"/>',
         '<ellipse cx="760" cy="1056" rx="110" ry="20" fill="#04120C" opacity=".4" filter="url(#bl14)"/>',
         '<path d="M180 470 Q520 300 740 996" stroke="#F4EED8" stroke-width="3" stroke-dasharray="3 16" stroke-linecap="round" fill="none" opacity=".7"/>',
         ball('a', 760, 996, 62)]
    copy(p, 1, META['lines'], total=4)
    return page(''.join(p))
