from lib import *
import footer
from assets.props import racket_pro

META = dict(
    id=244, slug='lone-clap', title='孤拍难鸣。', lines=['孤拍难鸣。'],
    style=['成语双关', '排版', '极简'], tone='亮色', demo=False,
    concept='「孤掌难鸣」改一个字：一支球拍立在场上拍不响，球静静躺在脚边。与 243《一拍即合。》成对，先难过一下，再被治好。',
    use='小红书上线引导副图；一个人练球的小孤单',
)


def svg():
    random.seed(244)
    R = racket_pro(540, 1190, 0, 'white', 1.48, 'a').svg
    body = f'''
<defs><radialGradient id="bg244" cx="50%" cy="58%" r="85%"><stop offset="0" stop-color="#2A8C69"/><stop offset=".6" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg244)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="76" y="296" font-family="{SERIF}" font-weight="900" font-size="150" fill="#F7EBD6" opacity=".62" letter-spacing="6">孤拍</text>
<text x="76" y="450" font-family="{SERIF}" font-weight="900" font-size="150" fill="#F7EBD6" opacity=".62" letter-spacing="6">难鸣。</text>
{sub('一个人练，不如两个人打。', 86, 508, 28, '#F7EBD6', .8, 6)}
{R}
<ellipse cx="800" cy="1186" rx="34" ry="6" fill="#04180F" opacity=".35"/>
{ball('b', 800, 1158, 28, -24)}
{footer.mark(1284, '#fff')}
{grain(.15)}'''
    return page(body)
