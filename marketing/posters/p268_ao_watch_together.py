from lib import *
import footer

META = dict(
    id=268, slug='ao-watch-together', title='一起看澳网 · 球点日历',
    lines=['一起看澳网'], style=['澳网季', '极简'], tone='深色', demo=False,
    concept='1 月日历里，赛期每一天都是一颗网球：资格赛是空心圈，正赛是实心球，31 号最大',
    use='一起看澳网 入口海报：最及时的非官方日程与社区',
)

def svg():
    random.seed(268)
    LIME, INK = '#D8F73F', '#0B2A12'
    x0, cw, y0, rh = 150, 130, 772, 96
    first_col = 4                         # 2027-01-01 是周五
    g = ''
    for i, t in enumerate('一二三四五六日'):
        g += f'<text x="{x0+i*cw}" y="{y0-62}" text-anchor="middle" font-family="{SANS}" font-size="20" letter-spacing="4" fill="#fff" opacity=".45">{t}</text>'
    for d in range(1, 32):
        i = first_col + d - 1
        x = x0 + (i % 7) * cw; y = y0 + (i // 7) * rh
        if d == 31:
            g += f'<circle cx="{x}" cy="{y}" r="86" fill="{LIME}" opacity=".35" filter="url(#bl14)"/>' + ball('ao31', x, y, 54, -25)
            g += f'<text x="{x}" y="{y+14}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="42" fill="{INK}">31</text>'
        elif d >= 17:
            g += ball(f'ao{d}', x, y, 42, d*37 % 360)
            g += f'<text x="{x}" y="{y+12}" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="34" fill="{INK}">{d}</text>'
        elif 11 <= d <= 16:
            g += f'<circle cx="{x}" cy="{y}" r="40" fill="none" stroke="{LIME}" stroke-width="3.5"/>'
            g += f'<text x="{x}" y="{y+12}" text-anchor="middle" font-family="{SERIF}" font-weight="800" font-size="34" fill="{LIME}">{d}</text>'
        elif d == 10:
            g += f'<circle cx="{x}" cy="{y}" r="40" fill="none" stroke="{LIME}" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/>'
            g += f'<text x="{x}" y="{y+12}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="34" fill="#fff" opacity=".9">10</text>'
        else:
            g += f'<text x="{x}" y="{y+10}" text-anchor="middle" font-family="{SERIF}" font-weight="500" font-size="30" fill="#fff" opacity=".28">{d}</text>'
    # 小图例
    leg = f'''<g font-family="{SANS}" font-size="21" letter-spacing="3" fill="#fff" opacity=".8">
<circle cx="118" cy="1226" r="0"/></g>'''
    body = f'''
<defs>
<linearGradient id="bg268" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B45E0"/><stop offset=".55" stop-color="#1230B0"/><stop offset="1" stop-color="#091D6E"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg268)"/>
<circle cx="1010" cy="120" r="640" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="64"/>
<circle cx="1010" cy="120" r="470" fill="none" stroke="#fff" stroke-opacity=".06" stroke-width="2"/>
<circle cx="40" cy="1180" r="520" fill="none" stroke="{LIME}" stroke-opacity=".10" stroke-width="2"/>
<text x="76" y="132" font-family="{SANS}" font-size="23" letter-spacing="10" fill="{LIME}" font-weight="600">AUSTRALIAN OPEN 2027</text>
<text x="66" y="352" font-family="{SERIF}" font-weight="900" font-size="236" letter-spacing="4" fill="#fff">一起看</text>
<text x="66" y="574" font-family="{SERIF}" font-weight="900" font-size="236" letter-spacing="4" fill="#fff">澳网</text>
<g transform="translate(868 470) rotate(-12)"><circle r="92" fill="#FF5A36"/><circle r="80" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-dasharray="3 7"/>
<text y="-4" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="44" fill="#fff">非官方</text><text y="34" text-anchor="middle" font-family="{SANS}" font-size="19" letter-spacing="5" fill="#fff" font-weight="600">日程·社区</text></g>
<text x="76" y="636" font-family="{SERIF}" font-weight="600" font-size="34" letter-spacing="3" fill="#fff">最及时的澳网非官方日程与社区</text>
<text x="76" y="680" font-family="{SANS}" font-size="27" letter-spacing="3" fill="{LIME}">想了解日程和选手的，第一观众集散地</text>
<g transform="rotate(-4 540 960)">{g}</g>
{footer.mark(1280, "#fff")}
{grain(.12)}'''
    return page(body)
