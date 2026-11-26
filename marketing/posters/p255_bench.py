from lib import *
import footer
from assets.props import bag

META = dict(
    id=255, slug='bench', title='长凳', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '生活瞬间', '暖光'], tone='亮色', demo=False,
    concept='场边的长凳，一只球包靠在左边，右边的位置空着，一束光落在上面。两个人打，长凳上才有两只包。',
    use='小红书上线引导；讲「找个搭子」，安静的生活瞬间',
)


def svg():
    random.seed(255)
    dust = ''.join(f'<circle cx="{random.uniform(560, 900):.0f}" cy="{random.uniform(560, 860):.0f}" r="{random.uniform(1.2, 3):.1f}" fill="#FFF3C8" opacity="{random.uniform(.3, .8):.2f}"/>' for _ in range(40))
    body = f'''
<defs>
<linearGradient id="bg255" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3FA474"/><stop offset=".7" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<linearGradient id="bm255" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE9B0" stop-opacity=".5"/><stop offset="1" stop-color="#FFE9B0" stop-opacity=".02"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg255)"/>
<path d="M520 0 L780 0 L1000 1000 L540 1000 Z" fill="url(#bm255)"/>
<g stroke="#0B3B2A" stroke-width="3" opacity=".22"><path d="M270 0 V1000"/><path d="M810 0 V1000"/></g>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" opacity=".6" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" letter-spacing="2">不如两个人打。</text>
<path d="M0 1000 H1080 V1350 H0Z" fill="#0E5139"/><path d="M0 1000 H1080" stroke="#F7EBD6" stroke-width="3" opacity=".35"/>
{dust}
<ellipse cx="540" cy="1034" rx="400" ry="16" fill="#04180F" opacity=".35" filter="url(#bl14)"/>
<path d="M170 760 H910" stroke="#0B3B2A" stroke-width="12" stroke-linecap="round"/>
<g fill="#0B3B2A"><rect x="200" y="740" width="14" height="140"/><rect x="866" y="740" width="14" height="140"/>
<rect x="150" y="880" width="780" height="32" rx="8"/><rect x="200" y="912" width="16" height="118" rx="4"/><rect x="864" y="912" width="16" height="118" rx="4"/></g>
<g fill="#2F8A6E" opacity=".8"><rect x="150" y="880" width="780" height="8" rx="4"/></g>
<path d="M556 880 H910 V890 H556Z" fill="#FFE9B0" opacity=".55"/>
{bag(330, 880, .56, 'a').svg}
{sub('两个人打，长凳上有两只包。', 540, 1180, 34, '#F7EBD6', .92, 6, 'middle')}
{footer.mark(1280, '#fff', .9)}
{grain(.16)}'''
    return page(body)
