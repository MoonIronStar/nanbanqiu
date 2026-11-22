from lib import *

META = dict(id=94, slug='lights-one-waiting', title='万家灯火，有一盏在等人打球', lines=['万家灯火，', '有一盏在等人打球。'],
    style=['插画'], tone='深色', demo=False,
    concept='夜里高楼窗格万家灯火，其中一格窗台放着一颗荧光球', use='生活瞬间系列（第二批，原型）')

def svg():
    random.seed(94)
    body = f'''
<defs><linearGradient id="g94" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04120C"/><stop offset="1" stop-color="#0B2A3A"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#g94)"/>
{tag('TONIGHT')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
{''.join(f'<rect x="{90+c*100}" y="{440+r*100}" width="64" height="70" fill="{"#F2C46A" if random.random()<.45 else "#0A1E1A"}" opacity=".85"/>' for r in range(7) for c in range(9))}
<rect x="590" y="640" width="64" height="70" fill="#F7E3A0"/><rect x="580" y="710" width="84" height="10" fill="#F3E6CC"/>
<circle cx="622" cy="690" r="40" fill="#C6EA3D" opacity=".25" filter="url(#bl28)"/>
{ball('b',622,694,20)}
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
