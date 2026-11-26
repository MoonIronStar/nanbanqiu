from lib import *
import footer

META = dict(
    id=246, slug='tug', title='拔河', lines=['水平差不多，', '才打得开心。'],
    style=['双关', '生活瞬间', '极简'], tone='亮色', demo=False,
    concept='运动会拔河：绳子绷得笔直，系在中间的那颗球，正好停在地上那条中线上，谁也拉不动谁。势均力敌，才玩得起来。',
    use='小红书上线引导；讲「按水平匹配」，校园记忆',
)


def svg():
    random.seed(246)
    twist = ''.join(f'<path d="M{x} 687 l14 26" />' for x in range(-20, 1100, 22))
    body = f'''
<defs>
<linearGradient id="bg246" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A8C69"/><stop offset=".55" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<linearGradient id="rp246" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2E2B8"/><stop offset="1" stop-color="#CDB27A"/></linearGradient>
<clipPath id="rc246"><rect x="0" y="686" width="{W}" height="28" rx="14"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg246)"/>
{tag('TUG OF WAR · 拔河', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="88" fill="#F7EBD6" letter-spacing="2">水平差不多，</text>
<text x="84" y="372" font-family="{SERIF}" font-weight="900" font-size="88" fill="#C6EA3D" letter-spacing="2">才打得开心。</text>
<g stroke="#F7EBD6" stroke-width="4" opacity=".55"><path d="M540 760 V1180"/><path d="M290 760 V1180" stroke-dasharray="6 14"/><path d="M790 760 V1180" stroke-dasharray="6 14"/></g>
<ellipse cx="540" cy="760" rx="90" ry="14" fill="#04180F" opacity=".28" filter="url(#bl14)"/>
<rect x="0" y="686" width="{W}" height="28" fill="url(#rp246)"/>
<g clip-path="url(#rc246)" stroke="#9C8250" stroke-width="3" opacity=".55">{twist}</g>
<path d="M0 690 H1080" stroke="#FFF6D8" stroke-width="2" opacity=".6"/>
<path d="M540 714 V756" stroke="#CDB27A" stroke-width="6" stroke-linecap="round"/>
{ball('b', 540, 700, 74, -24)}
<g fill="none" stroke="#F7EBD6" stroke-width="4" stroke-linecap="round" opacity=".65"><path d="M96 650 L120 640"/><path d="M96 740 L120 750"/><path d="M984 650 L960 640"/><path d="M984 740 L960 750"/></g>
{footer.mark(1274, '#fff')}
{grain(.16)}'''
    return page(body)
