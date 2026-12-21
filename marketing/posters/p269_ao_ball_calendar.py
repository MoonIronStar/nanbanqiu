from lib import *
import footer
META = dict(id=269, slug='ao-ball-calendar', title='一起看澳网 · 球点日历', lines=['一起看澳网'], style=['澳网季','极简'], tone='深色', demo=False,
    concept='1 月日历里赛期每天是一颗球：空心圈资格赛，实心球正赛，31 号最大', use='一起看澳网 入口海报 A')
def svg():
    LIME, INK = '#D8F73F', '#0B2A12'
    x0, cw, y0, rh = 150, 130, 560, 128
    g = ''
    for d in range(1, 32):
        i = 3 + d; x = x0 + (i % 7) * cw; y = y0 + (i // 7) * rh
        if d == 31:
            g += f'<circle cx="{x}" cy="{y}" r="92" fill="{LIME}" opacity=".35" filter="url(#bl14)"/>' + ball('b31', x, y, 56, -25) + f'<text x="{x}" y="{y+14}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="42" fill="{INK}">31</text>'
        elif d >= 17:
            g += ball(f'b{d}', x, y, 46, d*37 % 360) + f'<text x="{x}" y="{y+12}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="34" fill="{INK}">{d}</text>'
        elif d >= 11:
            g += f'<circle cx="{x}" cy="{y}" r="44" fill="none" stroke="{LIME}" stroke-width="3.5"/><text x="{x}" y="{y+12}" text-anchor="middle" font-family="{SERIF}" font-weight="800" font-size="34" fill="{LIME}">{d}</text>'
        elif d == 10:
            g += f'<circle cx="{x}" cy="{y}" r="44" fill="none" stroke="{LIME}" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/><text x="{x}" y="{y+12}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="34" fill="#fff">10</text>'
        else:
            g += f'<circle cx="{x}" cy="{y}" r="5" fill="#fff" opacity=".3"/>'
    body = f'''<defs><linearGradient id="bgA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B45E0"/><stop offset=".6" stop-color="#1230B0"/><stop offset="1" stop-color="#091D6E"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bgA)"/>
<circle cx="1010" cy="100" r="560" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="56"/>
<text x="84" y="170" font-family="{SERIF}" font-weight="900" font-size="68" letter-spacing="4" fill="#fff">一起看澳网</text>
<text x="86" y="226" font-family="{SANS}" font-size="25" letter-spacing="6" fill="{LIME}">非官方日程 · 看球社区</text>
{g}{footer.mark(1262, "#fff")}{grain(.12)}'''
    return page(body)
