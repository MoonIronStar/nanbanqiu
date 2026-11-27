from lib import *
import footer

META = dict(
    id=249, slug='can-phone', title='传声筒', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '物件', '生活瞬间'], tone='浅色', demo=False,
    concept='小时候的纸杯传声筒，换成两只网球罐，中间一根绷直的线。罐口各探出一颗球：一个人对着罐子说话没有回音，两个人才有来有回。',
    use='小红书上线引导；讲「找个搭子」，童年记忆',
)


def can(cx, cy, flip, ids):
    s = -1 if flip else 1
    return f'''<g transform="translate({cx} {cy}) scale({s} 1)">
<ellipse cx="10" cy="108" rx="150" ry="13" fill="#0B3B2A" opacity=".16" filter="url(#bl14)"/>
<defs><linearGradient id="cb{ids}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F8A6E"/><stop offset=".45" stop-color="#176B4D"/><stop offset="1" stop-color="#0B3B2A"/></linearGradient>
<linearGradient id="cr{ids}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF3"/><stop offset="1" stop-color="#D8C9A6"/></linearGradient>
<clipPath id="cm{ids}"><ellipse cx="-102" cy="0" rx="26" ry="86"/></clipPath></defs>
<path d="M-102 -88 H102 A26 88 0 0 1 102 88 H-102 Z" fill="url(#cb{ids})"/>
<path d="M-102 -88 H102 A26 88 0 0 1 102 88" fill="none" stroke="#06241A" stroke-width="2" opacity=".3"/>
<rect x="-50" y="-88" width="86" height="176" fill="#F7EBD6"/>
<rect x="-50" y="-88" width="86" height="176" fill="url(#cb{ids})" opacity=".1"/>
<g transform="translate(-7 0)"><circle cx="-14" cy="-6" r="17" fill="#C6EA3D"/><circle cx="12" cy="12" r="11" fill="#176B4D" stroke="#F7EBD6" stroke-width="3"/></g>
<circle cx="124" cy="0" r="6" fill="#0B3B2A" opacity=".5"/>
<ellipse cx="-102" cy="0" rx="26" ry="88" fill="url(#cr{ids})"/>
<ellipse cx="-102" cy="0" rx="19" ry="80" fill="#0B3B2A"/>
<g clip-path="url(#cm{ids})">{ball('k' + ids, -96, 0, 74, -20)}</g>
<path d="M-102 -88 A26 88 0 0 0 -102 88" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".6"/>
</g>'''


def svg():
    random.seed(249)
    cy = 820
    body = f'''
<defs><linearGradient id="bg249" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9F3E4"/><stop offset="1" stop-color="#EBE0C6"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg249)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" opacity=".5" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" letter-spacing="2">不如<tspan fill="#176B4D">两个人</tspan>打。</text>
<path d="M349 {cy} Q540 {cy + 5} 731 {cy}" fill="none" stroke="#0B3B2A" stroke-width="3" opacity=".8"/>
{can(225, cy, False, 'a')}{can(855, cy, True, 'b')}
<g fill="none" stroke="#176B4D" stroke-width="4" stroke-linecap="round" opacity=".55"><path d="M70 760 Q50 {cy} 70 880"/><path d="M42 730 Q10 {cy} 42 910" opacity=".6"/>
<path d="M1010 760 Q1030 {cy} 1010 880"/><path d="M1038 730 Q1070 {cy} 1038 910" opacity=".6"/></g>
<rect y="1224" width="{W}" height="126" fill="#0B3B2A"/>
{footer.mark(1304, '#fff', .85)}
{grain(.2, True)}'''
    return page(body)
