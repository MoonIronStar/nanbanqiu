from lib import *
import footer

META = dict(
    id=256, slug='coin', title='抛硬币', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '大实话', '极简'], tone='亮色', demo=False,
    concept='一枚硬币，正反面都是网球。一个人练，永远是你先发球，不用猜；两个人打，还得抛一次硬币。',
    use='小红书上线引导；讲「找个搭子」，小小的仪式感',
)


def svg():
    random.seed(256)
    body = f'''
<defs>
<linearGradient id="bg256" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A8C69"/><stop offset=".6" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<radialGradient id="cn256" cx="35%" cy="28%" r="85%"><stop offset="0" stop-color="#FFFDF2"/><stop offset=".6" stop-color="#F0E2BE"/><stop offset="1" stop-color="#CDB985"/></radialGradient>
<radialGradient id="gl256" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF3C8" stop-opacity=".35"/><stop offset="1" stop-color="#FFF3C8" stop-opacity="0"/></radialGradient>
<path id="ring256" d="M540 810 m-196 0 a196 196 0 1 1 392 0 a196 196 0 1 1 -392 0"/>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg256)"/>
<circle cx="540" cy="810" r="470" fill="url(#gl256)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" opacity=".6" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" letter-spacing="2">不如两个人打。</text>
<ellipse cx="540" cy="1100" rx="220" ry="18" fill="#04180F" opacity=".35" filter="url(#bl14)"/>
<circle cx="540" cy="810" r="262" fill="#B9A56F"/>
<circle cx="540" cy="810" r="252" fill="url(#cn256)"/>
<circle cx="540" cy="810" r="228" fill="none" stroke="#B9A56F" stroke-width="2" opacity=".7"/>
<circle cx="540" cy="810" r="152" fill="none" stroke="#B9A56F" stroke-width="2" opacity=".7"/>
<text font-family="{SANS}" font-size="26" font-weight="700" letter-spacing="9" fill="#0E5139" opacity=".8"><textPath href="#ring256" startOffset="0" textLength="1200" lengthAdjust="spacing">你发球 · 你发球 · 你发球 · 你发球 · 你发球 ·</textPath></text>
{ball('c', 540, 810, 112, -24)}
{sub('两个人打，还得抛一次硬币。', 540, 1180, 34, '#F7EBD6', .92, 6, 'middle')}
{footer.mark(1280, '#fff', .9)}
{grain(.16)}'''
    return page(body)
