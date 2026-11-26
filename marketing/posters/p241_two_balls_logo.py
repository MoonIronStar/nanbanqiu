from lib import *
import footer

META = dict(
    id=241, slug='two-balls-logo', title='两颗球', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '极简', '品牌'], tone='深色', demo=False,
    concept='把南伴球的标志放大：一大一小两颗相碰的球。上面一颗孤零零的暗球对应「一个人练」，下面两颗亮球就是品牌本身。',
    use='小红书品牌引导；一句话讲清名字的由来',
)


def svg():
    random.seed(241)
    body = f'''
<defs><radialGradient id="g241" cx="50%" cy="62%" r="80%"><stop offset="0" stop-color="#176B4D"/><stop offset="1" stop-color="#0B3B2A"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#g241)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="92" fill="#F7EBD6" opacity=".45" letter-spacing="2">一个人练，</text>
{seamdisc(930, 220, 40, -20, '#2E7E62', '#4F9C80', 'a')}
<text x="84" y="394" font-family="{SERIF}" font-weight="900" font-size="112" fill="#F7EBD6" letter-spacing="2">不如<tspan fill="#C6EA3D">两个人</tspan>打。</text>
<circle cx="750" cy="1010" r="156" fill="#0B3B2A"/>
<circle cx="750" cy="1010" r="156" fill="none" stroke="#F7EBD6" stroke-opacity=".0"/>
<ellipse cx="540" cy="1176" rx="420" ry="20" fill="#04180F" opacity=".35" filter="url(#bl14)"/>
{seamdisc(400, 860, 250, -18, '#C6EA3D', '#0B3B2A', 'b')}
<circle cx="760" cy="1030" r="166" fill="#0B3B2A"/>
{seamdisc(760, 1030, 150, 24, '#C6EA3D', '#0B3B2A', 'c')}
{sub('两颗球，就是南伴球。', 84, 540, 26, '#F7EBD6', .8, 6)}
{footer.mark(1280, '#fff')}
{grain(.16)}'''
    return page(body)
