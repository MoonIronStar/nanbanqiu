from lib import *

META = dict(id=96, slug='bag-still-in-car', title='到家了，球还在车上', lines=['到家了，', '球还在车上。'],
    style=['插画'], tone='深色', demo=False,
    concept='深夜车库，后座上球包拉链没拉好，露出一点荧光黄绿', use='生活瞬间系列（第二批，原型）')

def svg():
    random.seed(96)
    body = f'''
<defs><linearGradient id="g96" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04120C"/><stop offset="1" stop-color="#14262A"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#g96)"/>
{tag('11 PM, HOME')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
<rect x="90" y="560" width="900" height="560" rx="40" fill="#0D1A1D"/><rect x="130" y="620" width="820" height="320" rx="30" fill="#1A2D30"/>
<rect x="300" y="720" width="480" height="230" rx="40" fill="#0B3B2A"/><path d="M320 740H760" stroke="#0E5139" stroke-width="10"/>
<path d="M360 726Q540 690 720 726" stroke="#04120C" stroke-width="12" fill="none"/>
<circle cx="540" cy="716" r="70" fill="#C6EA3D" opacity=".2" filter="url(#bl28)"/>{ball('f',540,712,34)}
<rect x="90" y="1060" width="900" height="30" fill="#04120C" opacity=".6"/>
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
