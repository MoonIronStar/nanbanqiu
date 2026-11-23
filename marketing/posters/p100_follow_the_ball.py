from lib import *
from cat import *

META = dict(id=100, slug='follow-the-ball', title='眼睛，跟着球走', lines=['眼睛，', '跟着球走。'],
    style=['插画', '幽默'], tone='深色', demo=False,
    concept='夜场灯下，小橘猫坐在场边仰头，眼珠追着一颗抛起的球，虚线弧线上留着球的残影', use='小橘猫系列；看球的人')

def svg():
    random.seed(100)
    cat, rf = sitting(400, 1010, 1.0, look=(1, -1), tilt=6)
    body = f'''
<defs><radialGradient id="bg100" cx="50%" cy="40%" r="85%"><stop offset="0" stop-color="#0F4A36"/><stop offset="1" stop-color="#04120C"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg100)"/>
{tag('COURTSIDE · 9:10 PM')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
<path d="M470 640Q640 420 880 640" fill="none" stroke="#F7EBD6" stroke-width="4" stroke-dasharray="4 16" stroke-linecap="round" opacity=".7"/>
<g opacity=".25">{seamdisc(560, 520, 30, -20, '#C6EA3D', '#0B3B2A', 'g1')}</g>
<g opacity=".45">{seamdisc(690, 482, 36, -20, '#C6EA3D', '#0B3B2A', 'g2')}</g>
{ball('t', 820, 540, 52)}
<rect y="920" width="{W}" height="290" fill="#176B4D"/><rect y="920" width="{W}" height="290" fill="#04120C" opacity=".25"/><rect y="980" width="{W}" height="12" fill="#F7EBD6" opacity=".85"/>
<ellipse cx="400" cy="1012" rx="130" ry="16" fill="#04120C" opacity=".45"/>
{cat}{rf}
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
