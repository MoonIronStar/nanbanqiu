from lib import *
import footer

META = dict(
    id=240, slug='cover-vol1', title='南伴球 创刊号', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '杂志'], tone='浅色', demo=False,
    concept='杂志封面：报头「南伴球」、出血大球压在标题后面、三条封面导语、底部深绿条与条形码。',
    use='小红书浅色版封面；一眼讲清南伴球是什么',
)


def svg():
    random.seed(240)
    bars = ''.join(f'<rect x="{x}" y="1248" width="{w}" height="58" fill="#C6EA3D"/>' for x, w in
                   [(0, 4), (8, 2), (12, 6), (22, 2), (26, 4), (34, 2), (38, 6), (48, 3), (54, 2), (60, 5), (70, 2), (74, 4)])
    body = f'''
<defs><radialGradient id="pp240" cx="30%" cy="15%" r="100%"><stop offset="0" stop-color="#FAF4E6"/><stop offset="1" stop-color="#EADFC6"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#pp240)"/>
<g fill="#0B3B2A"><rect x="84" y="84" width="912" height="6"/><rect x="84" y="98" width="912" height="2"/>
<text x="84" y="150" font-family="{SANS}" font-weight="700" font-size="17" letter-spacing="8">VOL.01  创刊号</text>
<text x="996" y="150" text-anchor="end" font-family="{SANS}" font-weight="700" font-size="17" letter-spacing="8">MELBOURNE</text></g>
{ball('c', 820, 880, 390, -24)}
<text x="84" y="330" font-family="{SERIF}" font-weight="900" font-size="150" fill="#0B3B2A" letter-spacing="14">南伴球</text>
<text x="88" y="384" font-family="{SANS}" font-size="19" fill="#0B3B2A" opacity=".65" letter-spacing="9">NANBANQIU · 墨尔本网球约局</text>
<text x="84" y="590" font-family="{SERIF}" font-weight="900" font-size="112" fill="#0B3B2A" opacity=".5" letter-spacing="2">一个人练，</text>
<text x="84" y="716" font-family="{SERIF}" font-weight="900" font-size="112" fill="#0B3B2A" letter-spacing="2">不如<tspan fill="#0E5139" stroke="#F7EBD6" stroke-width="0">两个人</tspan>打。</text>
<rect x="206" y="736" width="336" height="14" rx="7" fill="#0B3B2A"/>
<g font-family="{SANS}" fill="#0B3B2A"><g transform="translate(84 900)">
<text font-size="20" letter-spacing="6" font-weight="700" fill="#176B4D">本期封面</text><line y1="20" x2="300" y2="20" stroke="#0B3B2A" stroke-width="2"/>
<text y="66" font-size="30" font-weight="700">同水平，约得到</text>
<text y="130" font-size="30" font-weight="700">新手也能约</text>
<text y="194" font-size="30" font-weight="700">周末，球场见</text>
<g stroke="#0B3B2A" stroke-opacity=".25" stroke-width="1.5"><line y1="86" x2="300" y2="86"/><line y1="150" x2="300" y2="150"/></g></g></g>
<rect y="1196" width="{W}" height="154" fill="#0B3B2A"/>
<g transform="translate(84 0)">{bars}</g>
{footer.mark(1280, '#fff', .9)}
<text x="996" y="1262" text-anchor="end" font-family="{SANS}" font-weight="700" font-size="18" letter-spacing="6" fill="#C6EA3D">免费 · FREE</text>
<text x="996" y="1292" text-anchor="end" font-family="{SANS}" font-size="16" letter-spacing="5" fill="#F7EBD6" opacity=".7">NO.01 · 2026</text>
{grain(.22, True)}'''
    return page(body)
