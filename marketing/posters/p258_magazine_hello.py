from lib import *
import footer
from moment import racket

META = dict(
    id=258, slug='magazine-hello', title='杂志封面·你好', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '杂志', '静物', '午后'], tone='深色', demo=False,
    concept='223 的两支拍靠在网柱上 + 04 的杂志封面：深绿纸张、右上出血大球当午后的太阳、粗衬线大字、巨大的描边「2」藏在身后；两道拍影在地上碰到一起，中间躺着一颗球。',
    use='朋友圈、小红书；上线引导 · 第一次约球',
)


def svg():
    random.seed(258)
    cream, lime = C['cream'], C['lime']
    # 地面上的拍影：从拍柄根部向右后方拉长，拍头影子在右侧碰到一起
    def shadow(x0, x1, y1, rot):
        return (f'<path d="M{x0} 1018 L{x1} {y1}" stroke="#031A11" stroke-width="16" stroke-linecap="round"/>'
                f'<ellipse cx="{x1 + 70}" cy="{y1 + 8}" rx="104" ry="22" transform="rotate({rot} {x1 + 70} {y1 + 8})" fill="none" stroke="#031A11" stroke-width="14"/>')
    sh = ('<g opacity=".42" filter="url(#bl6)">' + shadow(310, 520, 1060, 3) + shadow(780, 700, 1062, -3) + '</g>')
    body = f'''
<defs>
<linearGradient id="bg258" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E4A35"/><stop offset="1" stop-color="#072B1E"/></linearGradient>
<radialGradient id="sun258" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".55"/><stop offset=".5" stop-color="#C6EA3D" stop-opacity=".16"/><stop offset="1" stop-color="#C6EA3D" stop-opacity="0"/></radialGradient>
<linearGradient id="ct258" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D7A58"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<linearGradient id="post258" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#176B4D"/><stop offset=".4" stop-color="#3FA474"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<pattern id="mesh258" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 0 L24 24 M24 0 L0 24" stroke="{cream}" stroke-width="1.4" opacity=".28"/></pattern>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg258)"/>
<circle cx="880" cy="280" r="560" fill="url(#sun258)"/>
<!-- 身后的巨大「2」：两个人 -->
<text x="330" y="1000" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="1000" fill="#1D7A58" opacity=".38">2</text>
<!-- 场地 + 网 -->
<rect y="1000" width="{W}" height="350" fill="url(#ct258)"/>
<path d="M0 1004 H1080" stroke="{cream}" stroke-width="5" opacity=".7"/>
<path d="M0 700 Q270 716 520 690 V920 H0Z M560 690 Q810 716 1080 700 V920 H560Z" fill="url(#mesh258)"/>
<path d="M0 694 Q270 710 520 684 M560 684 Q810 710 1080 694" stroke="{cream}" stroke-width="14" fill="none" opacity=".92"/>
{sh}
<!-- 网柱 -->
<ellipse cx="540" cy="1018" rx="64" ry="11" fill="#031A11" opacity=".45"/>
<rect x="512" y="650" width="56" height="368" rx="8" fill="url(#post258)"/>
<rect x="502" y="636" width="76" height="24" rx="9" fill="{lime}"/>
<!-- 两支拍：从两边靠向网柱 -->
{racket(296, 1018, 24, frame='#F4F1E8', grip='#1E2A22', s=1.12, sid='l258')}
{racket(784, 1018, -24, frame=lime, grip='#F4F1E8', s=1.12, sid='r258')}
<!-- 两道影子碰到的地方，躺着一颗球 -->
<ellipse cx="612" cy="1078" rx="34" ry="8" fill="#031A11" opacity=".5" filter="url(#bl6)"/>
{ball('c258', 612, 1058, 24, -30)}
<!-- 出血大球：午后的太阳 -->
{ball('b258', 900, 250, 300, -24)}
<!-- 杂志版面 -->
<g stroke="{cream}" stroke-width="2" opacity=".22" fill="none"><rect x="48" y="48" width="984" height="1254"/></g>
<g fill="{cream}" font-family="{SANS}" font-weight="600" font-size="16" letter-spacing="9">
 <text x="84" y="104" opacity=".85">NANBANQIU  /  VOL.02</text>
 <text x="996" y="104" text-anchor="end" opacity=".85" fill="#0B3B2A">MELBOURNE</text>
</g>
<text x="80" y="300" font-family="{SERIF}" font-weight="900" font-size="108" letter-spacing="2" fill="{cream}">一个人练，</text>
<g font-family="{SANS}" fill="{cream}">
 <text x="86" y="372" font-size="20" letter-spacing="6" opacity=".7">封面故事 · 第一次约球特刊</text>
 <text x="86" y="408" font-size="20" letter-spacing="4" opacity=".7">陌生球友，比想象中好聊。</text>
</g>
<text x="80" y="1140" font-family="{SERIF}" font-weight="900" font-size="92" letter-spacing="2" fill="{cream}">不如两个人打。</text>
<text x="86" y="1196" font-family="{SANS}" font-size="22" letter-spacing="5" fill="{cream}" opacity=".8">在墨尔本，找一个水平差不多的球搭子。</text>
{footer.mark(1274, '#fff', 0.9)}
{grain(.2)}'''
    return page(body)
