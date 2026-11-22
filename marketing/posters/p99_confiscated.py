from lib import *
from cat import *

META = dict(id=99, slug='confiscated', title='这颗球，没收了', lines=['这颗球，', '没收了。'],
    style=['插画', '幽默'], tone='暖色', demo=False,
    concept='傍晚的球场，小橘猫一只爪子按住滚过来的球，一脸理所当然', use='小橘猫系列；球场日常')

def svg():
    random.seed(99)
    cat, paw = sitting(330, 1010, 1.0, look=(0, 1), paw=(500, 988), tilt=-3)
    body = f'''
<defs><linearGradient id="g99" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2A65A"/><stop offset="1" stop-color="#7A3E2B"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#g99)"/>
{tag('LOST BALL · 6:20 PM')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
<circle cx="860" cy="640" r="120" fill="#FBE3A8" opacity=".55"/>
<rect y="900" width="{W}" height="310" fill="#176B4D"/><rect y="960" width="{W}" height="12" fill="#F7EBD6" opacity=".85"/>
<ellipse cx="330" cy="1012" rx="130" ry="16" fill="#04120C" opacity=".4"/>
<ellipse cx="540" cy="1018" rx="55" ry="10" fill="#04120C" opacity=".4"/>
{cat}
{ball("c", 540, 968, 52)}
{paw}
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
