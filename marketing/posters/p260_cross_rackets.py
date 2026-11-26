from lib import *
import footer

META = dict(
    id=260, slug='cross-rackets', title='交叉的拍', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '线稿', '杂志'], tone='深色', demo=False,
    concept='深绿纸张上，两支经典造型的拍子在拍喉处交叉成X，线稿式勾边，一奶油一荧光黄绿；两个拍头之间悬着一颗球。杂志封面的版式和粗衬线大字。',
    use='朋友圈、小红书；上线引导 · 找球搭子',
)

INK = '#0B3B2A'


def racket(x, y, ang, s, col, sid, grip):
    """经典拍（俯视平放，线稿勾边 + 实心拍喉和手柄）。(x,y)=柄底，ang=偏离竖直角。"""
    hs = ''.join(f'<path d="M{-100 + i * 14} -500 V-240"/>' for i in range(15)) + ''.join(f'<path d="M-100 {-500 + i * 14} H100"/>' for i in range(20))
    wraps = ''.join(f'<path d="M-17 {-i * 17 + 8} L17 {-i * 17 - 6}" stroke="{INK}" stroke-width="3.2" opacity=".8"/>' for i in range(1, 9))
    return (f'<g transform="translate({x} {y}) rotate({ang}) scale({s})">'
            f'<clipPath id="c{sid}"><ellipse cx="0" cy="-370" rx="93" ry="121"/></clipPath>'
            f'<g clip-path="url(#c{sid})" stroke="{col}" stroke-width="2.4" opacity=".78"><g transform="rotate(40 0 -370)">{hs}</g></g>'
            # 拍框：先深色勾边，再上色
            f'<ellipse cx="0" cy="-370" rx="100" ry="128" fill="none" stroke="{INK}" stroke-width="25"/>'
            f'<path d="M-58 -248 H58 L0 -190Z" fill="{INK}" stroke="{INK}" stroke-width="22" stroke-linejoin="round"/>'
            f'<rect x="-13" y="-196" width="26" height="40" fill="{INK}" stroke="{INK}" stroke-width="10"/>'
            f'<ellipse cx="0" cy="-370" rx="100" ry="128" fill="none" stroke="{col}" stroke-width="12"/>'
            f'<path d="M-58 -248 H58 L0 -190Z" fill="{col}" stroke="{col}" stroke-width="8" stroke-linejoin="round"/>'
            f'<path d="M-26 -240 H26 L0 -210Z" fill="{INK}" opacity=".9"/>'
            f'<rect x="-13" y="-196" width="26" height="40" fill="{col}"/>'
            f'<rect x="-20" y="-168" width="40" height="172" rx="13" fill="{INK}"/>'
            f'<rect x="-16" y="-164" width="32" height="164" rx="10" fill="{grip}"/>' + wraps +
            f'<rect x="-22" y="-12" width="44" height="18" rx="8" fill="{col}" stroke="{INK}" stroke-width="4"/></g>')


def svg():
    random.seed(260)
    cream, lime = C['cream'], C['lime']
    B, D, A, s = 1190, 207, 44, 1.55
    r1 = racket(540 + D, B, -A, s, cream, 'a', lime)
    r2 = racket(540 - D, B, A, s, lime, 'b', cream)
    body = f'''
<defs>
<linearGradient id="in260" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F8F69"/><stop offset=".6" stop-color="#1F7A58"/><stop offset="1" stop-color="#176B4D"/></linearGradient>
<radialGradient id="lt260" cx="14%" cy="16%" r="80%"><stop offset="0" stop-color="#FFEBB5" stop-opacity=".34"/><stop offset="1" stop-color="#FFEBB5" stop-opacity="0"/></radialGradient>
<radialGradient id="vg260" cx="50%" cy="50%" r="75%"><stop offset=".6" stop-color="#031A11" stop-opacity="0"/><stop offset="1" stop-color="#031A11" stop-opacity=".5"/></radialGradient>
<filter id="sand260" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/></filter>
<filter id="blk260" x="-20%" y="-20%" width="140%" height="140%"><feColorMatrix values="0 0 0 0 .01  0 0 0 0 .08  0 0 0 0 .05  0 0 0 1 0"/><feGaussianBlur stdDeviation="7"/></filter>
</defs>
<!-- 场地：硬地球场，内场浅绿、场外深绿，白线是边线和底线的交角 -->
<rect width="{W}" height="{H}" fill="#0D4A35"/>
<rect x="0" y="0" width="950" height="1075" fill="url(#in260)"/>
<rect width="{W}" height="{H}" filter="url(#sand260)" opacity=".2" style="mix-blend-mode:overlay"/>
<g fill="#F4EFE0" opacity=".93"><rect x="0" y="1075" width="1014" height="64"/><rect x="950" y="0" width="64" height="1139"/></g>
<rect width="{W}" height="{H}" fill="url(#lt260)"/>
<rect width="{W}" height="{H}" fill="url(#vg260)"/>
<g stroke="{cream}" stroke-width="2" opacity=".22" fill="none"><rect x="48" y="48" width="984" height="1254"/></g>
<g fill="{cream}" font-family="{SANS}" font-weight="600" font-size="16" letter-spacing="9" opacity=".85">
 <text x="84" y="104">NANBANQIU  /  VOL.02</text><text x="920" y="104" text-anchor="end">MELBOURNE</text>
</g>
<text x="80" y="262" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{cream}">一个人练，</text>
<text x="80" y="372" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{cream}">不如<tspan fill="{lime}">两个人</tspan>打。</text>
<text x="86" y="428" font-family="{SANS}" font-size="22" letter-spacing="5" fill="{cream}" opacity=".85">在墨尔本，找一个水平差不多的球搭子。</text>
<!-- 平放的拍子，光从左上来，影子落在右下 -->
<g filter="url(#blk260)" opacity=".42" transform="translate(20 26)">{r1}{r2}</g>
{r1}{r2}
<ellipse cx="552" cy="662" rx="40" ry="12" fill="#031A11" opacity=".4" filter="url(#bl6)"/>
{ball('c260', 540, 640, 44, -30)}
{footer.mark(1262, '#fff', 0.85)}
{grain(.16)}'''
    return page(body)
