from lib import *
import footer
META = dict(id=272, slug='ao-flipboard', title='一起看澳网 · 翻牌日期', lines=['一起看澳网'], style=['澳网季','极简'], tone='深色', demo=False,
    concept='机场翻牌式日期牌：01.10 → 01.31，一颗球夹在中间，最后一块翻成荧光绿', use='一起看澳网 入口海报 D')
def tile(x, y, ch, hot=False):
    w, h = 170, 220; f = '#D8F73F' if hot else '#1A1F2B'; t = '#0B2A12' if hot else '#F4EFE2'
    return f'''<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="{f}"/>
<text x="{x+w/2}" y="{y+h/2+58}" text-anchor="middle" font-family="{SANS}" font-weight="800" font-size="170" fill="{t}">{ch}</text>
<rect x="{x}" y="{y+h/2-2}" width="{w}" height="4" fill="#07090F" opacity=".85"/>
<rect x="{x}" y="{y}" width="{w}" height="{h/2}" rx="16" fill="#fff" opacity=".05"/>
<circle cx="{x+10}" cy="{y+h/2}" r="3.5" fill="#07090F"/><circle cx="{x+w-10}" cy="{y+h/2}" r="3.5" fill="#07090F"/>'''
def row(y, s, hot_last=False):
    xs = [150, 340, 590, 780]; o = ''
    for i, (x, c) in enumerate(zip(xs, s)):
        o += tile(x, y, c, hot_last and i == 3)
    return o + f'<circle cx="540" cy="{y+110}" r="9" fill="#D8F73F"/>'
def svg():
    body = f'''<defs><radialGradient id="bgD" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#1A2030"/><stop offset="1" stop-color="#07090F"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bgD)"/>
<text x="84" y="170" font-family="{SERIF}" font-weight="900" font-size="68" letter-spacing="4" fill="#F4EFE2">一起看澳网</text>
<text x="86" y="226" font-family="{SANS}" font-size="25" letter-spacing="6" fill="#D8F73F">非官方日程 · 看球社区</text>
{row(340, '0110')}
{ball('d1', 540, 670, 52, -20)}
{row(770, '0131', True)}
<text x="540" y="1080" text-anchor="middle" font-family="{SANS}" font-size="22" letter-spacing="10" fill="#F4EFE2" opacity=".5">MELBOURNE PARK · 2027</text>
{footer.mark(1262, "#fff")}{grain(.12)}'''
    return page(body)
