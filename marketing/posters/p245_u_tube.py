from lib import *
import footer

META = dict(
    id=245, slug='u-tube', title='连通器', lines=['水平差不多，', '才打得开心。'],
    style=['双关', '物理课', '极简'], tone='浅色', demo=False,
    concept='初中物理的连通器：U 形管里的水，两边永远一样平。两颗网球漂在两边，正好在同一条水平线上，中间一个等号。「水平」字面成真。',
    use='小红书上线引导；讲「按水平匹配」，和 05 水平仪（气泡）是兄弟图',
)


def svg():
    random.seed(245)
    ticks = ''.join(f'<line x1="{x0}" y1="{y}" x2="{x0 + (26 if i % 2 == 0 else 14) * s}" y2="{y}" stroke="#0B3B2A" stroke-width="2.5" opacity=".4"/>'
                    for x0, s in ((236, -1), (844, 1)) for i, y in enumerate(range(520, 1000, 30)))
    clip_l = 'M244 790 H396 V1000 H244Z'
    body = f'''
<defs>
<linearGradient id="bg245" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9F3E4"/><stop offset="1" stop-color="#EEE2C6"/></linearGradient>
<linearGradient id="wt245" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6CC597"/><stop offset="1" stop-color="#2F8A6E"/></linearGradient>
<clipPath id="wc245"><path d="M244 790 H396 V964 H684 V790 H836 V1096 H244Z"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg245)"/>
{tag('LEVEL · 水平', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="88" fill="#0B3B2A" letter-spacing="2">水平差不多，</text>
<text x="84" y="372" font-family="{SERIF}" font-weight="900" font-size="88" fill="#176B4D" letter-spacing="2">才打得开心。</text>
<ellipse cx="540" cy="1140" rx="360" ry="16" fill="#0B3B2A" opacity=".16" filter="url(#bl14)"/>
<path d="M244 790 H396 V964 H684 V790 H836 V1096 H244Z" fill="url(#wt245)" opacity=".9"/>
<path d="M240 480 V1100 H840 V480 H680 V960 H400 V480 Z" fill="#FFFFFF" fill-opacity=".28"/>
{ball('l', 320, 760, 58, -20)}{ball('r', 760, 760, 58, 30)}
<g clip-path="url(#wc245)"><rect x="240" y="792" width="600" height="320" fill="#4DB27F" opacity=".5"/></g>
<g stroke="#FFFFFF" stroke-width="3" opacity=".8"><path d="M250 790 H390"/><path d="M690 790 H830"/></g>
<path d="M240 480 V1100 H840 V480 M680 480 V960 H400 V480" fill="none" stroke="#0B3B2A" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" opacity=".88"/>
<path d="M254 500 V940" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity=".55"/>
<path d="M694 500 V940" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity=".55"/>
{ticks}
<path d="M110 790 H970" stroke="#0B3B2A" stroke-width="2.5" stroke-dasharray="3 11" stroke-linecap="round" opacity=".5"/>
<g stroke="#0B3B2A" stroke-width="8" stroke-linecap="round"><path d="M512 774 H568"/><path d="M512 806 H568"/></g>
<rect y="1224" width="{W}" height="126" fill="#0B3B2A"/>
{footer.mark(1304, '#fff', .85)}
{grain(.2, True)}'''
    return page(body)
