from lib import *

META = dict(id=97, slug='23-no-wind', title='23 度，无风', lines=['23 度，无风。', '就今天吧。'],
    style=['插画'], tone='浅色', demo=True,
    concept='天气 App 只剩太阳和23°，一颗球压在手机边上，像下了决心', use='生活瞬间系列（第二批，原型）')

def svg():
    random.seed(97)
    body = f'''
<defs><linearGradient id="g97" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B3B2A"/><stop offset="1" stop-color="#176B4D"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#g97)"/>
{tag('WEATHER')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
<rect x="330" y="470" width="420" height="720" rx="56" fill="#0A1E1A" stroke="#F7EBD6" stroke-width="6"/>
<rect x="350" y="490" width="380" height="680" rx="42" fill="#8CC8E8"/><circle cx="540" cy="700" r="70" fill="#F2C46A"/>
<g stroke="#F2C46A" stroke-width="10" stroke-linecap="round">{''.join(f'<path d="M{540+110*math.cos(a)} {700+110*math.sin(a)}L{540+140*math.cos(a)} {700+140*math.sin(a)}"/>' for a in [i*math.pi/4 for i in range(8)])}</g>
<text x="540" y="920" font-family="{SERIF}" font-size="130" font-weight="700" fill="#fff" text-anchor="middle">23°</text>
<text x="540" y="990" font-family="{SANS}" font-size="30" fill="#fff" text-anchor="middle" opacity=".85">无风 · 晴</text>
<ellipse cx="760" cy="1170" rx="70" ry="12" fill="#04120C" opacity=".4"/>{ball('e',760,1110,60)}
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
