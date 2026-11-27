from lib import *
import footer

META = dict(
    id=252, slug='wall', title='接不住的球', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '大实话', '极简'], tone='亮色', demo=False,
    concept='对墙练球的那面绿墙：同一个位置，几百个球印叠成一团亮斑，墙永远接得住。两个人打，才有接不住的球。',
    use='小红书上线引导；讲「找个搭子」，打过球的人都见过这面墙',
)


def svg():
    r = random.Random(252)
    marks = ''
    for _ in range(230):
        x = r.gauss(540, 90); y = r.gauss(740, 80)
        rad = r.uniform(31, 36)
        marks += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rad:.0f}" fill="#EAF6B8" opacity="{r.uniform(.07, .17):.3f}"/>'
    joints = ''.join(f'<path d="M{x} 0 V1100" stroke="#0B3B2A" stroke-width="3" opacity=".22"/><path d="M{x + 3} 0 V1100" stroke="#FFFFFF" stroke-width="1.5" opacity=".08"/>' for x in (270, 810))
    body = f'''
<defs>
<linearGradient id="bg252" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F8E6B"/><stop offset="1" stop-color="#1B7552"/></linearGradient>
<linearGradient id="fl252" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A8D62"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<radialGradient id="lt252" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#FFF3C8" stop-opacity=".25"/><stop offset="1" stop-color="#FFF3C8" stop-opacity="0"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg252)"/>
{joints}
<rect width="{W}" height="1100" fill="url(#lt252)"/>
<g>{marks}</g>
<rect y="990" width="{W}" height="10" fill="#F7EBD6" opacity=".92"/>
<path d="M0 1100 H1080 V1350 H0Z" fill="url(#fl252)"/>
<rect y="1100" width="{W}" height="6" fill="#0B3B2A" opacity=".3"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" opacity=".6" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" letter-spacing="2">不如两个人打。</text>
<ellipse cx="540" cy="1148" rx="42" ry="7" fill="#04180F" opacity=".4" filter="url(#bl6)"/>
{ball('b', 540, 1126, 28, -24)}
{sub('两个人打，才有接不住的球。', 540, 1206, 34, '#F7EBD6', .92, 6, 'middle')}
{footer.mark(1294, '#fff', .9)}
{grain(.2)}'''
    return page(body)
