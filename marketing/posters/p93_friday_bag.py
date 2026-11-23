from lib import *

META = dict(id=93, slug='friday-bag', title='周五，包已经收好了', lines=['周五，', '包已经收好了。'],
    style=['插画'], tone='暖色', demo=False,
    concept='周五傍晚办公室窗台：屏幕暗了，球包露出球拍头，窗外天色发金', use='生活瞬间系列（第二批，原型）')

def svg():
    random.seed(93)
    body = f'''
<defs><linearGradient id="g93" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B2A3A"/><stop offset="1" stop-color="#E9A24B"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#g93)"/>
{tag('FRIDAY, 6 PM')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
<rect x="120" y="520" width="840" height="560" rx="12" fill="#1A2A33" opacity=".55"/>
<rect x="140" y="540" width="800" height="520" fill="url(#g93)" opacity=".9"/>
<path d="M540 540V1060M140 800H940" stroke="#1A2A33" stroke-width="14"/>
<rect x="100" y="1060" width="880" height="40" fill="#C9B79A"/>
<rect x="150" y="900" width="250" height="160" rx="10" fill="#0B3B2A"/><rect x="160" y="910" width="230" height="30" fill="#0E5139"/>
<rect x="690" y="880" width="30" height="180" fill="#6B5A4A"/><rect x="800" y="910" width="150" height="150" rx="10" fill="#176B4D"/>
<g transform="rotate(14 880 880)"><ellipse cx="880" cy="800" rx="62" ry="82" fill="none" stroke="#F7EBD6" stroke-width="9"/><rect x="872" y="878" width="16" height="90" fill="#F7EBD6"/></g>
{ball('a',330,1015,45)}
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
