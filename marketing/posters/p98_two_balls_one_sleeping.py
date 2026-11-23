from lib import *
from cat import *

META = dict(id=98, slug='two-balls-one-sleeping', title='两颗球，一颗在睡', lines=['两颗球，', '一颗在睡。'],
    style=['插画', '形似双关'], tone='深色', demo=False,
    concept='夜场灯下，蜷成一团的小橘猫和一颗网球并排停在底线上，一样圆', use='小橘猫系列；球场日常')

def svg():
    random.seed(98)
    body = f'''
<defs><radialGradient id="bg98" cx="50%" cy="45%" r="80%"><stop offset="0" stop-color="#0F4A36"/><stop offset="1" stop-color="#04120C"/></radialGradient>
<radialGradient id="lt98" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#F7EBD6" stop-opacity=".30"/><stop offset="1" stop-color="#F7EBD6" stop-opacity="0"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg98)"/>
<path d="M300 0H780L1000 1000H80Z" fill="url(#lt98)"/>
{tag('BASELINE · 10:40 PM')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
<rect y="900" width="{W}" height="310" fill="#176B4D"/><rect y="900" width="{W}" height="310" fill="#04120C" opacity=".25"/>
<rect y="962" width="{W}" height="12" fill="#F7EBD6" opacity=".85"/>
<ellipse cx="400" cy="1010" rx="200" ry="22" fill="#04120C" opacity=".45"/>
<ellipse cx="800" cy="1010" rx="100" ry="14" fill="#04120C" opacity=".45"/>
{curled(400, 1000, 1.0)}
{ball('b', 800, 900, 100)}
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
