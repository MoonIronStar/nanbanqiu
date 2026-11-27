from lib import *
import footer

META = dict(
    id=251, slug='scoreboard', title='0 : 0', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '大实话', '极简'], tone='浅色', demo=False,
    concept='一块巨大的比分牌：一个人练，比分永远是 0 : 0，中间的冒号是两颗球。对面写着「没人」。两个人打，才有第一分。',
    use='小红书上线引导；讲「找个搭子」，大字排版，一眼懂',
)


def svg():
    random.seed(251)
    body = f'''
<defs>
<linearGradient id="bg251" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FAF4E5"/><stop offset="1" stop-color="#EDE2C8"/></linearGradient>
<linearGradient id="nm251" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D7C58"/><stop offset="1" stop-color="#0B3B2A"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg251)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" opacity=".5" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" letter-spacing="2">不如两个人打。</text>
<g font-family="{SANS}" font-size="24" font-weight="700" letter-spacing="8" fill="#0B3B2A" opacity=".55" text-anchor="middle"><text x="296" y="520">你</text><text x="784" y="520">对面</text></g>
<g font-family="{SERIF}" font-weight="900" font-size="520" fill="url(#nm251)" text-anchor="middle"><text x="296" y="1000">0</text><text x="784" y="1000" opacity=".28">0</text></g>
<text x="784" y="1052" text-anchor="middle" font-family="{SANS}" font-size="26" fill="#0B3B2A" opacity=".55" letter-spacing="6">（没人）</text>
<ellipse cx="540" cy="860" rx="50" ry="8" fill="#0B3B2A" opacity=".18" filter="url(#bl6)"/>
{ball('a', 540, 650, 46, -20)}{ball('b', 540, 800, 46, 25)}
{sub('两个人打，才有第一分。', 540, 1150, 34, '#0B3B2A', .8, 6, 'middle')}
<rect y="1224" width="{W}" height="126" fill="#0B3B2A"/>
{footer.mark(1304, '#fff', .85)}
{grain(.2, True)}'''
    return page(body)
