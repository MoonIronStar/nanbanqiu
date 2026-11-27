from lib import *
import footer
from assets.props import racket_pro

META = dict(
    id=243, slug='one-clap', title='一拍即合。', lines=['一拍即合。'],
    style=['成语双关', '排版', '极简'], tone='亮色', demo=False,
    concept='成语「一拍即合」本来说两个人一碰就对上，网球里字面成真：两支球拍把一颗球夹在中间，一拍，就合上了。「拍」是球拍，也是拍手。',
    use='小红书上线引导主海报；同水平匹配、约球搭子。与 244《孤拍难鸣。》成对',
)


def svg():
    random.seed(243)
    S = 1.48
    L = racket_pro(320, 1190, 11.2, 'white', S, 'l').svg
    R = racket_pro(760, 1190, -11.2, 'white', S, 'r').svg
    body = f'''
<defs><radialGradient id="bg243" cx="50%" cy="58%" r="85%"><stop offset="0" stop-color="#2A8C69"/><stop offset=".6" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></radialGradient>
<radialGradient id="gl243" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#F6F9B4" stop-opacity=".55"/><stop offset="1" stop-color="#F6F9B4" stop-opacity="0"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg243)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="76" y="296" font-family="{SERIF}" font-weight="900" font-size="150" fill="#F7EBD6" letter-spacing="6">一拍</text>
<text x="76" y="450" font-family="{SERIF}" font-weight="900" font-size="150" fill="#F7EBD6" letter-spacing="6">即合。</text>
{sub('一个人练，不如两个人打。', 86, 508, 28, '#F7EBD6', .8, 6)}
<circle cx="540" cy="715" r="230" fill="url(#gl243)"/>
{L}{R}
<g stroke="#F7EBD6" stroke-width="4" stroke-linecap="round" opacity=".8"><path d="M540 650 V610"/><path d="M516 654 L500 618"/><path d="M564 654 L580 618"/></g>
{ball('b', 540, 715, 34, -24)}
{footer.mark(1284, '#fff')}
{grain(.15)}'''
    return page(body)
