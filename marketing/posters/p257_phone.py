from lib import *
import footer

META = dict(
    id=257, slug='phone', title='自己录', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '大实话', '生活瞬间'], tone='浅色', demo=False,
    concept='球场边一只手机架在三脚架上，屏幕里是一个小小的人在练球，正在录像。一个人练，摄影师、捡球、裁判都是自己。',
    use='小红书上线引导；讲「找个搭子」，打过球的人都做过这件事',
)


def svg():
    random.seed(257)
    body = f'''
<defs>
<linearGradient id="bg257" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9F3E4"/><stop offset="1" stop-color="#EBE0C6"/></linearGradient>
<linearGradient id="sc257" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFE8D4"/><stop offset=".55" stop-color="#9BD0A8"/><stop offset=".56" stop-color="#3FA474"/><stop offset="1" stop-color="#176B4D"/></linearGradient>
<clipPath id="cs257"><rect x="395" y="520" width="290" height="500" rx="22"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg257)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" opacity=".6" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" letter-spacing="2">不如两个人打。</text>
<ellipse cx="540" cy="1150" rx="300" ry="14" fill="#0B3B2A" opacity=".2" filter="url(#bl14)"/>
<g stroke="#0B3B2A" stroke-width="12" stroke-linecap="round"><path d="M540 1040 L400 1150"/><path d="M540 1040 L680 1150"/><path d="M540 1040 L540 1156"/></g>
<rect x="526" y="1010" width="28" height="42" rx="6" fill="#0B3B2A"/>
<rect x="378" y="500" width="324" height="540" rx="42" fill="#0B3B2A"/>
<rect x="395" y="520" width="290" height="500" rx="22" fill="url(#sc257)"/>
<g clip-path="url(#cs257)"><path d="M395 740 H685" stroke="#FFFFFF" stroke-width="3" opacity=".6"/><path d="M540 740 V1020" stroke="#FFFFFF" stroke-width="3" opacity=".35"/>
<path d="M395 900 H685" stroke="#FFFFFF" stroke-width="3" opacity=".5"/>
<circle cx="540" cy="880" r="9" fill="#F7A04A"/><rect x="533" y="889" width="14" height="30" rx="5" fill="#F7A04A"/><path d="M536 919 l-5 20 M544 919 l5 20" stroke="#2E3A5C" stroke-width="5" stroke-linecap="round"/></g>
<circle cx="425" cy="552" r="9" fill="#E8503A"/><text x="445" y="558" font-family="{SANS}" font-weight="700" font-size="18" letter-spacing="3" fill="#FFFFFF">REC 00:47</text>
<rect x="500" y="506" width="80" height="6" rx="3" fill="#2F8A6E"/>
{sub('两个人打，不用自己按录像键。', 540, 1210, 30, '#0B3B2A', .78, 5, 'middle')}
<rect y="1250" width="{W}" height="100" fill="#0B3B2A"/>
{footer.mark(1312, '#fff', .75)}
{grain(.2, True)}'''
    return page(body)
