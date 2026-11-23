from lib import *

META = dict(
    id=90, slug='after-rain', title='雨停了，线还在', lines=['雨停了，', '线还在。'],
    style=['写实光影', '风景'], tone='深色', demo=False,
    concept='雨后的黄昏球场：积水映着没褪尽的晚霞和远处的泛光灯，一颗球停在被水淹了一半的底线上',
    use='雨天改期之后；治愈系情绪海报，只讲「等一等，还能打」，不说教',
)


def svg():
    random.seed(90)
    r = random.Random(90)
    # 远处泛光灯
    lamps = ''
    for x in (150, 930):
        lamps += f'<ellipse cx="{x}" cy="600" rx="150" ry="110" fill="#FFE9B8" opacity=".35" filter="url(#bl28)"/>'
        lamps += f'<rect x="{x-4}" y="600" width="8" height="70" fill="#102A33"/><rect x="{x-34}" y="578" width="68" height="26" rx="4" fill="#FFF4D6"/>'
        lamps += ''.join(f'<circle cx="{x-24+i*16}" cy="591" r="4.5" fill="#fff"/>' for i in range(4))
    trees = ''.join(f'<circle cx="{x}" cy="{r.uniform(620,650):.0f}" r="{r.uniform(26,50):.0f}" fill="#0F2B2E"/>' for x in range(-20, 1120, 38))
    # 雨后积水
    streak = ''.join(f'<rect x="{x-10}" y="900" width="20" height="230" fill="#FFE9B8" opacity=".28" filter="url(#bl14)"/>' for x in (190, 900))
    ripples = ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{rx*.28:.0f}" fill="none" stroke="#fff" stroke-width="2" opacity="{o}"/>' for x, y, rx, o in [(640, 1050, 60, .5), (640, 1050, 100, .3), (640, 1050, 145, .15), (330, 1090, 34, .35), (330, 1090, 64, .18), (820, 985, 28, .3), (820, 985, 52, .15)])
    body = f'''
<defs>
<linearGradient id="sk90" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14283F"/><stop offset=".45" stop-color="#4B5F7E"/><stop offset=".8" stop-color="#E6967A"/><stop offset="1" stop-color="#F6C99A"/></linearGradient>
<linearGradient id="ct90" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2C5C57"/><stop offset=".5" stop-color="#16403A"/><stop offset="1" stop-color="#08201B"/></linearGradient>
<linearGradient id="pd90" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6B98C"/><stop offset=".35" stop-color="#9C7F93"/><stop offset=".7" stop-color="#3A4E72"/><stop offset="1" stop-color="#18284A"/></linearGradient>
<clipPath id="pc90"><path d="M70 1010 C90 940 230 905 400 896 C560 886 780 892 900 930 C980 955 1020 990 1005 1030 C985 1090 820 1140 560 1148 C320 1152 120 1120 70 1010Z"/></clipPath>
<clipPath id="bot90"><rect x="0" y="1000" width="{W}" height="300"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="url(#sk90)"/>
<ellipse cx="540" cy="640" rx="620" ry="90" fill="#FFD9A8" opacity=".5" filter="url(#bl60)"/>
{trees}{lamps}
<rect y="660" width="{W}" height="{H-660}" fill="url(#ct90)"/>
<path d="M0 676 H1080" stroke="#0A1C20" stroke-width="3" opacity=".7"/>
<g stroke="#EFE9D8" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8">
  <path d="M-60 1000 H1140"/><path d="M-120 1000 L300 690 M1200 1000 L780 690" opacity=".6" stroke-width="4"/>
</g>
<g clip-path="url(#pc90)">
  <rect x="60" y="880" width="960" height="280" fill="url(#pd90)"/>
  {streak}
  <path d="M-60 1000 H1140" stroke="#F4EFDF" stroke-width="5" opacity=".55"/>
  <ellipse cx="640" cy="1090" rx="46" ry="12" fill="#C6EA3D" opacity=".35" filter="url(#bl6)"/>
  {ripples}
</g>
<path d="M70 1010 C90 940 230 905 400 896 C560 886 780 892 900 930 C980 955 1020 990 1005 1030 C985 1090 820 1140 560 1148 C320 1152 120 1120 70 1010Z" fill="none" stroke="#FFD9B0" stroke-width="2" opacity=".35"/>
<ellipse cx="660" cy="1050" rx="44" ry="10" fill="#000" opacity=".4" filter="url(#bl6)"/>
{ball('r', 640, 1004, 46, rot=18)}
{tag('MELBOURNE · AFTER RAIN')}
{headline(META['lines'], y=290, size=64, colors=(C['cream'], C['lime']), lh=84)}
{wordmark(1268, '#fff', sub=False, op=.9)}
{grain(.16)}'''
    return page(body)
