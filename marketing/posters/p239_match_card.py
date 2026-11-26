from lib import *
import footer

META = dict(
    id=239, slug='match-card', title='匹配上了', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '信息图', '小球表情'], tone='浅色', demo=True,
    concept='米色纸上一张「匹配成功」卡片：两颗带脸的球，中间一枚「水平相近」，下面是「约 TA 打球」。把产品最核心的一步直接亮出来。',
    use='小红书上线引导；讲同水平匹配 + 约球',
)


def svg():
    random.seed(239)
    body = f'''
<defs>
<radialGradient id="pp239" cx="35%" cy="20%" r="95%"><stop offset="0" stop-color="#FBF6EA"/><stop offset="1" stop-color="#EEE2C8"/></radialGradient>
<filter id="sh239" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="22"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#pp239)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="290" font-family="{SERIF}" font-weight="900" font-size="104" fill="#0B3B2A" opacity=".5" letter-spacing="2">一个人练，</text>
<text x="84" y="412" font-family="{SERIF}" font-weight="900" font-size="104" fill="#0B3B2A" letter-spacing="2">不如<tspan fill="#176B4D">两个人</tspan>打。</text>
<rect x="196" y="428" width="312" height="12" rx="6" fill="#C6EA3D"/>
<rect x="96" y="560" width="888" height="590" rx="44" fill="#0B3B2A" opacity=".28" filter="url(#sh239)" transform="translate(0 24)"/>
<rect x="84" y="540" width="912" height="600" rx="44" fill="#FFFDF7"/>
<rect x="84" y="540" width="912" height="600" rx="44" fill="none" stroke="#0B3B2A" stroke-opacity=".08" stroke-width="2"/>
<text x="132" y="616" font-family="{SANS}" font-weight="700" font-size="22" letter-spacing="5" fill="#176B4D">MATCHED · 匹配成功</text>
<text x="948" y="616" text-anchor="end" font-family="{SANS}" font-size="22" letter-spacing="3" fill="#0B3B2A" opacity=".5">周六 09:00</text>
<line x1="132" y1="646" x2="948" y2="646" stroke="#0B3B2A" stroke-opacity=".1" stroke-width="2"/>
<line x1="330" y1="770" x2="750" y2="770" stroke="#C6EA3D" stroke-width="8" stroke-linecap="round"/>
{ball('m1', 300, 770, 96, -30)}<g transform="translate(300 770)">{face(0, 0, 96/118, 'happy', .5)}</g>
{ball('m2', 780, 770, 96, 20)}<g transform="translate(780 770)">{face(0, 0, 96/118, 'happy', -.5)}</g>
<g transform="translate(540 770)"><rect x="-96" y="-30" width="192" height="60" rx="30" fill="#0B3B2A"/><text y="9" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="26" fill="#C6EA3D" letter-spacing="4">水平相近</text></g>
<g font-family="{SANS}" text-anchor="middle" fill="#0B3B2A"><text x="300" y="920" font-weight="700" font-size="30">你</text><text x="300" y="958" font-size="22" opacity=".55" letter-spacing="3">水平 3.0</text>
<text x="780" y="920" font-weight="700" font-size="30">球搭子</text><text x="780" y="958" font-size="22" opacity=".55" letter-spacing="3">水平 3.0</text></g>
<g transform="translate(540 1078)"><rect x="-230" y="-52" width="460" height="86" rx="43" fill="#176B4D"/><text y="8" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="32" fill="#F7EBD6" letter-spacing="8">约 TA 打球</text></g>
{sub('找一个水平差不多的球搭子。', 540, 1196, 26, '#0B3B2A', .7, 6, 'middle')}
<rect y="1230" width="{W}" height="120" fill="#0B3B2A"/>
{footer.mark(1304, '#fff', .85)}
{grain(.2, True)}'''
    return page(body)
