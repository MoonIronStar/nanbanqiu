from lib import *
import footer

META = dict(
    id=238, slug='one-vs-two', title='一个人，两个人', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '小球表情', '双关'], tone='亮色', demo=False,
    concept='上半冷灰绿：一颗小球独自对着练习墙；下半饱满南伴绿：两颗带脸的球隔网对打，一颗小球飞在中间。',
    use='小红书上线引导封面；讲「找球搭子」',
)


def svg():
    random.seed(238)
    body = f'''
<defs><linearGradient id="g238" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B7A58"/><stop offset="1" stop-color="#0B3B2A"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#g238)"/>
<rect width="{W}" height="560" fill="#DDE4D5"/>
<g opacity=".9"><rect x="840" y="150" width="240" height="410" fill="#C3CEBC"/><g stroke="#B2BFAA" stroke-width="3"><line x1="840" y1="250" x2="1080" y2="250"/><line x1="840" y1="350" x2="1080" y2="350"/><line x1="840" y1="450" x2="1080" y2="450"/></g></g>
<text x="84" y="236" font-family="{SERIF}" font-weight="900" font-size="92" fill="#6C7F72" letter-spacing="2">一个人练，</text>
<path d="M190 470 Q420 330 826 420" fill="none" stroke="#8FA195" stroke-width="5" stroke-dasharray="1 16" stroke-linecap="round"/>
<ellipse cx="150" cy="535" rx="52" ry="8" fill="#6C7F72" opacity=".35"/>
{ball('s1', 150, 480, 52)}
<rect x="0" y="556" width="{W}" height="8" fill="#F7EBD6" opacity=".9"/>
<g stroke="#F7EBD6" stroke-width="3" opacity=".16" fill="none"><line x1="0" y1="1110" x2="{W}" y2="1110"/><line x1="140" y1="1110" x2="60" y2="1190"/><line x1="940" y1="1110" x2="1020" y2="1190"/></g>
<text x="84" y="740" font-family="{SERIF}" font-weight="900" font-size="116" fill="#F7EBD6" letter-spacing="2">不如<tspan fill="#C6EA3D">两个人</tspan>打。</text>
<path d="M300 1010 Q540 760 780 1010" fill="none" stroke="#C6EA3D" stroke-width="5" stroke-dasharray="1 16" stroke-linecap="round" opacity=".8" transform="translate(0 -10)"/>
{ball('s2', 540, 836, 24)}
<g stroke="#F7EBD6" stroke-width="5" stroke-linecap="round"><line x1="540" y1="1040" x2="540" y2="1112"/></g>
<g stroke="#F7EBD6" stroke-width="2" opacity=".55"><rect x="500" y="1040" width="80" height="50" fill="#F7EBD6" fill-opacity=".1"/><line x1="500" y1="1057" x2="580" y2="1057"/><line x1="500" y1="1073" x2="580" y2="1073"/><line x1="520" y1="1040" x2="520" y2="1090"/><line x1="540" y1="1040" x2="540" y2="1090"/><line x1="560" y1="1040" x2="560" y2="1090"/></g>
<ellipse cx="250" cy="1112" rx="100" ry="12" fill="#04180F" opacity=".35"/><ellipse cx="830" cy="1112" rx="100" ry="12" fill="#04180F" opacity=".35"/>
{ball('p1', 250, 1010, 100, -30)}<g transform="translate(250 1010)">{face(0, 0, 100/118, 'happy', .6)}</g>
{ball('p2', 830, 1010, 100, 20)}<g transform="translate(830 1010)">{face(0, 0, 100/118, 'happy', -.6)}</g>
{sub('在墨尔本，找一个水平差不多的球搭子。', 540, 1180, 26, '#F7EBD6', .85, 5, 'middle')}
{footer.mark(1274, '#fff')}
{grain(.16)}'''
    return page(body)
