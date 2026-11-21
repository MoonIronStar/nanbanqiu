from lib import *

META = dict(
    id=86, slug='bag-extra-ball', title='球包里的东西', lines=['球包里，总有一颗', '不是自己的球。'],
    style=['信息图', '幽默', '细节'], tone='深色', demo=False,
    concept='球包里的东西平铺俯拍：半瓶水、一只红袜子、用过一张的创可贴、一年没换的握把带，和一颗不知道谁的球',
    use='球友会心一笑的日常；球包系列',
)


def lab(x, y, t, s=None):
    o = f'<text x="{x}" y="{y}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="25" fill="{C["cream"]}">{t}</text>'
    if s:
        o += f'<text x="{x}" y="{y+32}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="21" fill="{C["cream"]}" opacity=".62">{s}</text>'
    return o


def svg():
    random.seed(86)
    bottle = f'''<g transform="translate(200 720) rotate(-8)">
<rect x="-52" y="-150" width="104" height="300" rx="34" fill="#BFE3EE" opacity=".35" stroke="#DDF1F6" stroke-width="4"/>
<path d="M-48 10 H48 V118 Q48 146 20 146 H-20 Q-48 146 -48 118 Z" fill="#7CC4DA" opacity=".75"/>
<rect x="-26" y="-186" width="52" height="40" rx="8" fill="{C['lime']}"/></g>'''
    sock = f'''<g transform="translate(420 985) rotate(14)"><path d="M-60 -70 H20 V10 Q20 30 60 38 Q96 46 90 78 Q84 104 40 100 H-40 Q-70 98 -60 60 Z" fill="#D8452F"/>
<rect x="-60" y="-86" width="80" height="26" rx="8" fill="#F7EBD6"/><path d="M-30 20 q40 22 70 4" stroke="#F4A593" stroke-width="5" fill="none" opacity=".6"/></g>'''
    grip = f'''<g transform="translate(720 1010)"><circle r="82" fill="{C['lime']}"/><circle r="30" fill="#0B3B2A"/>
{''.join(f'<path d="M{math.cos(a)*36:.0f} {math.sin(a)*36:.0f} L{math.cos(a)*80:.0f} {math.sin(a)*80:.0f}" stroke="#8FB82A" stroke-width="3"/>' for a in [i*math.pi/9 for i in range(18)])}</g>'''
    aid = f'''<g transform="translate(930 850) rotate(-24)"><rect x="-70" y="-24" width="140" height="48" rx="24" fill="#E7B98A"/><rect x="-24" y="-24" width="48" height="48" fill="#F3D9B8"/>
{''.join(f'<circle cx="{x}" cy="{y}" r="2.6" fill="#C48B5C"/>' for x in (-52,-40,-28,28,40,52) for y in (-10,0,10))}</g>'''
    body = f'''
<rect width="{W}" height="{H}" fill="#0E4331"/>
<rect x="40" y="400" width="1000" height="800" rx="26" fill="#0B3B2A" stroke="#176B4D" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round"/>
<ellipse cx="690" cy="640" rx="190" ry="26" fill="#000" opacity=".35" filter="url(#bl14)"/>
{bottle}{ball('x', 700, 620, 165, rot=-30)}{sock}{grip}{aid}
{lab(200, 960, '半瓶水', '上周的')}
{lab(700, 840, '不知道谁的球', '一直没还')}
{lab(420, 1150, '一只袜子', '另一只在车上')}
{lab(720, 1130, '握把带', '买来没缠')}
{lab(930, 960, '创可贴', '用过一张')}
{tag('IN THE BAG')}
{headline(META['lines'], y=290, size=60, colors=(C['cream'], C['lime']), ls=3, lh=80)}
{wordmark(1268, '#F7EBD6', sub=False, op=.95)}
{grain(.18)}'''
    return page(body)
