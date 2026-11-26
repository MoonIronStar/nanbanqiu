from lib import *
import footer

META = dict(
    id=247, slug='seesaw', title='跷跷板', lines=['水平差不多，', '才打得开心。'],
    style=['双关', '生活瞬间', '极简'], tone='亮色', demo=False,
    concept='小时候的跷跷板：一边重一边轻，轻的那个就悬在半空；两颗球一样重，板子才平，两头才都够得着地玩。',
    use='小红书上线引导；讲「按水平匹配」，童年记忆',
)


def svg():
    random.seed(247)
    body = f'''
<defs>
<linearGradient id="sk247" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4F1E3"/><stop offset="1" stop-color="#F8F1DE"/></linearGradient>
<linearGradient id="gd247" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3FA474"/><stop offset="1" stop-color="#0B3B2A"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#sk247)"/>
{tag('SEESAW · 跷跷板', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="88" fill="#0B3B2A" letter-spacing="2">水平差不多，</text>
<text x="84" y="372" font-family="{SERIF}" font-weight="900" font-size="88" fill="#176B4D" letter-spacing="2">才打得开心。</text>
<path d="M0 1010 Q540 960 1080 1010 V1350 H0Z" fill="url(#gd247)"/>
<ellipse cx="540" cy="1020" rx="380" ry="14" fill="#0B3B2A" opacity=".3" filter="url(#bl14)"/>
<path d="M540 818 L450 1010 H630 Z" fill="#176B4D"/>
<path d="M540 818 L500 1010" stroke="#0E5139" stroke-width="4" opacity=".5"/>
<rect x="150" y="788" width="780" height="34" rx="17" fill="#0B3B2A"/>
<rect x="150" y="788" width="780" height="10" rx="5" fill="#2F8A6E" opacity=".7"/>
<circle cx="540" cy="805" r="14" fill="#C6EA3D"/>
<g fill="none" stroke="#0B3B2A" stroke-width="9" stroke-linecap="round"><path d="M390 788 V748 H446 V788"/><path d="M634 788 V748 H690 V788"/></g>
<ellipse cx="240" cy="790" rx="60" ry="8" fill="#04180F" opacity=".25" filter="url(#bl6)"/><ellipse cx="840" cy="790" rx="60" ry="8" fill="#04180F" opacity=".25" filter="url(#bl6)"/>
{ball('a', 240, 726, 66, -20)}{ball('b', 840, 726, 66, 30)}
<path d="M110 726 H970" stroke="#0B3B2A" stroke-width="2" stroke-dasharray="3 11" stroke-linecap="round" opacity=".28"/>
{footer.mark(1274, '#fff')}
{grain(.16, True)}'''
    return page(body)
