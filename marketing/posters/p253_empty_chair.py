from lib import *
import footer

META = dict(
    id=253, slug='empty-chair', title='空着的裁判椅', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '大实话', '风景'], tone='亮色', demo=False,
    concept='清晨，一把很高的裁判椅空着，朝阳在它背后升起。一个人练，打得再漂亮，也没人喊「好球」。',
    use='小红书上线引导；讲「找个搭子」，大气静物',
)


def svg():
    random.seed(253)
    ink = '#0B3B2A'
    chair = f'''
<g fill="none" stroke="{ink}" stroke-linecap="round" stroke-linejoin="round">
<path d="M402 1126 L436 640" stroke-width="16"/><path d="M678 1126 L644 640" stroke-width="16"/>
<path d="M412 990 L668 800 M668 990 L412 800" stroke-width="9"/><path d="M420 860 L660 860" stroke-width="9"/><path d="M408 1050 L672 1050" stroke-width="9"/>
</g>
<rect x="392" y="610" width="296" height="30" rx="8" fill="{ink}"/>
<rect x="440" y="548" width="200" height="62" rx="12" fill="{ink}"/>
<path d="M452 548 V462 Q452 440 474 440 H606 Q628 440 628 462 V548Z" fill="{ink}"/>
<g stroke="#2F8A6E" stroke-width="6" opacity=".55"><path d="M468 486 H612"/><path d="M468 512 H612"/></g>
<rect x="650" y="574" width="62" height="10" rx="5" fill="{ink}"/><path d="M712 579 V560" stroke="{ink}" stroke-width="6"/><circle cx="712" cy="554" r="8" fill="{ink}"/>'''
    body = f'''
<defs>
<linearGradient id="sk253" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8EFD8"/><stop offset=".6" stop-color="#F9DDB0"/><stop offset="1" stop-color="#F4B98A"/></linearGradient>
<radialGradient id="sn253" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF9E2" stop-opacity="1"/><stop offset=".5" stop-color="#FFE7B0" stop-opacity=".6"/><stop offset="1" stop-color="#FFD59A" stop-opacity="0"/></radialGradient>
<linearGradient id="gr253" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4DB27F"/><stop offset=".4" stop-color="#2F8A6E"/><stop offset="1" stop-color="#0B3B2A"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#sk253)"/>
<circle cx="540" cy="780" r="420" fill="url(#sn253)"/>
<circle cx="540" cy="800" r="170" fill="#FFFBEA"/>
<path d="M0 1010 Q270 960 540 1000 Q810 960 1080 1004 V1130 H0Z" fill="#9BD0A8"/>
<path d="M0 1100 H1080 V1350 H0Z" fill="url(#gr253)"/>
<path d="M0 1108 H1080" stroke="#F7EBD6" stroke-width="4" opacity=".55"/>
<ellipse cx="540" cy="1134" rx="210" ry="14" fill="#04180F" opacity=".3" filter="url(#bl14)"/>
{chair}
{tag('NANBANQIU · MELBOURNE', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" opacity=".5" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#0B3B2A" letter-spacing="2">不如两个人打。</text>
<ellipse cx="860" cy="1162" rx="30" ry="6" fill="#04180F" opacity=".4"/>
{ball('b', 860, 1142, 26, -24)}
{sub('两个人打，才有人喊「好球」。', 540, 1210, 34, '#F7EBD6', .92, 6, 'middle')}
{footer.mark(1294, '#fff', .9)}
{grain(.16, True)}'''
    return page(body)
