from lib import *

META = dict(
    id=92, slug='dawn-net', title='六点的球场，只有露水', lines=['六点的球场，', '只有露水。'],
    style=['写实光影', '风景'], tone='亮色', demo=False,
    concept='清晨薄雾里的球场，逆光的球网挂满露珠，一颗球停在场地上，影子朝向镜头',
    use='早场球友；治愈系：一天里最安静的那一小时',
)


def svg():
    random.seed(92)
    r = random.Random(92)
    def sag(x):
        return 692 + 20 * math.sin((x - 60) / 960 * math.pi)
    mesh = ''
    for x in range(60, 1021, 24):
        mesh += f'<path d="M{x} {sag(x):.0f} V{sag(x)+96:.0f}"/>'
    for k in range(0, 5):
        mesh += f'<path d="M60 {sag(60)+k*24:.0f} ' + ' '.join(f'L{x} {sag(x)+k*24:.0f}' for x in range(84, 1021, 24)) + '"/>'
    dew = ''
    for x in range(60, 1021, 24):
        for k in range(0, 5):
            if r.random() < .55:
                dew += f'<circle cx="{x}" cy="{sag(x)+k*24:.0f}" r="{r.uniform(1.6,3.6):.1f}" fill="#FFF6DC"/>'
    for _ in range(40):
        x = r.uniform(70, 1010)
        dew += f'<circle cx="{x:.0f}" cy="{sag(x)+r.uniform(2,96):.0f}" r="{r.uniform(2,4):.1f}" fill="#fff" opacity=".9"/>'
    tape = ' '.join(f'L{x} {sag(x)-6:.0f}' for x in range(84, 1021, 24))
    hills = f'<path d="M0 660 Q200 610 420 650 T800 640 T1080 650 V720 H0Z" fill="#8FB0A8" opacity=".7"/><path d="M0 690 Q300 650 560 685 T1080 675 V740 H0Z" fill="#6F9A8E" opacity=".8"/>'
    body = f'''
<defs>
<linearGradient id="sk92" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFD8D6"/><stop offset=".55" stop-color="#F4DDBE"/><stop offset="1" stop-color="#FBC9A0"/></linearGradient>
<linearGradient id="gd92" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E9482"/><stop offset=".35" stop-color="#2F6B57"/><stop offset="1" stop-color="#0F3B2C"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#sk92)"/>
<circle cx="700" cy="660" r="190" fill="#FFF0CF" opacity=".55" filter="url(#bl60)"/>
<circle cx="700" cy="660" r="52" fill="#FFF8E6" opacity=".95" filter="url(#bl6)"/>
{hills}
<rect y="740" width="{W}" height="{H-740}" fill="url(#gd92)"/>
<ellipse cx="540" cy="760" rx="700" ry="40" fill="#FFF4E0" opacity=".6" filter="url(#bl28)"/>
<path d="M60 {sag(60)+0:.0f} V840 M1020 {sag(1020)} V840" stroke="#1E3A33" stroke-width="12" stroke-linecap="round"/>
<g stroke="#2A4A41" stroke-width="1.6" fill="none" opacity=".55">{mesh}</g>
<path d="M60 {sag(60)-6:.0f} {tape}" stroke="#F4EFDF" stroke-width="9" fill="none" opacity=".9"/>
<g>{dew}</g>
<ellipse cx="540" cy="808" rx="720" ry="34" fill="#FFF4E0" opacity=".45" filter="url(#bl28)"/>
<path d="M-40 1130 H1120" stroke="#EFE9D8" stroke-width="6" opacity=".55"/>
<path d="M-20 1050 L1100 1050" stroke="#EFE9D8" stroke-width="4" opacity=".0"/>
<ellipse cx="300" cy="1068" rx="60" ry="14" fill="#04140E" opacity=".55" filter="url(#bl6)"/>
<path d="M330 1040 L180 1100" stroke="#04140E" stroke-width="22" opacity=".25" filter="url(#bl14)" stroke-linecap="round"/>
{ball('d', 340, 1000, 58, rot=-10)}
{tag('MELBOURNE · 6:02 AM', color='#0B3B2A', rule='#0B3B2A', op=.75)}
{headline(META['lines'], y=290, size=64, colors=('#0B3B2A', '#C2410C'), lh=84)}
{wordmark(1268, '#fff', sub=False, op=.92)}
{grain(.14, light=True)}'''
    return page(body)
