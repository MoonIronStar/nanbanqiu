from lib import *

META = dict(
    id=91, slug='fogged-tram', title='下班了，今晚有球', lines=['下班了。', '今晚有球。'],
    style=['写实光影', '插画'], tone='深色', demo=False,
    concept='下班电车的车窗起了雾，窗外是糊成光斑的城市；有人用手指在雾上抹出一颗网球，缝线里透着光',
    use='周中傍晚的约球提醒；治愈系：疲惫的一天，有件事在前面等着',
)


def svg():
    random.seed(91)
    r = random.Random(91)
    cols = ['#FFC773', '#FF9B5E', '#FFE7B0', '#7FD6C8', '#FF6F5E', '#FFF3D6']
    bokeh = ''
    for _ in range(46):
        x, y = r.uniform(-20, 1100), r.uniform(520, 1250)
        rr = r.uniform(18, 66)
        bokeh += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rr:.0f}" fill="{r.choice(cols)}" opacity="{r.uniform(.55,.95):.2f}"/>'
    sharp = ''.join(f'<circle cx="{r.uniform(0,1080):.0f}" cy="{r.uniform(700,1200):.0f}" r="{r.uniform(2,5):.1f}" fill="#FFF3D6" opacity=".9"/>' for _ in range(90))
    drops = ''
    for _ in range(36):
        x, y, s = r.uniform(40, 1040), r.uniform(300, 1220), r.uniform(5, 12)
        drops += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{s:.1f}" ry="{s*1.3:.1f}" fill="#fff" opacity=".13"/><ellipse cx="{x-s*.3:.0f}" cy="{y-s*.4:.0f}" rx="{s*.3:.1f}" ry="{s*.45:.1f}" fill="#fff" opacity=".55"/>'
        if r.random() < .5:
            drops += f'<path d="M{x:.0f} {y-s*1.3:.0f} v{-r.uniform(30,90):.0f}" stroke="#fff" stroke-width="2.5" opacity=".1" stroke-linecap="round"/>'
    cx, cy, R = 540, 800, 190
    wipe = f'''<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#000" stroke-width="22" stroke-linecap="round" stroke-dasharray="1180 40"/>
<path d="M{cx-R*.93:.0f} {cy-R*.4:.0f} C{cx-R*.25:.0f} {cy-R*.25:.0f} {cx-R*.25:.0f} {cy+R*.25:.0f} {cx-R*.93:.0f} {cy+R*.4:.0f}" fill="none" stroke="#000" stroke-width="20" stroke-linecap="round" transform="rotate(-8 {cx} {cy})"/>
<path d="M{cx+R*.93:.0f} {cy-R*.4:.0f} C{cx+R*.25:.0f} {cy-R*.25:.0f} {cx+R*.25:.0f} {cy+R*.25:.0f} {cx+R*.93:.0f} {cy+R*.4:.0f}" fill="none" stroke="#000" stroke-width="20" stroke-linecap="round" transform="rotate(-8 {cx} {cy})"/>'''
    body = f'''
<defs>
<linearGradient id="bg91" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1A2B"/><stop offset=".6" stop-color="#14263A"/><stop offset="1" stop-color="#2A2438"/></linearGradient>
<mask id="wm91"><rect width="{W}" height="{H}" fill="#000"/><g filter="url(#rough2)" stroke="#fff" fill="none">{wipe.replace('#000','#fff')}</g></mask>
<mask id="fm91"><rect width="{W}" height="{H}" fill="#fff"/><g filter="url(#rough2)">{wipe}</g></mask>
<filter id="fog91" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="3" seed="12"/><feColorMatrix values="0 0 0 0 .84  0 0 0 0 .92  0 0 0 0 .93  0 0 0 .9 -.1"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg91)"/>
<g filter="url(#bl14)">{bokeh}</g>
<g mask="url(#wm91)"><g filter="url(#bl6)">{bokeh}</g><g>{sharp}</g></g>
<circle cx="{cx}" cy="{cy}" r="{R}" fill="#C6EA3D" opacity=".3" filter="url(#bl28)"/>
<g mask="url(#fm91)"><rect width="{W}" height="{H}" filter="url(#fog91)" opacity=".22"/><rect width="{W}" height="{H}" fill="#C9DCE2" opacity=".1"/></g>
{drops}
<rect x="0" y="0" width="{W}" height="{H}" fill="none"/>
<rect x="46" y="0" width="14" height="{H}" fill="#0A1119" opacity=".6"/>
{tag('MELBOURNE · 6:12 PM · TRAM')}
{headline(META['lines'], y=290, size=64, colors=(C['cream'], C['lime']), lh=84)}
{wordmark(1268, '#fff', sub=False, op=.9)}
{grain(.16)}'''
    return page(body)
