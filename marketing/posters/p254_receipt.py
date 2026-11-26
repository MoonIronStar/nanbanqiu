from lib import *
import footer

META = dict(
    id=254, slug='receipt', title='场地费', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '大实话', '信息图'], tone='深色', demo=True,
    concept='一张球场收据：一个人打，场地费 32 元；两个人打，每人 16 元。大实话算一笔账。',
    use='小红书上线引导；讲「找个搭子」，数字为示意',
)


def svg():
    random.seed(254)
    zig = ' '.join(f'L{190 + i * 20} {1130 + (10 if i % 2 else 0)}' for i in range(36))
    bars = ''.join(f'<rect x="{x}" y="1040" width="{w}" height="46" fill="#0B3B2A"/>' for x, w in
                   [(250, 4), (258, 2), (264, 6), (274, 2), (280, 4), (290, 2), (296, 6), (306, 3), (312, 2), (318, 5), (328, 2), (334, 4), (344, 6), (354, 2), (360, 4)])
    body = f'''
<defs><linearGradient id="bg254" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A8C69"/><stop offset=".6" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<filter id="rs254" x="-20%" y="-10%" width="140%" height="130%"><feGaussianBlur stdDeviation="18"/></filter></defs>
<rect width="{W}" height="{H}" fill="url(#bg254)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" opacity=".6" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" letter-spacing="2">不如两个人打。</text>
<g transform="rotate(-2.2 540 800)">
<path d="M190 470 H890 V1124 {zig} L890 1124 Z" fill="#04180F" opacity=".4" filter="url(#rs254)" transform="translate(10 24)"/>
<path d="M190 470 H890 V1124 L870 1134 L850 1124 L830 1134 L810 1124 L790 1134 L770 1124 L750 1134 L730 1124 L710 1134 L690 1124 L670 1134 L650 1124 L630 1134 L610 1124 L590 1134 L570 1124 L550 1134 L530 1124 L510 1134 L490 1124 L470 1134 L450 1124 L430 1134 L410 1124 L390 1134 L370 1124 L350 1134 L330 1124 L310 1134 L290 1124 L270 1134 L250 1124 L230 1134 L210 1124 L190 1134 Z" fill="#FBF6E6"/>
<g font-family="{SANS}" fill="#0B3B2A">
<text x="540" y="540" text-anchor="middle" font-size="22" font-weight="700" letter-spacing="10">南伴球 · 球场收据</text>
<path d="M230 566 H850" stroke="#0B3B2A" stroke-width="2" stroke-dasharray="3 9" opacity=".5"/>
<text x="230" y="620" font-size="32" font-weight="500">硬地场 · 1 小时</text><text x="850" y="620" text-anchor="end" font-size="32" font-weight="700" style="font-variant-numeric:tabular-nums">$32</text>
<path d="M230 656 H850" stroke="#0B3B2A" stroke-width="2" stroke-dasharray="3 9" opacity=".5"/>
<text x="230" y="724" font-size="36" font-weight="700">一个人打</text><text x="500" y="724" font-size="28" opacity=".5">÷ 1</text><text x="850" y="724" text-anchor="end" font-size="44" font-weight="900" style="font-variant-numeric:tabular-nums">$32</text>
<rect x="212" y="768" width="656" height="84" rx="8" fill="#C6EA3D"/>
<text x="230" y="824" font-size="36" font-weight="700">两个人打</text><text x="500" y="824" font-size="28" opacity=".6">÷ 2</text><text x="850" y="824" text-anchor="end" font-size="52" font-weight="900" style="font-variant-numeric:tabular-nums">$16</text>
<path d="M230 896 H850" stroke="#0B3B2A" stroke-width="2" stroke-dasharray="3 9" opacity=".5"/>
<text x="230" y="956" font-size="26" opacity=".7" letter-spacing="3">每人，每小时</text>
</g>
{bars}
<text x="540" y="1112" text-anchor="middle" font-family="{SANS}" font-size="18" letter-spacing="8" fill="#0B3B2A" opacity=".55">THANK YOU</text>
</g>
{ball('b', 880, 1090, 64, -24)}
<ellipse cx="880" cy="1160" rx="62" ry="9" fill="#04180F" opacity=".4" filter="url(#bl6)"/>
{footer.mark(1290, '#fff', .9)}
{grain(.16)}'''
    return page(body)
